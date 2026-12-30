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

export type LibraryFilters = {
  query: string
  status: keyof typeof statuses
  folder: string
  type: string
  category: string
}
export const defaultFilters: LibraryFilters = {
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
  | 'savedAt'
  | 'toolId'
>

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
    .sort(
      (a, b) =>
        Number(a.archived) - Number(b.archived) ||
        Number(b.pinned) - Number(a.pinned) ||
        b.savedAt - a.savedAt,
    )
}

export function guessResourceType(url: string) {
  const parsed = URL.parse(url)
  if (parsed && /^(www\.)?github\.com$/i.test(parsed.hostname)) {
    return /\/skills\/[^/]+|\/skill\.md$/i.test(parsed.pathname) ? 'skill' : 'github'
  }
  return 'website'
}
