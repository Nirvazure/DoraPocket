import { getSupabaseUrl, getSupabasePublishableKey } from '@/lib/supabase/config'
import { authorizeUrl, bearer, mobileJson, mobileLogin } from '@/server/auth/mobile'

export async function POST(request: Request) {
  const parsed = mobileLogin.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return mobileJson({ error: 'Invalid request' }, 400)
  const input = parsed.data
  try {
    const base = getSupabaseUrl()
    if (input.action === 'start') return mobileJson({ url: authorizeUrl(base, input) })
    const headers = new Headers({
      'Content-Type': 'application/json',
      apikey: getSupabasePublishableKey(),
    })
    const options = {
      method: 'POST',
      headers,
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
    } as const
    if (input.action === 'logout') {
      const token = bearer(request)
      if (!token) return mobileJson({ error: 'Unauthorized' }, 401)
      headers.set('Authorization', 'Bearer ' + token)
      const r = await fetch(new URL('/auth/v1/logout?scope=local', base), options)
      return mobileJson({ ok: r.ok }, r.ok ? 200 : r.status === 401 ? 401 : 502)
    }
    const exchange = input.action === 'exchange'
    const endpoint = exchange ? 'pkce' : 'refresh_token'
    const body = exchange
      ? { auth_code: input.code, code_verifier: input.verifier }
      : { refresh_token: input.refresh }
    const r = await fetch(new URL('/auth/v1/token?grant_type=' + endpoint, base), {
      ...options,
      body: JSON.stringify(body),
    })
    if (!r.ok)
      return mobileJson(
        { error: 'Authorization failed' },
        [400, 401, 403].includes(r.status) ? 401 : 502,
      )
    const data = await r.json()
    if (!data.access_token || !data.refresh_token || !data.user?.id)
      return mobileJson({ error: 'Invalid session' }, 502)
    // Never forward the GitHub provider tokens or raw user metadata.
    return mobileJson({
      access: data.access_token,
      refresh: data.refresh_token,
      expiresIn: data.expires_in,
      subject: data.user.id,
    })
  } catch {
    return mobileJson({ error: 'Authentication unavailable' }, 503)
  }
}
