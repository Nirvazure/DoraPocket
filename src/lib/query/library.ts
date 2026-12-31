'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/query-keys'
import type { LibraryFilters } from '@/shared/user/library-view'
import {
  libraryCommandSchema,
  type LibraryCommand,
  type LibraryData,
  type LibraryItem,
} from '@/shared/user/library'

class LibraryConflict extends Error {}
async function request<T>(userId: string, init: RequestInit, params = ''): Promise<T> {
  const response = await fetch('/api/me/library' + params, {
    ...init,
    cache: 'no-store',
    headers: { 'X-Library-User': userId, 'Content-Type': 'application/json' },
  })
  if (!response.ok) {
    const error = await response.json().catch(() => null)
    const Failure = response.status === 409 ? LibraryConflict : Error
    throw new Failure(typeof error?.message === 'string' ? error.message : '操作失败，请稍后重试')
  }
  return response.json()
}

export function useLibraryCount(userId: string | null) {
  return useQuery({
    queryKey: [...queryKeys.pocket.library(userId ?? ''), 'count'],
    enabled: !!userId,
    staleTime: 60_000,
    queryFn: ({ signal }) => request<{ count: number }>(userId ?? '', { signal }, '?view=count'),
  })
}
export function useLibrary(userId: string, filters: LibraryFilters, page: number) {
  const client = useQueryClient()
  const key = queryKeys.pocket.library(userId)
  const pages = [...key, 'page']
  const library = useQuery<LibraryData>({
    queryKey: [...pages, filters, page],
    enabled: !!userId,
    gcTime: 600_000,
    staleTime: 60_000,
    placeholderData: (previous) => (previous?.userId === userId ? previous : undefined),
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({ ...filters, page: String(page) })
      const result = await request<LibraryData>(userId, { signal }, '?' + params)
      if (result.userId !== userId) throw new Error('账号已切换，请刷新页面')
      return result
    },
  })
  const ids = library.isPlaceholderData
    ? []
    : (library.data?.items ?? [])
        .filter((item) => !item.customIcon)
        .map((item) => item.id)
        .sort()
  const icons = useQuery({
    queryKey: [...key, 'icons', ids],
    enabled: ids.length > 0,
    staleTime: 600_000,
    gcTime: 600_000,
    retry: false,
    queryFn: ({ signal }) => {
      const params = new URLSearchParams({ view: 'icons' })
      for (const id of ids) params.append('id', id)
      return request<Record<string, string | null>>(userId, { signal }, '?' + params)
    },
  })
  type Opened = { previousVersion: number } & Pick<
    LibraryItem,
    'id' | 'useCount' | 'lastUsedAt' | 'updatedAt'
  >
  const change = useMutation({
    mutationKey: key,
    gcTime: 0,
    scope: { id: 'library-' + userId },
    mutationFn: async (input: LibraryCommand) => {
      const parsed = libraryCommandSchema.safeParse(input)
      if (!parsed.success)
        throw new Error('请检查名称和链接，链接需以 http:// 或 https:// 开头且不能含账号密码。')
      return request<{ ok: true; opened?: Opened; warning?: string; visibilityChanged?: boolean }>(
        userId,
        {
          method: 'POST',
          body: JSON.stringify(parsed.data),
        },
      )
    },
    onSuccess: async ({ opened, visibilityChanged }, cmd) => {
      if (cmd.action === 'open' && opened) {
        const { previousVersion, ...patch } = opened
        await client.cancelQueries({
          queryKey: pages,
          predicate: (query) => query.state.data !== undefined,
        })
        client.setQueriesData<LibraryData>({ queryKey: pages }, (data) => {
          if (
            !data?.items.some((item) => item.id === patch.id && item.updatedAt === previousVersion)
          )
            return undefined
          return {
            ...data,
            items: data.items.map((item) => (item.id === patch.id ? { ...item, ...patch } : item)),
          }
        })
        void client.invalidateQueries({
          queryKey: pages,
          predicate: (query) => {
            const options = query.queryKey[pages.length]
            if (
              options &&
              typeof options === 'object' &&
              'sort' in options &&
              (options.sort === 'opened' || options.sort === 'count')
            )
              return true
            const data = client.getQueryData<LibraryData>(query.queryKey)
            return !!data?.items.some(
              (item) => item.id === patch.id && item.updatedAt < patch.updatedAt,
            )
          },
        })
        void client.invalidateQueries({ queryKey: queryKeys.pocket.list(userId) })
        return
      }
      await Promise.all([
        visibilityChanged && client.invalidateQueries({ queryKey: queryKeys.marketTools.all }),
        client.invalidateQueries({ queryKey: pages }),
        ['create', 'delete'].includes(cmd.action) &&
          client.invalidateQueries({ queryKey: [...key, 'count'] }),
        (visibilityChanged || ['create', 'update', 'delete'].includes(cmd.action)) &&
          client.invalidateQueries({ queryKey: queryKeys.pocket.list(userId) }),
      ])
    },
    onError: (error) => {
      if (error instanceof LibraryConflict) void client.invalidateQueries({ queryKey: pages })
    },
  })
  return { library, change, logos: icons.data }
}
