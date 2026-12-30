'use client'

import { Plus } from 'lucide-react'
import { useSearchParams } from 'next/navigation'
import { redirectToLoginUnlessAuthenticated } from '@/lib/query/auth-session'
import { useMemo, useState, useSyncExternalStore } from 'react'
import { AppNav } from '@/components/common/app-nav'
import { PageShell } from '@/components/common/page-shell'
import { UnifiedTopBar } from '@/components/common/unified-top-bar'
import { MarketCategoryNav } from '@/app/market/_components/market-category-nav'
import {
  MarketPageSkeleton,
  MarketToolGridSkeleton,
} from '@/app/market/_components/market-page-skeleton'
import { MarketReviewDrawer } from '@/app/market/_components/market-review-drawer'
import { MarketDeleteConfirmModal } from '@/app/market/_components/market-delete-confirm-modal'
import { MarketSubmitModal } from '@/app/market/_components/market-submit-modal'
import { MarketToolGrid } from '@/app/market/_components/market-tool-grid'
import { MarketToolbar } from '@/app/market/_components/market-toolbar'
import { Button } from '@/components/ui/button'
import {
  DisplayPanel,
  DisplayPanelContent,
  DisplayPanelDescription,
  DisplayPanelTitle,
} from '@/components/ui/display-shell'
import { useDebouncedValue } from '@/hooks/use-debounced-value'
import { useMarketPageModel } from '@/app/market/_hooks/use-market-page-model'
import { useAuthenticatedToolActions } from '@/hooks/use-authenticated-tool-actions'
import { useAuthSessionQuery } from '@/lib/query/auth-session'
import {
  useDeleteMarketToolMutation,
  useMarketReviewAggregatesQuery,
  useMarketToolsQuery,
  useSaveMarketFeedbackMutation,
  useSubmitMarketToolMutation,
} from '@/lib/query/market'
import {
  useMarkToolUsedMutation,
  usePocketInventoryQuery,
  useRemoveToolFromPocketMutation,
  useSaveToolToPocketMutation,
} from '@/lib/query/pocket'
import type { MarketSectionKey } from '@/shared/market/market-scope'
import {
  buildActivePocketToolIds,
  isZone,
  parseSection,
  sectionCounts,
  SECTIONS,
  matchesSection,
} from '@/shared/market/market-scope'
import { resolveIsOwnedByViewer } from '@/shared/market/owned-tool-delete'
import { APP_BRAND_TITLE, PAGE_COPY } from '@/shared/copy/ui-copy'

function resolveDeleteErrorMessage(error: unknown): string {
  if (!(error instanceof Error) || !error.message.trim()) {
    return PAGE_COPY.market.deleteOwnedError
  }
  try {
    const parsed = JSON.parse(error.message) as { message?: unknown }
    if (typeof parsed.message === 'string' && parsed.message.trim()) {
      return parsed.message.trim()
    }
  } catch {
    // apiFetch may throw plain text
  }
  return error.message.trim() || PAGE_COPY.market.deleteOwnedError
}

type MarketPageClientProps = {
  initialSection?: MarketSectionKey | null
}

export function MarketPageClient({ initialSection = null }: MarketPageClientProps) {
  const params = useSearchParams()
  const section = params ? parseSection(params.get('section')) : (initialSection ?? 'all')
  const inspiration = section === 'inspiration'
  function selectSection(key: MarketSectionKey) {
    if (key === 'all' || isZone(key)) setQuery('')
    const url = new URL(window.location.href)
    url.searchParams.delete('type')
    if (key === 'all') url.searchParams.delete('section')
    else url.searchParams.set('section', key)
    if (url.href !== window.location.href) window.history.pushState(null, '', url)
  }
  const [query, setQuery] = useState('')
  const [pendingDeleteToolId, setPendingDeleteToolId] = useState<string | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const debouncedQuery = useDebouncedValue(query, 300)
  const { data: authSession, isPending: authPending } = useAuthSessionQuery()
  const { data: pocketInventory = [] } = usePocketInventoryQuery()
  const saveToolToPocketMutation = useSaveToolToPocketMutation()
  const removeToolFromPocketMutation = useRemoveToolFromPocketMutation()
  const markToolUsedMutation = useMarkToolUsedMutation()
  const submitMarketToolMutation = useSubmitMarketToolMutation()
  const deleteMarketToolMutation = useDeleteMarketToolMutation()
  const saveMarketFeedbackMutation = useSaveMarketFeedbackMutation()
  const standard = useMarketToolsQuery()
  const ideas = useMarketToolsQuery('', true)
  const search = useMarketToolsQuery(debouncedQuery, inspiration, Boolean(debouncedQuery.trim()))
  const {
    data: marketTools = [],
    isPending: marketToolsPending,
    isFetching: marketToolsFetching,
    isError: marketToolsError,
    refetch: refetchMarketTools,
  } = debouncedQuery.trim() ? search : inspiration ? ideas : standard
  const { data: reviewAggregates = {}, isPending: reviewAggregatesPending } =
    useMarketReviewAggregatesQuery()
  const hasMounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  )

  const showInitialSkeleton = !hasMounted || (standard.isPending && reviewAggregatesPending)
  const shortQuery = query.trim().length === 1 && !/\p{Script=Han}/u.test(query)
  const showGridSkeleton =
    !showInitialSkeleton && (marketToolsFetching || marketToolsPending || debouncedQuery !== query)

  const pocketToolIds = useMemo(() => buildActivePocketToolIds(pocketInventory), [pocketInventory])
  const authUser =
    authSession != null &&
    authSession.authenticated === true &&
    'user' in authSession &&
    authSession.user != null
      ? authSession.user
      : null
  const isAuthenticated = authUser != null

  const viewerUserId = authUser?.id ?? null

  const counts = useMemo(
    () => sectionCounts(standard.data ?? [], ideas.data?.length),
    [standard.data, ideas.data],
  )
  const mergedMarketTools = useMemo(
    () =>
      marketTools
        .filter((tool) => matchesSection(tool, section))
        .map((tool) => ({
          ...tool,
          isOwnedByViewer: resolveIsOwnedByViewer(tool.createdByUserId, viewerUserId),
          reviewAggregate: reviewAggregates[tool.id] ?? null,
        })),
    [marketTools, section, viewerUserId, reviewAggregates],
  )
  const toolCardActions = useAuthenticatedToolActions({
    authPending,
    isAuthenticated,
    markToolUsed: markToolUsedMutation.mutate,
    saveToolToPocket: saveToolToPocketMutation.mutate,
    getSourceQuestion: () => '从道具库收进口袋',
  })

  const pendingDeleteTool = useMemo(
    () => mergedMarketTools.find((tool) => tool.id === pendingDeleteToolId) ?? null,
    [mergedMarketTools, pendingDeleteToolId],
  )
  const deletePending = deleteMarketToolMutation.isPending

  const handleDeleteOwnedTool = (toolId: string) => {
    setDeleteError(null)
    setPendingDeleteToolId(toolId)
  }

  const handleCloseDeleteConfirm = () => {
    if (deletePending) return
    setPendingDeleteToolId(null)
    setDeleteError(null)
  }

  const handleConfirmDeleteOwnedTool = () => {
    if (!pendingDeleteToolId || deletePending) return
    setDeleteError(null)
    deleteMarketToolMutation.mutate(
      { toolId: pendingDeleteToolId },
      {
        onSuccess: () => {
          setPendingDeleteToolId(null)
          setDeleteError(null)
        },
        onError: (error) => {
          setDeleteError(resolveDeleteErrorMessage(error))
        },
      },
    )
  }

  const marketModel = useMarketPageModel(mergedMarketTools, submitMarketToolMutation.mutateAsync)
  const actions = {
    savedToolIds: pocketToolIds,
    onSaveTool: toolCardActions.saveTool,
    onRemoveTool: (toolId: string) => removeToolFromPocketMutation.mutate({ toolId }),
    onOpenTool: toolCardActions.openTool,
    onReviewTool: (id: string) => {
      if (redirectToLoginUnlessAuthenticated(authPending, isAuthenticated))
        marketModel.openReviewTool(id)
    },
    onDeleteTool: handleDeleteOwnedTool,
  }
  return (
    <PageShell
      className="overflow-hidden lg:flex lg:flex-col"
      contentClassName="pb-24 pt-4 sm:pt-5 lg:h-auto lg:flex-1 lg:overflow-hidden lg:py-4"
      header={
        <UnifiedTopBar
          title={APP_BRAND_TITLE}
          subtitle={PAGE_COPY.market.subtitle}
          rightSlot={<AppNav current="market" />}
        />
      }
    >
      {showInitialSkeleton ? (
        <MarketPageSkeleton />
      ) : (
        <div className="dp-market-workbench lg:h-full lg:grid-rows-[minmax(0,1fr)]">
          <MarketCategoryNav counts={counts} selectedSection={section} onSelect={selectSection} />
          <div className="dp-market-content-shell lg:h-full lg:min-h-0 lg:items-stretch lg:gap-2">
            <MarketToolbar title={SECTIONS[section]} query={query} onQueryChange={setQuery} />
            <div className="dp-market-body-slot min-w-0 px-1 pb-1 lg:grid lg:grid-rows-[minmax(0,1fr)] lg:self-stretch lg:overflow-hidden">
              {shortQuery ? (
                <p className="py-12 text-center text-sm text-slate-600">
                  请输入至少两个英文字符或一个汉字
                </p>
              ) : showGridSkeleton ? (
                <MarketToolGridSkeleton />
              ) : marketToolsError ? (
                <DisplayPanel className="rounded-[1.8rem] border-dashed border-slate-200 bg-slate-50/80 shadow-none">
                  <DisplayPanelContent className="space-y-3 p-6 text-center">
                    <DisplayPanelTitle className="text-xl text-slate-950">
                      {PAGE_COPY.market.loadFailedTitle}
                    </DisplayPanelTitle>
                    <DisplayPanelDescription className="text-sm text-slate-600">
                      {PAGE_COPY.market.loadFailedDescription}
                    </DisplayPanelDescription>
                    <Button
                      type="button"
                      className="mt-2 h-10 rounded-full px-4 text-sm font-bold"
                      onClick={() => void refetchMarketTools()}
                    >
                      {PAGE_COPY.market.loadRetryAction}
                    </Button>
                  </DisplayPanelContent>
                </DisplayPanel>
              ) : mergedMarketTools.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 bg-white/60 py-16 text-center">
                  <h2 className="font-semibold text-slate-900">没有找到匹配的工具</h2>
                  <p className="mt-2 text-sm text-slate-500">
                    {SECTIONS[section]}
                    {query.trim() ? ' · “' + query.trim() + '”' : ''}
                  </p>
                  <Button
                    variant="outline"
                    className="mt-4 rounded-full"
                    onClick={() => selectSection('all')}
                  >
                    浏览全部工具
                  </Button>
                </div>
              ) : (
                <MarketToolGrid
                  key={JSON.stringify([section, debouncedQuery])}
                  tools={mergedMarketTools}
                  {...actions}
                />
              )}
            </div>
          </div>
        </div>
      )}
      <Button
        type="button"
        size="icon"
        aria-label={PAGE_COPY.market.submitAction}
        title={PAGE_COPY.market.submitAction}
        aria-haspopup="dialog"
        disabled={authPending}
        className="fixed bottom-6 right-5 z-20 size-12 rounded-full shadow-lg shadow-sky-500/25 ring-2 ring-white transition-transform hover:bg-sky-600 motion-safe:hover:-translate-y-0.5 lg:right-[max(2rem,calc((100vw-120rem)/2+2rem))]"
        onClick={() => {
          if (redirectToLoginUnlessAuthenticated(authPending, isAuthenticated))
            marketModel.setSubmitOpen(true)
        }}
      >
        <Plus aria-hidden className="size-6" />
      </Button>
      <MarketSubmitModal
        open={marketModel.submitOpen}
        draft={marketModel.draft}
        onClose={() => marketModel.setSubmitOpen(false)}
        onDraftChange={marketModel.setDraft}
        pending={submitMarketToolMutation.isPending}
        error={marketModel.submissionError}
        onSubmit={marketModel.submitDraft}
      />

      <MarketDeleteConfirmModal
        open={pendingDeleteToolId != null}
        toolName={pendingDeleteTool?.name}
        error={deleteError}
        pending={deletePending}
        onClose={handleCloseDeleteConfirm}
        onConfirm={handleConfirmDeleteOwnedTool}
      />

      <MarketReviewDrawer
        key={marketModel.reviewTool?.id ?? 'closed'}
        open={marketModel.reviewOpen}
        tool={marketModel.reviewTool}
        onClose={marketModel.closeReviewTool}
        onSubmit={(input) => {
          saveMarketFeedbackMutation.mutate(input)
          marketModel.closeReviewTool()
        }}
      />
    </PageShell>
  )
}
