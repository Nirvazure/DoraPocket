'use client'

import { PersonalLibrary } from './_components/personal-library'
import {
  RESOURCE_TYPE_LABELS,
  isResourceType,
  type ResourceType,
} from '@/shared/market/resource-types'
import { useMemo, useState, useSyncExternalStore } from 'react'
import { LogIn, Store, FolderHeart } from 'lucide-react'
import { AppNav } from '@/components/common/app-nav'
import { PageShell } from '@/components/common/page-shell'
import { UnifiedTopBar } from '@/components/common/unified-top-bar'
import { MarketCategoryNav } from '@/app/market/_components/market-category-nav'
import { MarketCuratedHome } from '@/app/market/_components/market-curated-home'
import {
  MarketPageSkeleton,
  MarketToolGridSkeleton,
} from '@/app/market/_components/market-page-skeleton'
import { MarketReviewDrawer } from '@/app/market/_components/market-review-drawer'
import { MarketDeleteConfirmModal } from '@/app/market/_components/market-delete-confirm-modal'
import { MarketSubmitModal } from '@/app/market/_components/market-submit-modal'
import { MarketToolGrid } from '@/app/market/_components/market-tool-grid'
import { MarketToolbar } from '@/app/market/_components/market-toolbar'
import { Button, buttonVariants } from '@/components/ui/button'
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
import { cn } from '@/lib/utils'
import type { MarketSectionKey } from '@/shared/market/market-scope'
import {
  buildActivePocketToolIds,
  DISCOVER_HOME_SECTION_KEY,
  type MarketDiscoverSectionKey,
  type MarketToolCardItem,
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

function rankFeaturedTool(tool: {
  reviewAggregate: { averageStar: number | null; reviewCount: number } | null
  ratingSummary: { score: number }
  usageStats: { saves: number }
  tags: string[]
}) {
  const aggregate = tool.reviewAggregate
  return (
    (aggregate?.averageStar ?? 0) * 24 +
    (aggregate?.reviewCount ?? 0) * 4 +
    Math.max(0, tool.ratingSummary.score) * 3 +
    tool.usageStats.saves * 0.5 +
    tool.tags.length * 1.5
  )
}

export function MarketPageClient({ initialSection = null }: MarketPageClientProps) {
  const [resource, setResource] = useState<ResourceType | 'all'>('all')
  const [query, setQuery] = useState('')
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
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
  const {
    data: marketTools = [],
    isPending: marketToolsPending,
    isFetching: marketToolsFetching,
    isError: marketToolsError,
    refetch: refetchMarketTools,
  } = useMarketToolsQuery(debouncedQuery, resource === 'inspiration')
  const { data: reviewAggregates = {}, isPending: reviewAggregatesPending } =
    useMarketReviewAggregatesQuery()
  const hasMounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  )

  const showInitialSkeleton = !hasMounted || (marketToolsPending && reviewAggregatesPending)
  const showGridSkeleton = !showInitialSkeleton && marketToolsFetching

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

  const mergedMarketTools = useMemo(() => {
    return marketTools
      .filter(
        (tool) =>
          resource === 'all' ||
          (tool.resourceType ?? 'other') === resource ||
          (resource === 'inspiration' && tool.placement === 'inspiration_only'),
      )
      .map((tool) => ({
        ...tool,
        isOwnedByViewer: resolveIsOwnedByViewer(tool.createdByUserId, viewerUserId),
      }))
  }, [marketTools, resource, viewerUserId])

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

  const marketModel = useMarketPageModel(
    mergedMarketTools,
    reviewAggregates,
    submitMarketToolMutation.mutateAsync,
    { pocketToolIds, initialSection, query, onQueryChange: setQuery },
  )

  const hasQuery = marketModel.query.trim().length > 0
  const showDiscoverHomepage =
    marketModel.marketScope === 'discover' &&
    resource === 'all' &&
    !hasQuery &&
    marketModel.selectedSection === DISCOVER_HOME_SECTION_KEY

  const featuredMarketTools = useMemo(
    () =>
      mergedMarketTools
        .map(
          (tool): MarketToolCardItem => ({
            ...tool,
            reviewAggregate: reviewAggregates[tool.id] ?? null,
          }),
        )
        .sort((a, b) => rankFeaturedTool(b) - rankFeaturedTool(a))
        .slice(0, 6),
    [mergedMarketTools, reviewAggregates],
  )

  const inPocket = marketModel.marketScope === 'pocket'
  const loading = inPocket ? !hasMounted || authPending : showInitialSkeleton
  return (
    <PageShell
      className="overflow-hidden"
      contentClassName="pb-5 pt-4 sm:pt-5 lg:pt-6"
      header={
        <UnifiedTopBar
          title={APP_BRAND_TITLE}
          subtitle={PAGE_COPY.market.subtitle}
          rightSlot={<AppNav current="market" />}
        />
      }
    >
      {loading ? (
        <MarketPageSkeleton />
      ) : inPocket ? (
        <div className="dp-market-content-shell mb-16">
          {viewerUserId ? (
            <PersonalLibrary key={viewerUserId} userId={viewerUserId} />
          ) : (
            <DisplayPanel className="rounded-[1.8rem] border-dashed border-slate-200 bg-slate-50/80 shadow-none">
              <DisplayPanelContent className="space-y-3 p-6 text-center">
                <DisplayPanelTitle className="text-xl text-slate-950">
                  先登录，再管理口袋里的工具
                </DisplayPanelTitle>
                <DisplayPanelDescription className="text-sm text-slate-600">
                  登录后，DoraPocket 才能为你同步收藏和使用记录。
                </DisplayPanelDescription>
                <a
                  href="/login"
                  className={cn(
                    buttonVariants({ variant: 'default' }),
                    'mt-2 inline-flex h-10 rounded-full px-4 text-sm font-bold',
                  )}
                >
                  <LogIn className="h-4 w-4" />
                  去登录
                </a>
              </DisplayPanelContent>
            </DisplayPanel>
          )}
        </div>
      ) : (
        <div
          className={cn('dp-market-workbench', sidebarCollapsed && 'dp-market-workbench-collapsed')}
        >
          <MarketCategoryNav
            navigationEntries={
              marketModel.navigationEntries as ReadonlyArray<
                readonly [MarketDiscoverSectionKey, string]
              >
            }
            categoryCounts={marketModel.categoryCounts}
            selectedSection={marketModel.selectedSection}
            collapsed={sidebarCollapsed}
            onToggleCollapsed={() => setSidebarCollapsed((value) => !value)}
            onSelect={marketModel.selectSection}
          />

          <div className="dp-market-content-shell">
            <MarketToolbar
              query={marketModel.query}
              onQueryChange={marketModel.setQuery}
              onOpenSubmit={() => marketModel.setSubmitOpen(true)}
              rightSlot={
                <select
                  aria-label="资源类型"
                  value={resource}
                  className="h-10 rounded-full border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 focus-visible:ring-2 focus-visible:ring-primary"
                  onChange={(e) => {
                    const next = e.currentTarget.value
                    setResource(isResourceType(next) ? next : 'all')
                  }}
                >
                  <option value="all">全部类型</option>
                  {Object.entries(RESOURCE_TYPE_LABELS).map(([key, label]) => (
                    <option key={key} value={key}>
                      {key === 'inspiration' ? '灵感专区' : label}
                    </option>
                  ))}
                </select>
              }
            />

            <div className="dp-market-body-slot px-1 pb-1">
              {showGridSkeleton ? (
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
              ) : marketModel.currentCategoryTools.length === 0 ? (
                <DisplayPanel className="rounded-[1.8rem] border-dashed border-slate-200 bg-slate-50/80 shadow-none">
                  <DisplayPanelContent className="space-y-2 p-6 text-center">
                    <DisplayPanelTitle className="text-xl text-slate-950">
                      没有找到匹配的工具
                    </DisplayPanelTitle>
                    <DisplayPanelDescription className="text-sm text-slate-600">
                      {PAGE_COPY.market.noSearchResult}
                    </DisplayPanelDescription>
                  </DisplayPanelContent>
                </DisplayPanel>
              ) : showDiscoverHomepage ? (
                <MarketCuratedHome
                  featuredTools={featuredMarketTools}
                  savedToolIds={pocketToolIds}
                  onSaveTool={toolCardActions.saveTool}
                  onRemoveTool={(toolId) => removeToolFromPocketMutation.mutate({ toolId })}
                  onOpenTool={toolCardActions.openTool}
                  onReviewTool={marketModel.openReviewTool}
                  onDeleteTool={handleDeleteOwnedTool}
                />
              ) : (
                <section>
                  <MarketToolGrid
                    tools={marketModel.currentCategoryTools}
                    savedToolIds={pocketToolIds}
                    onSaveTool={toolCardActions.saveTool}
                    onRemoveTool={(toolId) => removeToolFromPocketMutation.mutate({ toolId })}
                    onOpenTool={toolCardActions.openTool}
                    onReviewTool={marketModel.openReviewTool}
                    onDeleteTool={handleDeleteOwnedTool}
                  />
                </section>
              )}
            </div>
          </div>
        </div>
      )}

      {!loading ? (
        <button
          type="button"
          className="dp-market-pocket-fab"
          aria-label={marketModel.marketScope === 'discover' ? '打开我的口袋' : '返回道具市场'}
          onClick={() =>
            marketModel.setScope(marketModel.marketScope === 'discover' ? 'pocket' : 'discover')
          }
        >
          <span className="dp-market-pocket-fab-image">
            {marketModel.marketScope === 'discover' ? (
              <FolderHeart className="dp-market-pocket-fab-glyph" />
            ) : (
              <Store className="dp-market-pocket-fab-glyph" />
            )}
          </span>
          <span className="dp-market-pocket-fab-label">
            {marketModel.marketScope === 'discover' ? '我的口袋' : '道具市场'}
          </span>
        </button>
      ) : null}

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

      {deletePending ? (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/50 px-4 backdrop-blur-[1px]"
          role="status"
          aria-live="polite"
          aria-busy="true"
        >
          <p className="rounded-full bg-white px-5 py-3 text-sm font-bold text-foreground shadow-lg">
            {PAGE_COPY.market.deleteOwnedPending}
          </p>
        </div>
      ) : null}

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
