import type { LibraryItem } from '@/shared/user/library'

export const statuses = {
  all: '全部',
  want: '想用',
  using: '在用',
  pinned: '已置顶',
  purchased: '已购',
  private: '私人',
  archived: '已归档',
}

export const sortOptions = {
  default: '默认排序',
  saved: '最近收藏',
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
  category: string
}
export const defaultFilters: LibraryFilters = {
  sort: 'default',
  query: '',
  status: 'all',
  folder: '',
  type: '',
  category: '',
}

type Searchable = Pick<
  LibraryItem,
  | 'name'
  | 'description'
  | 'personalNote'
  | 'url'
  | 'tags'
  | 'category'
  | 'resourceType'
  | 'folderId'
  | 'usageStatus'
  | 'archived'
  | 'pinned'
  | 'purchased'
  | 'personalRating'
  | 'lastUsedAt'
  | 'useCount'
  | 'savedAt'
  | 'toolId'
>

export function folderCounts(items: Pick<LibraryItem, 'folderId'>[]) {
  const counts = new Map<string, number>([['', items.length]])
  for (const item of items) {
    const key = item.folderId ?? 'none'
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return counts
}

export function filterLibrary<T extends Searchable>(items: T[], filters: LibraryFilters): T[] {
  const { status, folder, type, category } = filters
  const query = filters.query.trim().toLowerCase()
  return items
    .filter((item) => {
      if (folder && folder !== (item.folderId ?? 'none')) return false
      if (type && type !== item.resourceType) return false
      if (category && category !== item.category) return false
      if (
        query &&
        ![item.name, item.description, item.personalNote, item.url, ...item.tags].some((text) =>
          text.toLowerCase().includes(query),
        )
      )
        return false
      if (status === 'all') return true
      if (status === 'archived') return item.archived
      if (item.archived) return false
      if (status === 'private') return item.toolId === null
      if (status === 'pinned' || status === 'purchased') return item[status]
      return item.usageStatus === status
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
        case 'saved':
          return newest
        default:
          return (
            Number(a.archived) - Number(b.archived) || Number(b.pinned) - Number(a.pinned) || newest
          )
      }
    })
}

export function guessResourceType(url: string) {
  const parsed = URL.parse(url)
  if (parsed && /^(www\.)?github\.com$/i.test(parsed.hostname)) {
    return /\/skills\/[^/]+|\/skill\.md$/i.test(parsed.pathname) ? 'skill' : 'github'
  }
  return 'website'
}
