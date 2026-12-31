import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '@/lib/query/api-client'
import { useAuthenticatedQueryEnabled } from '@/lib/query/auth-session'
import { queryKeys } from '@/lib/query/query-keys'
import type {
  MarketFeedbackRecord,
  MarketReviewAggregate,
  MarketReviewTag,
  ToolVote,
} from '@/shared/market/market-types'
import type { CatalogScope } from '@/shared/market/market-scope'
import type { ToolItem } from '@/shared/market/tool-registry'
import { normalizeMarketSearchQuery } from '@/shared/market/market-search-query'

type SaveFeedbackInput = {
  toolId: string
  vote: ToolVote
  starRating?: 1 | 2 | 3 | 4 | 5
  selectedTags?: MarketReviewTag[]
}

type SaveFeedbackResponse = {
  feedback: MarketFeedbackRecord[]
  aggregates: Record<string, MarketReviewAggregate>
}

export function keepMarketDataForViewer(
  previous: ToolItem[] | undefined,
  previousQuery: { queryKey: readonly unknown[] } | undefined,
  userId?: string,
  scope: CatalogScope = 'standard',
) {
  if (previousQuery?.queryKey[1] !== scope) return undefined
  return previousQuery?.queryKey.at(-1) === (userId ?? null) ? previous : undefined
}

export function getMarketToolsQueryOptions(
  searchQuery = '',
  userId?: string,
  scope: CatalogScope = 'standard',
) {
  const normalizedQuery = normalizeMarketSearchQuery(searchQuery) ?? ''

  return {
    queryKey: queryKeys.marketTools.search(normalizedQuery, userId, scope),
    queryFn: async ({ signal }: { signal: AbortSignal }) => {
      const params = new URLSearchParams()
      if (normalizedQuery) params.set('q', normalizedQuery)
      if (scope !== 'standard') params.set('placement', scope)
      return apiFetch<ToolItem[]>(
        '/api/market/tools' + (params.size ? '?' + params.toString() : ''),
        { signal },
      )
    },
  }
}

export function useMarketToolsQuery(
  searchQuery = '',
  scope: CatalogScope = 'standard',
  enabled = true,
) {
  const { userId } = useAuthenticatedQueryEnabled()
  return useQuery({
    ...getMarketToolsQueryOptions(searchQuery, userId, scope),
    enabled,
    placeholderData: (previous, previousQuery) =>
      keepMarketDataForViewer(previous, previousQuery, userId, scope),
  })
}

export function getMarketToolsByIdsQueryOptions(ids: string[], userId?: string) {
  const uniqueIds = [...new Set(ids.filter(Boolean))].sort()

  return {
    queryKey: queryKeys.marketTools.byIds(uniqueIds, userId),
    queryFn: async () => {
      if (uniqueIds.length === 0) return [] as ToolItem[]
      return apiFetch<ToolItem[]>(
        `/api/market/tools/batch?ids=${encodeURIComponent(uniqueIds.join(','))}`,
      )
    },
    enabled: uniqueIds.length > 0,
    staleTime: 60_000,
  }
}

export function useMarketToolsByIdsQuery(ids: string[]) {
  const { userId } = useAuthenticatedQueryEnabled()
  return useQuery(getMarketToolsByIdsQueryOptions(ids, userId))
}

export function useMarketReviewAggregatesQuery() {
  const { enabled, userId } = useAuthenticatedQueryEnabled()

  const query = useQuery<Record<string, MarketReviewAggregate>>({
    queryKey: queryKeys.marketReviewAggregates.list(userId),
    enabled,
    queryFn: async () =>
      (
        await apiFetch<{ aggregates: Record<string, MarketReviewAggregate> }>(
          '/api/me/market/feedback',
        )
      ).aggregates,
  })

  return {
    ...query,
    data: (enabled ? query.data : undefined) ?? {},
  }
}

export function useSaveMarketFeedbackMutation() {
  const { userId } = useAuthenticatedQueryEnabled()
  const queryClient = useQueryClient()

  return useMutation<SaveFeedbackResponse, Error, SaveFeedbackInput>({
    mutationFn: (input) =>
      apiFetch<SaveFeedbackResponse>('/api/me/market/feedback', {
        method: 'POST',
        body: JSON.stringify({
          ...input,
          starRating: input.starRating ?? (input.vote === 'up' ? 5 : 2),
          selectedTags: input.selectedTags ?? [],
        }),
      }),
    onSuccess: ({ aggregates }) => {
      queryClient.setQueryData(queryKeys.marketReviewAggregates.list(userId), aggregates)
    },
  })
}

export function useDeleteMarketToolMutation() {
  const queryClient = useQueryClient()

  return useMutation<{ id: string }, Error, { toolId: string }>({
    mutationFn: async ({ toolId }) =>
      apiFetch<{ id: string }>(`/api/market/tools/${encodeURIComponent(toolId)}`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.marketTools.all })
      void queryClient.invalidateQueries({ queryKey: queryKeys.pocket.all })
    },
  })
}

export function useMoveMarketToolMutation() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async ({
      id,
      updatedAt,
      resourceType,
    }: {
      id: string
      updatedAt: number
      resourceType: string
    }) => {
      const result = await fetch('/api/market/tools/' + encodeURIComponent(id), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ updatedAt, resourceType }),
      })
      if (!result.ok) {
        const body: unknown = await result.json().catch(() => null)
        throw new Error(
          body && typeof body === 'object' && 'message' in body && typeof body.message === 'string'
            ? body.message
            : '移动失败，请刷新后重试',
        )
      }
    },
    onSettled: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: queryKeys.marketTools.all }),
        client.invalidateQueries({ queryKey: ['pocket', 'library'] }),
      ])
    },
  })
}
