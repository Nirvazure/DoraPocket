'use client'
import { CATEGORY_ICON_MAP } from './market-category-icons'
import { SECTIONS, sectionKeys, type MarketSectionKey } from '@/shared/market/market-scope'
import { MoveTarget } from '@/components/shared/card-move'
import { cn } from '@/lib/utils'

export function MarketCategoryNav({
  selectedSection,
  counts,
  onSelect,
}: {
  selectedSection: MarketSectionKey
  counts: Record<MarketSectionKey, number>
  onSelect: (key: MarketSectionKey) => void
}) {
  return (
    <nav
      aria-label="抽屉分类"
      className="dp-market-sidebar flex max-lg:static max-lg:flex-row max-lg:gap-1 max-lg:overflow-x-auto max-lg:rounded-2xl max-lg:p-1.5 lg:static lg:max-h-full lg:min-h-0 lg:gap-1 lg:overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {sectionKeys.map((key) => {
        const Glyph = CATEGORY_ICON_MAP[key]
        const active = key === selectedSection
        return (
          <MoveTarget
            destination={key === 'all' ? undefined : key}
            label={SECTIONS[key]}
            key={key}
            type="button"
            aria-current={active ? 'page' : undefined}
            onClick={() => onSelect(key)}
            className={cn(
              'flex h-9 shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-xl px-3 text-left text-sm transition-colors focus-visible:outline-offset-[-3px] lg:h-[clamp(2.125rem,calc((100dvh-14rem)/11),2.75rem)] lg:gap-3',
              active
                ? 'bg-sky-100 font-semibold text-sky-800'
                : 'font-medium text-slate-700 hover:bg-white/90 hover:text-sky-800',
            )}
          >
            <Glyph
              aria-hidden
              strokeWidth={1.75}
              className="hidden size-[17px] shrink-0 lg:block"
            />
            <span className="flex-1">{SECTIONS[key]}</span>
            <span
              className={cn('text-xs tabular-nums', active ? 'text-sky-700' : 'text-slate-500')}
            >
              {counts[key]}
            </span>
          </MoveTarget>
        )
      })}
    </nav>
  )
}
