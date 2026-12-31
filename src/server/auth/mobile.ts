import { z } from 'zod'

const state = z.string().regex(/^[0-9a-f]{32}$/)
export const mobileLogin = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('start'),
    state,
    platform: z.enum(['native', 'preview']),
    challenge: z.string().regex(/^[\w-]{43}$/),
  }),
  z.object({
    action: z.literal('exchange'),
    code: z.string().min(1).max(512),
    verifier: z.string().regex(/^[\w.~-]{43,128}$/),
  }),
  z.object({ action: z.literal('refresh'), refresh: z.string().min(1).max(1024) }),
  z.object({ action: z.literal('logout') }),
])
export function authorizeUrl(
  origin: string,
  input: Extract<z.infer<typeof mobileLogin>, { action: 'start' }>,
) {
  const target = new URL('/auth/v1/authorize', origin)
  const callback = new URL('https://dorapocket.nirvazure.cn/api/auth/callback')
  callback.searchParams.set('next', '/app-auth/' + input.platform + '/' + input.state)
  target.searchParams.set('provider', 'github')
  target.searchParams.set('redirect_to', callback.toString())
  target.searchParams.set('code_challenge', input.challenge)
  target.searchParams.set('code_challenge_method', 's256')
  return target.href
}

// The destinations are fixed. Only the one-time PKCE code crosses this boundary.
export function mobileRedirect(next: string, code: string | null) {
  const match = /^\/app-auth\/(native|preview)\/([0-9a-f]{32})$/.exec(next)
  if (!match) return null
  const params = new URLSearchParams({ state: match[2] })
  if (code && code.length <= 512) params.set('code', code)
  else params.set('error', 'cancelled')
  return (
    (match[1] === 'native'
      ? 'cn.nirvazure.dorapocket://auth/callback?'
      : 'http://localhost:8097/#') + params
  )
}

export const pocketChanges = z
  .object({
    add: z.array(z.string().trim().min(1).max(200)).max(100),
    remove: z.array(z.string().trim().min(1).max(200)).max(100),
  })
  .strict()
  .refine(({ add, remove }) => new Set([...add, ...remove]).size === add.length + remove.length)
export const mobileSnapshot = z
  .strictObject({
    version: z.literal(2),
    add: z.array(z.string().trim().min(1).max(256)).max(100),
    remove: z
      .array(
        z.strictObject({
          id: z.string().min(1).max(256),
          itemId: z.string().min(1).max(256),
          updatedAt: z.int().min(0).max(8640000000000000),
        }),
      )
      .max(100),
  })
  .refine(
    ({ add, remove }) =>
      new Set([...add, ...remove.map((r) => r.id)]).size === add.length + remove.length,
  )

export function bearer(request: Request) {
  return /^Bearer ([^\s,]+)$/i.exec(request.headers.get('authorization') ?? '')?.[1]
}
export function mobileJson(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' },
  })
}
