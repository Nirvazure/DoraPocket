'use client'
import { CATEGORY_ICON_MAP } from './market-category-icons'
import {
  BROWSE,
  PURPOSES,
  ZONES,
  SECTIONS,
  sectionKeys,
  type MarketSectionKey,
} from '@/shared/market/market-scope'
import { cn } from '@/lib/utils'

export function MarketCategoryNav({
  selectedSection,
  counts,
  onSelect,
}: {
  selectedSection: MarketSectionKey
  counts: Partial<Record<MarketSectionKey, number>>
  onSelect: (key: MarketSectionKey) => void
}) {
  const groups = [
    { title: null, keys: sectionKeys(BROWSE) },
    { title: '工具分类', keys: sectionKeys(PURPOSES) },
    { title: '资源专区', keys: sectionKeys(ZONES) },
  ]
  const visible = (k: MarketSectionKey) =>
    k !== 'other' || Boolean(counts.other) || selectedSection === k
  return (
    <>
      <nav
        aria-label="道具库导航"
        className="dp-market-sidebar hidden lg:static lg:flex lg:h-full lg:max-h-none lg:min-h-0"
      >
        <div className="relative min-h-0 overflow-y-auto overscroll-contain scroll-pt-10 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {groups.map(({ title, keys }, i) => (
            <div
              key={title ?? 'all'}
              className={
                i === 0
                  ? 'sticky top-0 z-10 rounded-xl bg-slate-50'
                  : 'mt-1.5 border-t border-slate-200/70 pt-1.5'
              }
            >
              {title && (
                <h2 className="px-3 pb-1.5 pt-1 text-[11px] font-semibold tracking-widest text-slate-500">
                  {title}
                </h2>
              )}
              {keys.filter(visible).map((k) => {
                const Glyph = CATEGORY_ICON_MAP[k],
                  active = k === selectedSection
                return (
                  <button
                    key={k}
                    type="button"
                    title={SECTIONS[k]}
                    aria-label={SECTIONS[k]}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => onSelect(k)}
                    className={cn(
                      'flex h-[clamp(1.75rem,calc((100dvh-18rem)/16),2.5rem)] w-full items-center gap-3 rounded-xl px-3 text-left text-[14px] transition-colors focus-visible:outline-offset-[-3px]',
                      active
                        ? 'bg-sky-100 font-semibold text-sky-800'
                        : 'font-medium text-slate-700 hover:bg-white/90 hover:text-sky-800',
                    )}
                  >
                    <Glyph strokeWidth={1.75} className="size-[17px] shrink-0" />
                    <span className="flex-1">{SECTIONS[k]}</span>
                    {counts[k] != null && (
                      <span
                        className={cn(
                          'text-xs tabular-nums',
                          active ? 'text-sky-700' : 'text-slate-500',
                        )}
                      >
                        {counts[k]}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          ))}
        </div>
      </nav>
      <nav
        className="flex min-w-0 items-center gap-2 overflow-x-auto pb-1 lg:hidden"
        aria-label="工具分类"
      >
        {groups
          .flatMap((g) => g.keys)
          .filter(visible)
          .map((k) => (
            <button
              type="button"
              key={k}
              className={cn(
                'dp-market-chip shrink-0',
                selectedSection === k && 'dp-market-chip-active',
              )}
              aria-current={selectedSection === k ? 'page' : undefined}
              onClick={() => onSelect(k)}
            >
              {SECTIONS[k]} {counts[k]}
            </button>
          ))}
      </nav>
    </>
  )
}
