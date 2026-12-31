import { after } from 'next/server'
import { createHash } from 'node:crypto'
import { uploadMarketAsset } from '@/server/storage/market-assets'
import { syncToolEmbedding } from '@/server/retrieval/tool-embedding'
import { libraryPageSchema, libraryPageSize } from '@/shared/user/library-view'
import { normalizeSiteIcon } from '@/server/site-metadata/icon'
import { verifyMobileUser } from '@/server/auth/mobile-user'
import { verifySession } from '@/server/auth/dal'
import {
  attachPublishedIcon,
  countLibrary,
  listLibraryIcons,
  applyLibraryCommand,
  listLibrary,
  LibraryError,
} from '@/server/repositories/library-repo'
import { libraryCommandSchema } from '@/shared/user/library'

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })
}
async function handle(request: Request) {
  try {
    const start = performance.now()
    const mobile = request.headers.has('authorization')
    const session = mobile ? await verifyMobileUser(request) : await verifySession()
    const authMs = performance.now() - start
    if (!session?.user) return json({ message: '请先登录' }, 401)
    const userId = session.user.id
    if (!mobile && request.headers.get('x-library-user') !== userId)
      return json({ message: '当前账号已变化，请刷新页面' }, 403)
    if (request.method === 'GET') {
      if (new URL(request.url).searchParams.get('view') === 'count')
        return json({ count: await countLibrary(userId) })
      const params = new URL(request.url).searchParams
      if (params.get('view') === 'icons') {
        const ids = params.getAll('id')
        if (
          !ids.length ||
          ids.length > libraryPageSize ||
          ids.some((id) => !id || id.length > 256 || id.includes('\0'))
        )
          return json({ message: '图标查询无效' }, 400)
        return json(await listLibraryIcons(userId, ids))
      }
      const options = libraryPageSchema.safeParse(Object.fromEntries(params))
      if (!options.success) return json({ message: '筛选条件无效' }, 400)
      const result = json(await listLibrary(userId, options.data))
      result.headers.set(
        'Server-Timing',
        'auth;dur=' +
          Math.round(authMs) +
          ', library;dur=' +
          Math.round(performance.now() - start - authMs),
      )
      return result
    }
    const origin = request.headers.get('origin')
    if (origin && origin !== new URL(request.url).origin)
      return json({ message: '不允许跨站写入' }, 403)
    const body = await request.text()
    if (Buffer.byteLength(body) > 65536) return json({ message: '提交内容过长' }, 413)
    const parsed = libraryCommandSchema.safeParse(JSON.parse(body))
    if (!parsed.success) return json({ message: '请检查名称、完整网址和其他必填项' }, 400)
    if (mobile && parsed.data.action === 'delete' && parsed.data.updatedAt === undefined)
      return json({ message: '请同步后再删除' }, 409)
    if (parsed.data.action === 'create' && parsed.data.iconDataUrl) {
      const normalized = await normalizeSiteIcon(parsed.data.iconDataUrl).catch(() => null)
      if (!normalized) return json({ message: '请重新选择图标' }, 400)
      parsed.data.iconDataUrl = normalized
    }
    const result = await applyLibraryCommand(userId, parsed.data)
    if (result && 'visibilityChanged' in result) {
      const { publishedId } = result
      if (publishedId) {
        after(async () => {
          try {
            await syncToolEmbedding(publishedId)
          } catch (error) {
            console.error(
              '[tool-embedding] retry with yarn retry:tool-sync --tool-id',
              publishedId,
              error instanceof Error ? error.name : 'UnknownError',
            )
          }
        })
        // Only publish bytes sourced from this owner's confirmed collection after commit.
        if (result.logo) {
          try {
            const normalized =
              parsed.data.action === 'create' ? result.logo : await normalizeSiteIcon(result.logo)
            const bytes = Buffer.from(normalized.split(',')[1], 'base64')
            const hash = createHash('sha256').update(bytes).digest('hex')
            const iconUrl = await uploadMarketAsset(
              'market-favicons/selected/' + hash + '.webp',
              bytes,
              'image/webp',
            )
            await attachPublishedIcon(userId, publishedId, iconUrl)
          } catch (error) {
            console.warn(
              '[library] public icon unavailable',
              publishedId,
              error instanceof Error ? error.name : 'UnknownError',
            )
            return json({
              ok: true,
              visibilityChanged: true,
              warning: '工具已公开，图标同步失败，抽屉将显示默认图标。',
            })
          }
        }
      }
      return json({ ok: true, visibilityChanged: true })
    }
    return json({ ok: true, opened: result })
  } catch (error) {
    if (error instanceof SyntaxError) return json({ message: '请求格式无效' }, 400)
    if (error instanceof LibraryError) return json({ message: error.message }, error.status)
    if (error instanceof Error && 'code' in error) {
      if (error.code === 'P2002') return json({ message: '文件夹名称或收藏链接已存在' }, 409)
      if (error.code === 'P2025') return json({ message: '记录不存在' }, 404)
      if (error.code === 'P2003' || error.code === 'P2034')
        return json({ message: '关联数据已变化，请刷新后重试' }, 409)
    }
    console.error(
      '[library]',
      request.method,
      error instanceof Error ? error.name : 'UnexpectedError',
    )
    return json({ message: '口袋暂时不可用，请稍后重试' }, 500)
  }
}
export { handle as GET, handle as POST }
