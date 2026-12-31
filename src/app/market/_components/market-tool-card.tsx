'use client'

import { Bookmark, Star, EyeOff } from 'lucide-react'
import { cardAction, ResourceCard } from '@/components/shared/resource-card'
import type { MarketToolCardItem } from '@/shared/market/market-scope'
import { PAGE_COPY } from '@/shared/copy/ui-copy'
import { collectionCategory } from '@/shared/market/resource-types'
import { cn } from '@/lib/utils'

type MarketToolCardProps = {
  tool: MarketToolCardItem
  isSaved: boolean
  onSaveTool: (toolId: string) => void
  onRemoveTool: (toolId: string) => void
  onOpenTool: (toolId: string, url?: string | null) => void
  onReviewTool: (toolId: string) => void
  onDeleteTool?: (toolId: string) => void
}

export function MarketToolCard({
  tool,
  isSaved,
  onSaveTool,
  onRemoveTool,
  onOpenTool,
  onReviewTool,
  onDeleteTool,
}: MarketToolCardProps) {
  const ownerSaved = tool.isOwnedByViewer && isSaved
  const label = ownerSaved
    ? '请先取消公开，再从口袋删除'
    : isSaved
      ? PAGE_COPY.market.removeFromPocketAction
      : PAGE_COPY.market.collectAction
  const reviews = tool.reviewAggregate
  const rating = reviews?.averageStar
  const menu = [{ label: '评价工具', icon: Star, onSelect: () => onReviewTool(tool.id) }]
  if (tool.isOwnedByViewer && onDeleteTool)
    menu.push({
      label: PAGE_COPY.market.deleteOwnedAction,
      icon: EyeOff,
      onSelect: () => onDeleteTool(tool.id),
    })
  return (
    <ResourceCard
      resource={tool}
      move={
        tool.isOwnedByViewer && tool.placement !== 'inspiration_only' && tool.updatedAt != null
          ? {
              id: tool.id,
              name: tool.name,
              from: collectionCategory(tool),
              updatedAt: tool.updatedAt,
            }
          : undefined
      }
      menu={menu}
      onOpen={(event) => {
        // Preserve the browser's normal modified-click behavior. The existing
        // handler records usage and opens a new tab on normal activation.
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
        event.preventDefault()
        onOpenTool(tool.id, tool.url)
      }}
      action={
        <button
          type="button"
          title={label}
          aria-label={label + ' ' + tool.name}
          aria-pressed={isSaved}
          disabled={ownerSaved}
          onClick={() => (isSaved ? onRemoveTool(tool.id) : onSaveTool(tool.id))}
          className={cn(cardAction, isSaved && 'text-sky-600')}
        >
          <Bookmark className={cn('size-[17px]', isSaved && 'fill-current')} aria-hidden />
        </button>
      }
    >
      {reviews && reviews.reviewCount > 0 && rating != null && rating > 0 && (
        <button
          type="button"
          className="relative z-20 ml-auto flex h-5 items-center gap-1 rounded-md px-1 font-medium text-slate-700 hover:bg-amber-50 focus-visible:outline-2 focus-visible:outline-sky-600"
          onClick={() => onReviewTool(tool.id)}
          aria-label={
            tool.name + ' 评分 ' + rating.toFixed(1) + '，' + reviews.reviewCount + ' 条评价'
          }
        >
          <Star aria-hidden className="size-3.5 fill-amber-400 text-amber-400" />
          {rating.toFixed(1)}{' '}
          <span className="font-normal text-slate-500">({reviews.reviewCount})</span>
        </button>
      )}
    </ResourceCard>
  )
}
