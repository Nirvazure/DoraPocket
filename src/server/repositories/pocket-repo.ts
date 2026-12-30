import 'server-only'

import { prisma } from '@/server/db/prisma'
import type { PocketInventoryItem } from '@/shared/user/pocket-types'
import { recordToolOpened, recordToolSaved } from '@/server/repositories/tool-activity-repo'

function toPocketInventoryItem(item: {
  toolId: string
  savedAt: Date
  lastUsedAt: Date | null
  useCount: number
  pinned: boolean
  purchased: boolean
  archived: boolean
  sourceQuestion: string | null
}): PocketInventoryItem {
  return {
    toolId: item.toolId,
    savedAt: item.savedAt.getTime(),
    lastUsedAt: (item.lastUsedAt ?? item.savedAt).getTime(),
    useCount: item.useCount,
    pinned: item.pinned,
    purchased: item.purchased,
    archived: item.archived,
    sourceQuestion: item.sourceQuestion ?? undefined,
  }
}

export async function listPocketItems(userId: string): Promise<PocketInventoryItem[]> {
  const list = await prisma.pocketItem.findMany({
    where: { userId, tool: { status: 'active' } },
    orderBy: [{ pinned: 'desc' }, { archived: 'asc' }, { lastUsedAt: 'desc' }, { savedAt: 'desc' }],
  })
  return list.flatMap((row) =>
    row.toolId ? [toPocketInventoryItem({ ...row, toolId: row.toolId })] : [],
  )
}

export async function saveToolToPocket(
  userId: string,
  input: {
    toolId: string
    sourceQuestion?: string
  },
) {
  await prisma.pocketItem.upsert({
    where: { userId_toolId: { userId, toolId: input.toolId } },
    create: {
      userId,
      toolId: input.toolId,
      sourceQuestion: input.sourceQuestion,
    },
    update: {
      archived: false,
      sourceQuestion: input.sourceQuestion,
    },
  })
  await recordToolSaved(userId, input.toolId)
  return listPocketItems(userId)
}

export async function removeToolFromPocket(userId: string, toolId: string) {
  await prisma.pocketItem.deleteMany({ where: { userId, toolId } })
  return listPocketItems(userId)
}

export async function togglePocketFlag(
  userId: string,
  toolId: string,
  field: 'pinned' | 'purchased' | 'archived',
) {
  const current = await prisma.pocketItem.findUnique({
    where: { userId_toolId: { userId, toolId } },
  })
  if (!current) return listPocketItems(userId)
  await prisma.pocketItem.update({
    where: { userId_toolId: { userId, toolId } },
    data: { [field]: !current[field] },
  })
  return listPocketItems(userId)
}

export async function markToolUsed(userId: string, toolId: string) {
  const current = await prisma.pocketItem.findUnique({
    where: { userId_toolId: { userId, toolId } },
  })
  if (!current) return listPocketItems(userId)
  await prisma.pocketItem.update({
    where: { userId_toolId: { userId, toolId } },
    data: {
      lastUsedAt: new Date(),
      useCount: { increment: 1 },
    },
  })
  await recordToolOpened(userId, toolId)
  return listPocketItems(userId)
}
