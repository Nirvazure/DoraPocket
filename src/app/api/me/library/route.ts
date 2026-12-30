import { verifySession } from '@/server/auth/dal'
import {
  countLibrary,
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
    const session = await verifySession()
    if (!session?.user) return json({ message: '请先登录' }, 401)
    const userId = session.user.id
    if (request.headers.get('x-library-user') !== userId)
      return json({ message: '当前账号已变化，请刷新页面' }, 403)
    if (request.method === 'GET') {
      if (new URL(request.url).searchParams.get('view') === 'count')
        return json({ count: await countLibrary(userId) })
      return json(await listLibrary(userId))
    }
    const origin = request.headers.get('origin')
    if (origin && origin !== new URL(request.url).origin)
      return json({ message: '不允许跨站写入' }, 403)
    const body = await request.text()
    if (Buffer.byteLength(body) > 65536) return json({ message: '提交内容过长' }, 413)
    const parsed = libraryCommandSchema.safeParse(JSON.parse(body))
    if (!parsed.success) return json({ message: '请检查名称、完整网址和其他必填项' }, 400)
    await applyLibraryCommand(userId, parsed.data)
    return json({ ok: true })
  } catch (error) {
    if (error instanceof SyntaxError) return json({ message: '请求格式无效' }, 400)
    if (error instanceof LibraryError) return json({ message: error.message }, error.status)
    if (error instanceof Error && 'code' in error) {
      if (error.code === 'P2002') return json({ message: '文件夹名称或私人收藏链接已存在' }, 409)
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
