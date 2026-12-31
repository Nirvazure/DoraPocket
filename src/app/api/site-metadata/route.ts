import { requiresPrivateSave } from '@/shared/site-metadata'
import { z } from 'zod'
import { verifySession } from '@/server/auth/dal'
import { verifyMobileUser } from '@/server/auth/mobile-user'
import { readSiteMetadata } from '@/server/site-metadata/preview'
import { libraryUrl } from '@/shared/user/library'

export const runtime = 'nodejs'

const input = z.strictObject({ url: libraryUrl })
const windows = new Map<string, { end: number; count: number }>()

// Bound work per user and per server instance, including unsuccessful previews.
function allowed(userId: string) {
  const now = Date.now()
  const current = windows.get(userId)
  if (current && current.end > now) return ++current.count <= 20
  for (const [id, entry] of windows) if (entry.end <= now) windows.delete(id)
  if (windows.size >= 2000) return false
  windows.set(userId, { end: now + 60000, count: 1 })
  return true
}

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })
}

async function readInput(request: Request) {
  const reader = request.body?.getReader()
  if (!reader) return null
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > 16384) {
      await reader.cancel()
      return null
    }
    chunks.push(value)
  }
  return input.parse(JSON.parse(Buffer.concat(chunks).toString('utf8')))
}

export async function POST(request: Request) {
  const origin = request.headers.get('origin')
  if (origin && origin !== new URL(request.url).origin)
    return json({ message: '不允许跨站请求' }, 403)
  let session
  try {
    session = request.headers.has('authorization')
      ? await verifyMobileUser(request)
      : await verifySession()
  } catch {
    return json({ message: '登录验证暂不可用，请稍后重试' }, 503)
  }
  if (!session?.user) return json({ message: '请先登录' }, 401)
  if (!allowed(session.user.id)) return json({ message: '识别过于频繁，请稍后重试' }, 429)
  const parsed = await readInput(request).catch(() => null)
  if (!parsed || requiresPrivateSave(parsed.url)) return json({ message: '请填写完整网址' }, 400)
  try {
    return json(await readSiteMetadata(parsed.url, request.signal))
  } catch {
    return json({ message: '无法识别该网站，请手动填写' }, 422)
  }
}
