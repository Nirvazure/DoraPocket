'use client'

import { Skeleton } from '@/components/ui/skeleton'

const GRID_CARD_COUNT = 9

function MarketSkeletonCard({ className }: { className?: string }) {
  return (
    <div
      className={
        className ??
        'dp-market-skeleton-card flex min-h-44 flex-col justify-between rounded-[1.75rem] p-4'
      }
    >
      <div className="flex items-start gap-3">
        <Skeleton className="size-14 shrink-0 rounded-[1.2rem]" />
        <div className="min-w-0 flex-1 space-y-2">
          <Skeleton className="h-5 w-3/4 rounded-full" />
          <Skeleton className="h-3 w-full rounded-full" />
          <Skeleton className="h-3 w-4/5 rounded-full" />
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <Skeleton className="h-5 w-16 rounded-full" />
        <Skeleton className="h-5 w-12 rounded-full" />
        <Skeleton className="h-5 w-14 rounded-full" />
      </div>
      <div className="mt-5 flex items-center justify-between gap-3">
        <Skeleton className="h-10 w-24 rounded-full" />
        <Skeleton className="h-10 w-24 rounded-full" />
      </div>
    </div>
  )
}

export function MarketToolGridSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="工具列表加载中">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: GRID_CARD_COUNT }).map((_, i) => (
          <MarketSkeletonCard
            key={i}
            className="dp-market-skeleton-card flex min-h-40 flex-col justify-between rounded-[1.65rem] p-4"
          />
        ))}
      </div>
    </div>
  )
}

export function MarketPageSkeleton() {
  return (
    <div className="dp-market-workbench" aria-busy="true" aria-label="市场内容加载中">
      <aside className="dp-market-sidebar hidden gap-3 lg:flex">
        {Array.from({ length: 13 }, (_, i) => (
          <Skeleton key={i} className="h-8 rounded-xl" />
        ))}
      </aside>
      <div className="dp-market-content-shell">
        <Skeleton className="h-12 w-full rounded-2xl" />
        <MarketToolGridSkeleton />
      </div>
    </div>
  )
}
