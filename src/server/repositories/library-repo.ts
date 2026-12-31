import 'server-only'
import { requiresPrivateSave } from '@/shared/site-metadata'
import { publicSiteIcon, personalImage } from '@/server/market/site-icon'
import {
  folderCounts,
  filterLibrary,
  libraryPageSize,
  type LibraryFilters,
} from '@/shared/user/library-view'
import { createHash } from 'node:crypto'
import type { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/server/db/prisma'
import {
  createImportedToolId,
  invalidateRecommendationCatalog,
  updateToolIndex,
} from '@/server/repositories/tool-repo'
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
export async function listLibraryIcons(userId: string, ids: string[]) {
  const rows = await prisma.pocketItem.findMany({
    where: { userId, id: { in: ids } },
    select: { id: true, originalLogo: true },
  })
  return Object.fromEntries(rows.map((row) => [row.id, personalImage(row.originalLogo)]))
}

export async function listLibrary(
  userId: string,
  options: LibraryFilters & { page: number },
  snapshot?: Prisma.TransactionClient,
): Promise<LibraryData> {
  const { page, ...filters } = options
  // Default browsing uses database pagination. Locale sorting and full-text filters
  // retain the exact existing comparison semantics, without fetching image JSON.
  const direct =
    !filters.query.trim() &&
    !filters.type &&
    filters.status === 'all' &&
    ['default', 'count'].includes(filters.sort)
  const where = { userId, folderId: filters.folder === 'none' ? null : filters.folder || undefined }
  const read = async (tx: Prisma.TransactionClient) => {
    const folders = await tx.pocketFolder.findMany({
      where: { userId },
      select: { id: true, name: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    })
    const groups = await tx.pocketItem.groupBy({
      by: ['folderId'],
      where: { userId },
      _count: true,
    })
    const counts = folderCounts(groups)
    const total = Object.hasOwn(counts, filters.folder) ? counts[filters.folder] : 0
    const current = Math.min(page, Math.max(1, Math.ceil(total / libraryPageSize)))
    const rows = await tx.pocketItem.findMany({
      where,
      ...(direct && !snapshot
        ? { skip: (current - 1) * libraryPageSize, take: libraryPageSize }
        : {}),
      orderBy: [
        ...(filters.sort === 'count' ? [{ useCount: 'desc' as const }] : []),
        { savedAt: 'desc' },
        { id: 'asc' },
      ],
      select: {
        id: true,
        toolId: true,
        folderId: true,
        savedAt: true,
        lastUsedAt: true,
        useCount: true,
        usageStatus: true,
        personalRating: true,
        personalNote: true,
        updatedAt: true,
        customName: true,
        customDescription: true,
        customIcon: true,
        originalUrl: true,
        tool: {
          select: {
            ...resourceFields,
            placement: true,
            status: true,
            iconUrl: true,
            createdByUserId: true,
            updatedAt: true,
          },
        },
        privateTool: { select: resourceFields },
      },
    })
    const items = rows.map((r): LibraryItem => {
      const owned = !!r.privateTool || r.tool?.createdByUserId === userId
      const published = r.tool?.status === 'active'
      const tool = r.tool && (owned || published) ? r.tool : null
      const resource = r.privateTool ?? tool
      const iconUrl =
        r.tool && (owned || published) ? publicSiteIcon(r.tool.url, r.tool.iconUrl) : null
      const url = resource && libraryUrl.safeParse(r.originalUrl ?? resource.url)
      return {
        id: r.id,
        toolId: r.toolId,
        available: !!url?.success,
        name: r.customName ?? resource?.name ?? '已下架工具',
        description: r.customDescription ?? resource?.description ?? '',
        url: url?.success ? url.data : '',
        category: normalizeToolCategory(resource?.category ?? 'other'),
        resourceType:
          tool?.placement === 'inspiration_only'
            ? 'inspiration'
            : normalizeResourceType(resource?.resourceType ?? 'other'),
        tags: resource?.tags ?? [],
        customIcon: r.customIcon,
        iconUrl,
        owned,
        published,
        publicInfo:
          owned && tool
            ? {
                version: tool.updatedAt.getTime(),
                name: tool.name,
                description: tool.description,
                url: tool.url,
                category: normalizeToolCategory(tool.category),
                inspirationOnly: tool.placement === 'inspiration_only',
                resourceType:
                  tool.placement === 'inspiration_only'
                    ? 'inspiration'
                    : normalizeResourceType(tool.resourceType),
                tags: tool.tags,
                icon: tool.icon,
                iconUrl,
              }
            : undefined,
        icon: r.customIcon ?? resource?.icon ?? null,
        folderId: r.folderId,
        usageStatus: r.usageStatus === 'using' ? 'using' : 'want',
        personalRating: r.personalRating,
        personalNote: r.personalNote,
        savedAt: r.savedAt.getTime(),
        lastUsedAt: r.useCount > 0 && r.lastUsedAt ? r.lastUsedAt.getTime() : null,
        useCount: r.useCount,
        updatedAt: r.updatedAt.getTime(),
      }
    })
    if (direct) return { userId, folders, counts, total, page: current, items }
    const matches = filterLibrary(items, filters)
    const selected = Math.min(page, Math.max(1, Math.ceil(matches.length / libraryPageSize)))
    return {
      userId,
      folders,
      counts,
      total: matches.length,
      page: selected,
      items: matches.slice((selected - 1) * libraryPageSize, selected * libraryPageSize),
    }
  }
  return snapshot ? read(snapshot) : prisma.$transaction(read, { isolationLevel: 'RepeatableRead' })
}

// Keep paths, query strings and fragments distinct. Index the digest to accommodate long URLs.
function urlVariants(value: string) {
  const url = new URL(value)
  return url.href === url.origin + '/' ? [value, url.href, url.origin] : [value, url.href]
}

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
  const result = await prisma.$transaction(async (tx) => {
    switch (input.action) {
      case 'publish':
      case 'editPublic':
      case 'unpublish':
        return changePublication(tx, userId, input)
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
        } = input
        await assertFolder(tx, userId, folderId)
        const variants = urlVariants(url)
        const saved = await tx.pocketItem.findFirst({
          where: {
            userId,
            OR: [
              { privateTool: { userId, urlKey: urlKey(url) } },
              { originalUrl: { in: variants } },
              { originalUrl: null, tool: { url: { in: variants }, status: 'active' } },
            ],
          },
          select: { id: true },
        })
        if (saved) throw new LibraryError(409, '该网址已收藏，可在口袋中直接编辑')
        const findExisting = () =>
          tx.tool.findFirst({
            where: {
              url: { in: variants },
              OR: [{ status: 'active' }, { status: 'inactive', createdByUserId: userId }],
            },
            select: { id: true, name: true, description: true },
          })
        const personal = {
          userId,
          customIcon: icon,
          folderId,
          usageStatus,
          personalNote,
          personalRating,
          originalLogo: input.iconDataUrl ? { webp: input.iconDataUrl.split(',')[1] } : undefined,
        }
        let existing = await findExisting()
        // Old forms promised private storage and sent no visibility choice.
        if (!existing && input.privateOnly === false && !requiresPrivateSave(url)) {
          const fields = { name, description, category, resourceType, url, tags: input.tags ?? [] }
          const toolId = await insertPublicTool(tx, userId, fields, icon ?? null)
          if (toolId) {
            await tx.pocketItem.create({ data: { ...personal, toolId } })
            return recordPublication(
              tx,
              userId,
              toolId,
              fields,
              icon ? null : (input.iconDataUrl ?? null),
            )
          }
          // A concurrent insert can win between the lookup and the unique-key check.
          existing = await findExisting()
          if (!existing) throw new LibraryError(409, '该网址暂时无法公开，可选择仅自己可见')
        }
        if (existing) {
          await tx.pocketItem.create({
            data: {
              ...personal,
              toolId: existing.id,
              customName: name === existing.name ? null : name,
              customDescription:
                !description || description === existing.description ? null : description,
            },
          })
          return
        }
        const resource = await tx.privateTool.create({
          data: {
            userId,
            name,
            description,
            category,
            resourceType,
            url,
            icon,
            tags: input.tags ?? [],
            urlKey: urlKey(url),
          },
          select: { id: true },
        })
        await tx.pocketItem.create({
          data: {
            ...personal,
            privateToolId: resource.id,
          },
        })
        return
      }
    }
    const where = { id: input.id, userId }
    const row = await tx.pocketItem.findUnique({
      where,
      select: {
        updatedAt: true,
        privateToolId: true,
        toolId: true,
        tool: { select: { status: true, createdByUserId: true } },
      },
    })
    if (!row) throw new LibraryError(404, '收藏不存在')
    const privateId = row.privateToolId
    if (input.action === 'delete') {
      if (input.updatedAt !== undefined && input.updatedAt !== row.updatedAt.getTime())
        throw new LibraryError(409, '收藏已发生变化，请刷新后再试')
      if (row.tool?.createdByUserId === userId && row.tool.status === 'active')
        throw new LibraryError(409, '请先取消公开，再删除工具')
      await tx.pocketItem.delete({ where: { ...where, updatedAt: row.updatedAt } })
      if (privateId)
        await tx.privateTool.delete({ where: { userId_id: { userId, id: privateId } } })
      return
    }
    if (input.action === 'open') {
      if (!privateId && row.tool?.status !== 'active' && row.tool?.createdByUserId !== userId)
        throw new LibraryError(409, '该工具不可用')
      const opened = await tx.pocketItem.update({
        where: { ...where, updatedAt: row.updatedAt },
        select: { id: true, updatedAt: true, useCount: true, lastUsedAt: true },
        data: { useCount: { increment: 1 }, lastUsedAt: new Date() },
      })
      if (row.toolId && row.tool?.status === 'active') {
        const toolId = row.toolId
        await tx.toolActivity.upsert({
          where: { userId_toolId: { userId, toolId } },
          create: { userId, toolId, opens: 1 },
          update: { opens: { increment: 1 } },
        })
      }
      return {
        previousVersion: row.updatedAt.getTime(),
        id: opened.id,
        useCount: opened.useCount,
        lastUsedAt: opened.lastUsedAt?.getTime() ?? null,
        updatedAt: opened.updatedAt.getTime(),
      }
    }
    const { name, description, category, resourceType, url, icon, tags, ...personal } = input.patch
    await assertFolder(tx, userId, personal.folderId)
    if (
      !privateId &&
      (tags !== undefined ||
        category !== undefined ||
        resourceType !== undefined ||
        url !== undefined)
    )
      throw new LibraryError(400, '请在公开资料中修改资源分类和标签')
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
      [name, description, category, resourceType, url, icon, tags].some((v) => v !== undefined)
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
          tags,
          urlKey: url ? urlKey(url) : undefined,
        },
      })
    }
  })
  if (result && 'visibilityChanged' in result) invalidateRecommendationCatalog()
  return result
}

type PublicFields = Pick<
  LibraryItem,
  'name' | 'url' | 'description' | 'category' | 'resourceType' | 'tags'
>

async function insertPublicTool(
  tx: Prisma.TransactionClient,
  userId: string,
  fields: PublicFields,
  icon: string | null,
) {
  const id = createImportedToolId(new URL(fields.url).href)
  const { count } = await tx.tool.createMany({
    data: [{ id, createdByUserId: userId, ...fields, icon }],
    skipDuplicates: true,
  })
  return count ? id : null
}

async function recordPublication(
  tx: Prisma.TransactionClient,
  userId: string,
  toolId: string,
  fields: PublicFields,
  logo: string | null,
) {
  await updateToolIndex(tx, { id: toolId, ...fields })
  const { name, url, description, tags } = fields
  await tx.marketSubmission.create({
    data: { userId, toolId, name, url, description, tags, status: 'listed' },
  })
  return { visibilityChanged: true, publishedId: toolId, logo }
}

type Publication = Extract<LibraryCommand, { action: 'publish' | 'editPublic' | 'unpublish' }>

async function changePublication(tx: Prisma.TransactionClient, userId: string, input: Publication) {
  const where = { id: input.id, userId }
  const row = await tx.pocketItem.findUnique({
    where,
    select: {
      updatedAt: true,
      originalUrl: true,
      originalLogo: true,
      customIcon: true,
      privateTool: {
        select: { id: true, userId: true, name: true, description: true, url: true, icon: true },
      },
      tool: {
        select: {
          id: true,
          createdByUserId: true,
          status: true,
          updatedAt: true,
          url: true,
          placement: true,
        },
      },
    },
  })
  if (!row) throw new LibraryError(404, '收藏不存在')
  const { tool, privateTool } = row
  if (tool ? tool.createdByUserId !== userId : privateTool?.userId !== userId)
    throw new LibraryError(403, '只有添加者能管理公开状态')
  const stale = () => new LibraryError(409, '工具已变化，请刷新后重新确认')
  if (
    row.updatedAt.getTime() !== input.updatedAt ||
    tool?.updatedAt.getTime() !== input.toolVersion
  )
    throw stale()
  if (input.action !== 'publish' && tool?.status !== 'active') throw stale()
  if (input.action === 'publish' && tool && tool.status !== 'inactive') throw stale()
  const nextVersion = new Date(Math.max(Date.now(), input.updatedAt + 1))
  const toolWhere = {
    id: tool?.id,
    createdByUserId: userId,
    status: tool?.status,
    updatedAt: tool?.updatedAt,
  }
  if (input.action === 'unpublish') {
    if (!tool) throw stale()
    const changed = await tx.tool.updateMany({ where: toolWhere, data: { status: 'inactive' } })
    if (!changed.count) throw stale()
    await tx.pocketItem.update({
      where: { ...where, updatedAt: row.updatedAt },
      data: { updatedAt: nextVersion },
    })
    return { visibilityChanged: true, publishedId: null }
  }

  if (tool?.placement === 'inspiration_only' && input.resourceType !== 'inspiration')
    throw new LibraryError(403, '灵感专区工具不能改为其他分类')
  if (input.action === 'publish' && requiresPrivateSave(input.url))
    throw new LibraryError(400, '该链接可能含敏感信息，仅自己可见')
  const sourceUrl = tool?.url ?? row.originalUrl ?? privateTool?.url
  if (!sourceUrl || sourceUrl.trim() !== input.url) throw stale()
  const variants = urlVariants(input.url)
  const publicFields = {
    url: input.url,
    name: input.name,
    description: input.description,
    category: input.category,
    resourceType: input.resourceType,
    tags: [...new Set(input.tags)],
  }
  let toolId: string
  if (input.action === 'publish') {
    const duplicate = await tx.tool.findFirst({
      where: { url: { in: variants }, ...(tool ? { id: { not: tool.id } } : {}) },
      select: { id: true },
    })
    if (duplicate) throw new LibraryError(409, '该网址已有工具记录，无法重复公开')
  }
  if (tool) {
    toolId = tool.id
    const changed = await tx.tool.updateMany({
      where: toolWhere,
      data: { ...publicFields, status: 'active' },
    })
    if (!changed.count) throw stale()
  } else {
    if (!privateTool) throw stale()
    const created = await insertPublicTool(
      tx,
      userId,
      publicFields,
      row.customIcon ?? privateTool.icon,
    )
    if (!created) throw new LibraryError(409, '该网址已有工具记录，无法重复公开')
    toolId = created
  }

  // Switch the existing collection in place. No folder, rating, note or usage data goes into Tool.
  await tx.pocketItem.update({
    where: { ...where, updatedAt: row.updatedAt },
    data: {
      updatedAt: nextVersion,
      ...(privateTool
        ? {
            toolId,
            privateToolId: null,
            customName: privateTool.name === input.name ? null : privateTool.name,
            customDescription:
              !privateTool.description || privateTool.description === input.description
                ? null
                : privateTool.description,
          }
        : {}),
    },
  })
  if (privateTool)
    await tx.privateTool.delete({ where: { userId_id: { userId, id: privateTool.id } } })
  const logo =
    input.action === 'publish' && input.includeLogo && privateTool && !row.customIcon
      ? personalImage(row.originalLogo)
      : null
  return recordPublication(tx, userId, toolId, publicFields, logo)
}

export async function attachPublishedIcon(userId: string, toolId: string, iconUrl: string) {
  const result = await prisma.tool.updateMany({
    where: { id: toolId, createdByUserId: userId, status: 'active', iconUrl: null },
    data: { iconUrl },
  })
  if (result.count) invalidateRecommendationCatalog()
}
