import 'server-only'

import { createHash } from 'node:crypto'
import { prisma } from '@/server/db/prisma'
import type { Prisma } from '@/generated/prisma/client'
import { buildToolIndex, type ToolIndexFields } from '@/shared/market/tool-index-content'
import { assertOwnedToolDeletable } from '@/shared/market/owned-tool-delete'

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

export async function findToolById(toolId: string) {
  return prisma.tool.findUnique({ where: { id: toolId, status: 'active' } })
}

export async function deleteOwnedTool(userId: string, toolId: string) {
  const tool = await prisma.tool.findUnique({
    where: { id: toolId },
    select: { id: true, createdByUserId: true },
  })
  assertOwnedToolDeletable({ tool, userId })
  return prisma.tool.delete({ where: { id: toolId } })
}
