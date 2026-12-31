import { after, NextResponse } from 'next/server'
import { z } from 'zod'
import { COLLECTION_CATEGORIES, type CollectionCategory } from '@/shared/market/resource-types'
import { syncToolEmbedding } from '@/server/retrieval/tool-embedding'
import { verifySession } from '@/server/auth/dal'
import { deleteOwnedTool, moveOwnedTool, ToolCategoryError } from '@/server/repositories/tool-repo'
import { OwnedToolDeleteError } from '@/shared/market/owned-tool-delete'

type RouteContext = {
  params: Promise<{ toolId: string }>
}

const categoryChange = z.strictObject({
  resourceType: z.custom<CollectionCategory>(
    (value) => typeof value === 'string' && Object.hasOwn(COLLECTION_CATEGORIES, value),
  ),
  updatedAt: z.int().min(0).max(8639999999999999),
})

export async function PATCH(request: Request, context: RouteContext) {
  const session = await verifySession()
  if (!session?.user) return NextResponse.json({ message: '请先登录' }, { status: 401 })
  const origin = request.headers.get('origin')
  if (origin && origin !== new URL(request.url).origin)
    return NextResponse.json({ message: '不允许跨站修改分类' }, { status: 403 })
  const { toolId } = await context.params
  const parsed = categoryChange.safeParse(await request.json().catch(() => null))
  if (!parsed.success || !toolId || toolId.length > 256 || toolId.includes('\0'))
    return NextResponse.json({ message: '工具或资源分类无效' }, { status: 400 })
  const { resourceType, updatedAt } = parsed.data
  try {
    const result = await moveOwnedTool(session.user.id, toolId, resourceType, updatedAt)
    if (result.changed) {
      after(async () => {
        try {
          await syncToolEmbedding(toolId)
        } catch (error) {
          console.error(
            '[tool-embedding] retry with yarn retry:tool-sync --tool-id',
            toolId,
            error instanceof Error ? error.name : 'UnknownError',
          )
        }
      })
    }
    return NextResponse.json({ id: toolId, resourceType, updatedAt: result.updatedAt })
  } catch (error) {
    if (error instanceof ToolCategoryError)
      return NextResponse.json({ message: error.message }, { status: error.status })
    console.error(
      '[market/tools/[toolId]] category update failed',
      toolId,
      error instanceof Error ? error.name : 'UnknownError',
    )
    return NextResponse.json({ message: '分类更新失败，请稍后重试' }, { status: 500 })
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  const session = await verifySession()
  if (!session?.user) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })
  }

  const origin = request.headers.get('origin')
  if (origin && origin !== new URL(request.url).origin) {
    return NextResponse.json({ message: 'Forbidden' }, { status: 403 })
  }
  const { toolId } = await context.params

  try {
    const unlisted = await deleteOwnedTool(session.user.id, toolId)
    return NextResponse.json({ id: unlisted.id })
  } catch (error) {
    if (error instanceof OwnedToolDeleteError) {
      if (error.code === 'NOT_FOUND') {
        return NextResponse.json({ message: 'Tool not found' }, { status: 404 })
      }
      return NextResponse.json({ message: 'Forbidden' }, { status: 403 })
    }
    console.error('[market/tools/[toolId]] Failed to unlist tool', error)
    return NextResponse.json({ message: 'Failed to unlist market tool' }, { status: 500 })
  }
}
