import { collectionCategory, COLLECTION_CATEGORIES } from '@/shared/market/resource-types'
import { z } from 'zod'
import type { LibraryItem } from '@/shared/user/library'

export const statuses = {
  all: '全部',
  want: '想用',
  using: '在用',
}

export const sortOptions = {
  default: '最近收藏',
  opened: '最近打开',
  count: '打开次数',
  rating: '个人评分',
  name: '名称顺序',
}
export type LibraryFilters = {
  sort: keyof typeof sortOptions
  query: string
  status: keyof typeof statuses
  folder: string
  type: string
}
export const defaultFilters: LibraryFilters = {
  sort: 'default',
  query: '',
  status: 'all',
  folder: '',
  type: '',
}

export const libraryPageSize = 12
export const libraryPageSchema = z.object({
  page: z.coerce.number().int().min(1).max(100000).default(1),
  status: z.enum(['all', 'want', 'using']).default('all'),
  sort: z
    .enum(['default', 'saved', 'opened', 'count', 'rating', 'name'])
    .default('default')
    .transform((sort) => (sort === 'saved' ? 'default' : sort)),
  query: z.string().max(512).default(''),
  folder: z.string().max(256).default(''),
  type: z.string().max(80).default(''),
})
type Searchable = Pick<
  LibraryItem,
  | 'name'
  | 'description'
  | 'personalNote'
  | 'url'
  | 'tags'
  | 'resourceType'
  | 'folderId'
  | 'usageStatus'
  | 'personalRating'
  | 'lastUsedAt'
  | 'useCount'
  | 'savedAt'
>

export function folderCounts(groups: { folderId: string | null; _count: number }[]) {
  const counts: Record<string, number> = { '': 0 }
  for (const group of groups) {
    counts[group.folderId ?? 'none'] = group._count
    counts[''] += group._count
  }
  return counts
}

export function filterLibrary<T extends Searchable>(items: T[], filters: LibraryFilters): T[] {
  const { status, folder, type } = filters
  const query = filters.query.trim().toLowerCase()
  return items
    .filter((item) => {
      if (folder && folder !== (item.folderId ?? 'none')) return false
      const group = collectionCategory(item)
      if (type && type !== group) return false
      if (
        query &&
        ![
          COLLECTION_CATEGORIES[group],
          item.name,
          item.description,
          item.personalNote,
          item.url,
          ...item.tags,
        ].some((text) => text.toLowerCase().includes(query))
      )
        return false
      return status === 'all' || item.usageStatus === status
    })
    .sort((a, b) => {
      const newest = b.savedAt - a.savedAt
      switch (filters.sort) {
        case 'name':
          return a.name.localeCompare(b.name, 'zh-CN', { numeric: true }) || newest
        case 'rating':
          return (b.personalRating ?? 0) - (a.personalRating ?? 0) || newest
        case 'count':
          return b.useCount - a.useCount || newest
        case 'opened':
          return (b.lastUsedAt ?? 0) - (a.lastUsedAt ?? 0) || newest
        default:
          return newest
      }
    })
}
