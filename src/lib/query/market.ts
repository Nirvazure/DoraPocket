import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '@/lib/query/api-client'
import { useAuthenticatedQueryEnabled } from '@/lib/query/auth-session'
import { queryKeys } from '@/lib/query/query-keys'
import type {
  MarketFeedbackRecord,
  MarketReviewAggregate,
  MarketReviewTag,
  MarketSubmission,
  ToolVote,
} from '@/shared/market/market-types'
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

import type { SubmissionInput as SubmitMarketToolInput } from '@/shared/market/submission'

export function keepMarketDataForViewer(
  previous: ToolItem[] | undefined,
  previousQuery: { queryKey: readonly unknown[] } | undefined,
  userId?: string,
  inspiration = false,
) {
  if (previousQuery?.queryKey[1] !== (inspiration ? 'inspiration' : 'standard')) return undefined
  return previousQuery?.queryKey.at(-1) === (userId ?? null) ? previous : undefined
}

export function getMarketToolsQueryOptions(searchQuery = '', userId?: string, inspiration = false) {
  const normalizedQuery = normalizeMarketSearchQuery(searchQuery) ?? ''

  return {
    queryKey: queryKeys.marketTools.search(normalizedQuery, userId, inspiration),
    queryFn: async ({ signal }: { signal: AbortSignal }) => {
      const params = new URLSearchParams()
      if (normalizedQuery) params.set('q', normalizedQuery)
      if (inspiration) params.set('placement', 'inspiration')
      return apiFetch<ToolItem[]>(
        '/api/market/tools' + (params.size ? '?' + params.toString() : ''),
        { signal },
      )
    },
  }
}

export function useMarketToolsQuery(searchQuery = '', inspiration = false, enabled = true) {
  const { userId } = useAuthenticatedQueryEnabled()
  return useQuery({
    ...getMarketToolsQueryOptions(searchQuery, userId, inspiration),
    enabled,
    placeholderData: (previous, previousQuery) =>
      keepMarketDataForViewer(previous, previousQuery, userId, inspiration),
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

export function useSubmitMarketToolMutation() {
  const queryClient = useQueryClient()

  return useMutation<MarketSubmission[], Error, SubmitMarketToolInput>({
    mutationFn: async (input) =>
      apiFetch<MarketSubmission[]>('/api/tools/submit', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.marketTools.all })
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
