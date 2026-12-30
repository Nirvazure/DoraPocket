'use client'

import { Search, X } from 'lucide-react'
import { PAGE_COPY } from '@/shared/copy/ui-copy'

type MarketToolbarProps = {
  title: string
  query: string
  onQueryChange: (value: string) => void
}

export function MarketToolbar({ title, query, onQueryChange }: MarketToolbarProps) {
  return (
    <header className="flex min-w-0 flex-wrap items-center justify-between gap-3 px-1 pb-1">
      <h1 className="text-lg font-bold tracking-tight text-slate-900">{title}</h1>
      <div className="relative ml-auto w-full min-w-0 sm:w-1/2 sm:max-w-sm">
        <Search
          aria-hidden
          className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-slate-400"
        />
        <input
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder={PAGE_COPY.market.searchPlaceholder}
          aria-label={PAGE_COPY.market.searchPlaceholder}
          className="h-11 w-full rounded-full border border-slate-200/80 bg-white/90 pl-11 pr-11 text-sm shadow-sm outline-none focus-visible:border-primary/40 focus-visible:ring-2 focus-visible:ring-primary/25"
        />
        {query && (
          <button
            type="button"
            aria-label="清空搜索"
            onClick={() => onQueryChange('')}
            className="absolute right-2 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-primary"
          >
            <X className="size-3.5" />
          </button>
        )}
      </div>
    </header>
  )
}
