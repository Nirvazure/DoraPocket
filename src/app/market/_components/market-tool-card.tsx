'use client'
import { Bookmark, Ellipsis, ExternalLink, Star, Archive, Copy } from 'lucide-react'
import { Menu } from '@base-ui/react/menu'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { MarketToolIcon } from '@/components/shared/market-tool-icon'
import { RESOURCE_TYPE_LABELS } from '@/shared/market/resource-types'
import type { MarketToolCardItem } from '@/shared/market/market-scope'
import { PAGE_COPY } from '@/shared/copy/ui-copy'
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
  const [copyStatus, setCopyStatus] = useState('')
  const label = isSaved ? PAGE_COPY.market.removeFromPocketAction : PAGE_COPY.market.collectAction
  const rating = tool.reviewAggregate?.averageStar
  const host = URL.parse(tool.url)?.hostname.replace(/^www\./, '')
  const type = tool.resourceType && RESOURCE_TYPE_LABELS[tool.resourceType]
  const tags = tool.tags.filter((t) => t !== type).slice(0, 3)
  async function copy() {
    try {
      await navigator.clipboard.writeText(tool.url)
      setCopyStatus('已复制链接')
    } catch {
      setCopyStatus('复制失败')
    }
  }
  return (
    <article className="dp-tool-card group relative flex min-w-0 flex-col gap-3">
      <header className="relative flex items-start gap-3">
        <MarketToolIcon tool={tool} size="card" />
        <div className="min-w-0 flex-1">
          <h3
            className="line-clamp-2 break-words text-[16px] font-bold leading-5 tracking-tight text-slate-900"
            title={tool.name}
          >
            {tool.name}
          </h3>
          <p title={tool.url} className="mt-1 truncate text-xs text-slate-500">
            {type && tool.resourceType !== 'other' ? type + ' · ' : ''}
            {host}
          </p>
        </div>
        <button
          type="button"
          title={label}
          aria-label={label + ' ' + tool.name}
          aria-pressed={isSaved}
          onClick={() => (isSaved ? onRemoveTool(tool.id) : onSaveTool(tool.id))}
          className={cn(
            'grid size-8 shrink-0 place-items-center rounded-full hover:bg-sky-50 hover:text-sky-700',
            isSaved ? 'text-sky-600' : 'text-slate-500',
          )}
        >
          <Bookmark className={cn('size-[18px]', isSaved && 'fill-current')} />
        </button>
      </header>
      <p
        className="relative line-clamp-2 min-h-10 break-words text-[13px] leading-5 text-slate-600"
        title={tool.description}
      >
        {tool.description}
      </p>
      <div className="relative mt-auto flex min-h-5 flex-wrap items-center gap-1.5">
        {tags.map((t) => (
          <span
            key={t}
            className="max-w-full truncate rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600"
          >
            {t}
          </span>
        ))}
      </div>
      <footer className="relative flex items-center gap-2 border-t border-slate-200/70 pt-2.5">
        <button
          type="button"
          className="flex h-8 items-center gap-1 rounded-lg px-1 text-xs text-slate-500 hover:text-sky-700"
          aria-label={'评价 ' + tool.name}
          onClick={() => onReviewTool(tool.id)}
        >
          <Star className={cn('size-3.5', rating != null && 'fill-amber-400 text-amber-400')} />
          {rating != null
            ? rating.toFixed(1) + ' (' + tool.reviewAggregate?.reviewCount + ')'
            : '评分'}
        </button>
        <span className="ml-auto truncate text-xs text-slate-600" role="status">
          {copyStatus}
        </span>
        <Menu.Root
          onOpenChange={(open) => {
            if (open) setCopyStatus('')
          }}
        >
          <Menu.Trigger
            className="grid size-8 place-items-center rounded-full text-slate-600 hover:bg-slate-100"
            aria-label={tool.name + ' 更多操作'}
          >
            <Ellipsis className="size-4" />
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner sideOffset={6} align="end" className="z-50">
              <Menu.Popup className="min-w-36 rounded-xl border border-slate-200 bg-white p-1 text-sm shadow-xl">
                <Menu.Item
                  className="flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-slate-700 outline-none data-[highlighted]:bg-slate-100"
                  onClick={copy}
                >
                  <Copy className="size-4" />
                  复制链接
                </Menu.Item>
                {tool.isOwnedByViewer && onDeleteTool && (
                  <Menu.Item
                    className="flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-red-600 outline-none data-[highlighted]:bg-red-50"
                    onClick={() => onDeleteTool(tool.id)}
                  >
                    <Archive className="size-4" />
                    {PAGE_COPY.market.deleteOwnedAction}
                  </Menu.Item>
                )}
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
        <Button
          className="dp-tool-cta h-8 rounded-full px-3 text-xs"
          onClick={() => onOpenTool(tool.id, tool.url)}
          aria-label={'打开 ' + tool.name}
        >
          打开
          <ExternalLink className="size-3.5" />
        </Button>
      </footer>
    </article>
  )
}
