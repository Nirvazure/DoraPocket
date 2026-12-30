'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/query-keys'
import { libraryCommandSchema, type LibraryCommand, type LibraryData } from '@/shared/user/library'

async function request<T>(userId: string, init: RequestInit, countOnly = false): Promise<T> {
  const response = await fetch(countOnly ? '/api/me/library?view=count' : '/api/me/library', {
    ...init,
    cache: 'no-store',
    headers: { 'X-Library-User': userId, 'Content-Type': 'application/json' },
  })
  if (!response.ok) {
    const error = await response.json().catch(() => null)
    throw new Error(typeof error?.message === 'string' ? error.message : '操作失败，请稍后重试')
  }
  return response.json()
}

export function useLibraryCount(userId: string | null) {
  return useQuery({
    queryKey: [...queryKeys.pocket.library(userId ?? ''), 'count'],
    enabled: !!userId,
    gcTime: 0,
    queryFn: ({ signal }) => request<{ count: number }>(userId ?? '', { signal }, true),
  })
}
export function useLibrary(userId: string) {
  const client = useQueryClient()
  const key = queryKeys.pocket.library(userId)
  const library = useQuery({
    queryKey: key,
    enabled: !!userId,
    gcTime: 0,
    staleTime: 0,
    refetchOnWindowFocus: true,
    queryFn: async ({ signal }) => {
      const result = await request<LibraryData>(userId, { signal })
      if (result.userId !== userId) throw new Error('账号已切换，请刷新页面')
      return result
    },
  })
  const change = useMutation({
    mutationKey: key,
    gcTime: 0,
    scope: { id: 'library-' + userId },
    mutationFn: async (input: LibraryCommand) => {
      const parsed = libraryCommandSchema.safeParse(input)
      if (!parsed.success)
        throw new Error('请检查名称和链接，链接需以 http:// 或 https:// 开头且不能含账号密码。')
      return request<{ ok: true }>(userId, { method: 'POST', body: JSON.stringify(parsed.data) })
    },
    onSettled: async (_, error, cmd) => {
      await Promise.all([
        client.invalidateQueries({ queryKey: key }),
        !error &&
          ['update', 'open', 'delete'].includes(cmd.action) &&
          client.invalidateQueries({ queryKey: queryKeys.pocket.list(userId) }),
      ])
    },
  })
  return { library, change }
}
