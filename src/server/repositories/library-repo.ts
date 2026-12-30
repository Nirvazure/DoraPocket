import 'server-only'
import { publicSiteIcon, personalImage } from '@/server/market/site-icon'
import { createHash } from 'node:crypto'
import type { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/server/db/prisma'
import { normalizeToolCategory } from '@/shared/market/tool-labels'
import { normalizeResourceType } from '@/shared/market/resource-types'
import {
  libraryUrl,
  type LibraryCommand,
  type LibraryData,
  type LibraryItem,
} from '@/shared/user/library'

export class LibraryError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
  }
}

const resourceFields = {
  name: true,
  url: true,
  icon: true,
  description: true,
  category: true,
  resourceType: true,
  tags: true,
} as const

export function countLibrary(userId: string) {
  return prisma.pocketItem.count({ where: { userId } })
}
export async function listLibrary(userId: string): Promise<LibraryData> {
  const [folders, rows] = await prisma.$transaction(
    [
      prisma.pocketFolder.findMany({
        where: { userId },
        select: { id: true, name: true },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      }),
      prisma.pocketItem.findMany({
        where: { userId },
        orderBy: [{ pinned: 'desc' }, { archived: 'asc' }, { savedAt: 'desc' }, { id: 'asc' }],
        select: {
          id: true,
          toolId: true,
          folderId: true,
          savedAt: true,
          lastUsedAt: true,
          useCount: true,
          pinned: true,
          archived: true,
          purchased: true,
          usageStatus: true,
          personalRating: true,
          personalNote: true,
          updatedAt: true,
          customName: true,
          customDescription: true,
          customIcon: true,
          originalUrl: true,
          originalLogo: true,
          tool: { select: { ...resourceFields, status: true, iconUrl: true } },
          privateTool: { select: resourceFields },
        },
      }),
    ],
    { isolationLevel: 'RepeatableRead' },
  )
  return {
    userId,
    folders,
    items: rows.map((r): LibraryItem => {
      const resource = r.privateTool ?? (r.tool?.status === 'active' ? r.tool : null)
      const url = resource && libraryUrl.safeParse(r.originalUrl ?? resource.url)
      return {
        id: r.id,
        toolId: r.toolId,
        available: !!url?.success,
        name: r.customName ?? resource?.name ?? '已下架工具',
        description: r.customDescription ?? resource?.description ?? '',
        url: url?.success ? url.data : '',
        category: normalizeToolCategory(resource?.category ?? 'other'),
        resourceType: normalizeResourceType(resource?.resourceType ?? 'other'),
        tags: resource?.tags ?? [],
        customIcon: r.customIcon,
        originalLogo: personalImage(r.originalLogo),
        iconUrl: r.tool?.status === 'active' ? publicSiteIcon(r.tool.url, r.tool.iconUrl) : null,
        icon: r.customIcon ?? resource?.icon ?? null,
        folderId: r.folderId,
        usageStatus: r.usageStatus === 'using' ? 'using' : 'want',
        personalRating: r.personalRating,
        personalNote: r.personalNote,
        pinned: r.pinned,
        purchased: r.purchased,
        archived: r.archived,
        savedAt: r.savedAt.getTime(),
        lastUsedAt: r.useCount > 0 && r.lastUsedAt ? r.lastUsedAt.getTime() : null,
        useCount: r.useCount,
        updatedAt: r.updatedAt.getTime(),
      }
    }),
  }
}

// Keep paths, query strings and fragments distinct. Index the digest to accommodate long URLs.
function urlKey(value: string) {
  return createHash('sha256').update(new URL(value).href).digest('hex')
}

async function assertFolder(tx: Prisma.TransactionClient, userId: string, id?: string | null) {
  if (
    id &&
    !(await tx.pocketFolder.findUnique({
      where: { userId_id: { userId, id } },
      select: { id: true },
    }))
  )
    throw new LibraryError(404, '文件夹不存在')
}

export async function applyLibraryCommand(userId: string, input: LibraryCommand) {
  await prisma.$transaction(async (tx) => {
    switch (input.action) {
      case 'createFolder':
        await tx.pocketFolder.create({ data: { name: input.name, userId } })
        return
      case 'renameFolder':
        await tx.pocketFolder.update({
          where: { userId_id: { userId, id: input.id } },
          data: { name: input.name },
        })
        return
      case 'deleteFolder':
        await tx.pocketItem.updateMany({
          where: { userId, folderId: input.id },
          data: { folderId: null },
        })
        await tx.pocketFolder.delete({ where: { userId_id: { userId, id: input.id } } })
        return
      case 'create': {
        const {
          name,
          description,
          category,
          resourceType,
          url,
          icon,
          folderId,
          usageStatus,
          personalNote,
          personalRating,
          pinned,
          archived,
          purchased,
        } = input
        await assertFolder(tx, userId, folderId)
        const resource = await tx.privateTool.create({
          data: {
            userId,
            name,
            description,
            category,
            resourceType,
            url,
            icon,
            urlKey: urlKey(url),
          },
          select: { id: true },
        })
        await tx.pocketItem.create({
          data: {
            userId,
            privateToolId: resource.id,
            customIcon: icon,
            folderId,
            usageStatus,
            personalNote,
            personalRating,
            pinned,
            archived,
            purchased,
          },
        })
        return
      }
    }
    const where = { id: input.id, userId }
    const row = await tx.pocketItem.findUnique({
      where,
      select: { privateToolId: true, toolId: true, tool: { select: { status: true } } },
    })
    if (!row) throw new LibraryError(404, '收藏不存在')
    const privateId = row.privateToolId
    if (input.action === 'delete') {
      await tx.pocketItem.delete({ where })
      if (privateId)
        await tx.privateTool.delete({ where: { userId_id: { userId, id: privateId } } })
      return
    }
    if (input.action === 'open') {
      if (!privateId && row.tool?.status !== 'active') throw new LibraryError(409, '该工具不可用')
      await tx.pocketItem.update({
        where,
        data: { useCount: { increment: 1 }, lastUsedAt: new Date() },
      })
      if (row.toolId) {
        const toolId = row.toolId
        await tx.toolActivity.upsert({
          where: { userId_toolId: { userId, toolId } },
          create: { userId, toolId, opens: 1 },
          update: { opens: { increment: 1 } },
        })
      }
      return
    }
    const { name, description, category, resourceType, url, icon, ...personal } = input.patch
    await assertFolder(tx, userId, personal.folderId)
    if (!privateId && (category !== undefined || resourceType !== undefined || url !== undefined))
      throw new LibraryError(400, '公共资源的网址、用途和类型不可在收藏中修改')
    // Compare and change the edit version in one statement, before touching the private source.
    const changed = await tx.pocketItem.updateMany({
      where: { ...where, updatedAt: new Date(input.updatedAt) },
      data: {
        ...personal,
        customIcon: icon,
        updatedAt: new Date(Math.max(Date.now(), input.updatedAt + 1)),
        ...(!privateId ? { customName: name, customDescription: description } : {}),
        ...(privateId && url !== undefined ? { originalUrl: null } : {}),
      },
    })
    if (!changed.count) throw new LibraryError(409, '收藏已发生变化，请刷新后再试')
    if (
      privateId &&
      [name, description, category, resourceType, url, icon].some((v) => v !== undefined)
    ) {
      await tx.privateTool.update({
        where: { userId_id: { userId, id: privateId } },
        data: {
          name,
          description,
          category,
          resourceType,
          url,
          icon,
          urlKey: url ? urlKey(url) : undefined,
        },
      })
    }
  })
}
