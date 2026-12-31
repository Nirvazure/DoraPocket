'use client'

import { Skeleton } from '@/components/ui/skeleton'
import { sectionKeys } from '@/shared/market/market-scope'
import styles from './market-grid.module.css'

export function MarketToolGridSkeleton() {
  return (
    <div className={styles.cards} aria-busy="true" aria-label="工具列表加载中">
      {Array.from({ length: 12 }, (_, i) => (
        <div
          key={i}
          className="dp-market-skeleton-card flex h-36 flex-col gap-2 rounded-[20px] px-3.5 py-2.5"
        >
          <div className="flex items-start gap-3">
            <Skeleton className="size-14 shrink-0 rounded-2xl" />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-4 w-3/5 rounded-full" />
              <Skeleton className="h-4 w-4/5 rounded-full" />
            </div>
          </div>
          <Skeleton className="h-3 w-full rounded-full" />
          <Skeleton className="h-3 w-3/4 rounded-full" />
        </div>
      ))}
    </div>
  )
}

export function MarketPageSkeleton() {
  return (
    <div className="dp-market-workbench" aria-busy="true" aria-label="抽屉内容加载中">
      <aside className="dp-market-sidebar hidden gap-3 lg:flex">
        {sectionKeys.map((i) => (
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
