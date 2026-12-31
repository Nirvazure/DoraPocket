import 'server-only'

import { createHash } from 'node:crypto'
import { prisma } from '@/server/db/prisma'
import type { Prisma } from '@/generated/prisma/client'
import { buildToolIndex, type ToolIndexFields } from '@/shared/market/tool-index-content'
import { OwnedToolDeleteError } from '@/shared/market/owned-tool-delete'

export function createImportedToolId(url: string): string {
  const hash = createHash('sha1').update(url.trim().toLowerCase()).digest('hex').slice(0, 14)
  return `tool_${hash}`
}

// Called inside the same transaction as catalog writes. An unchanged hash preserves vectors.
export async function updateToolIndex(
  tx: Prisma.TransactionClient,
  tool: ToolIndexFields & { id: string },
) {
  const index = buildToolIndex(tool)
  await tx.$executeRawUnsafe(
    `INSERT INTO dorapocket."ToolIndex" ("toolId", "content", "contentHash") VALUES ($1, $2, $3)
     ON CONFLICT ("toolId") DO UPDATE SET "content" = EXCLUDED."content", "contentHash" = EXCLUDED."contentHash",
       "embedding" = NULL, "embeddingModel" = NULL, "embeddedAt" = NULL
     WHERE dorapocket."ToolIndex"."contentHash" IS DISTINCT FROM EXCLUDED."contentHash"`,
    tool.id,
    index.content,
    index.contentHash,
  )
  return index
}

export type CatalogScope = 'standard' | 'inspiration'

export function activeCatalogWhere(scope: CatalogScope): Prisma.ToolWhereInput {
  return scope === 'inspiration'
    ? { status: 'active', OR: [{ placement: 'inspiration_only' }, { resourceType: 'inspiration' }] }
    : { status: 'active', placement: 'standard' }
}

export async function listActiveTools(scope: CatalogScope = 'standard') {
  return prisma.tool.findMany({
    where: activeCatalogWhere(scope),
    orderBy: { createdAt: 'asc' },
    include: {
      marketFeedback: { select: { vote: true } },
      toolActivities: { select: { saves: true, opens: true } },
    },
  })
}

// Share only the public catalog. User-specific preferences stay request-scoped.
let recommendationCatalog:
  | { expires: number; tools: ReturnType<typeof listActiveTools>; ready: boolean }
  | undefined
export function invalidateRecommendationCatalog() {
  recommendationCatalog = undefined
}
export async function readRecommendationCatalog() {
  const cached = recommendationCatalog
  if (cached && cached.expires > Date.now()) {
    if (!cached.ready) return cached.tools
    // A different server instance may have unpublished a tool since this snapshot.
    const current = await prisma.tool.findMany({
      where: activeCatalogWhere('standard'),
      select: { id: true, updatedAt: true },
    })
    const versions = new Map(current.map((row) => [row.id, row.updatedAt.getTime()]))
    const tools = await cached.tools
    if (
      recommendationCatalog === cached &&
      tools.length === current.length &&
      tools.every((tool) => versions.get(tool.id) === tool.updatedAt.getTime())
    )
      return tools
    if (recommendationCatalog !== cached && recommendationCatalog)
      return recommendationCatalog.tools
  }
  const entry = { expires: Date.now() + 15_000, tools: listActiveTools(), ready: false }
  recommendationCatalog = entry
  try {
    const tools = await entry.tools
    entry.ready = true
    return tools
  } catch (error) {
    if (recommendationCatalog === entry) invalidateRecommendationCatalog()
    throw error
  }
}

export async function findToolById(toolId: string) {
  return prisma.tool.findUnique({ where: { id: toolId, status: 'active' } })
}

export async function deleteOwnedTool(userId: string, toolId: string) {
  // Include the creator and status in the write itself. A stale owner or concurrent
  // request cannot unlist someone else's tool or run a cascading hard delete.
  if (!userId) throw new OwnedToolDeleteError('FORBIDDEN')
  const { count } = await prisma.tool.updateMany({
    where: { id: toolId, createdByUserId: userId, status: 'active' },
    data: { status: 'inactive' },
  })
  if (count === 1) return { id: toolId }

  const visible = await prisma.tool.findUnique({
    where: { id: toolId, status: 'active' },
    select: { id: true },
  })
  throw new OwnedToolDeleteError(visible ? 'FORBIDDEN' : 'NOT_FOUND')
}
