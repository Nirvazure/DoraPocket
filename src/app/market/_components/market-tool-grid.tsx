'use client'
import { Fragment, useLayoutEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { MarketToolCard } from './market-tool-card'
import { gridCapacity, marketPage } from './market-pagination'
import styles from './market-grid.module.css'
import type { MarketToolCardItem } from '@/shared/market/market-scope'
type MarketToolGridProps = {
  tools: MarketToolCardItem[]
  savedToolIds: Set<string>
  onSaveTool: (toolId: string) => void
  onRemoveTool: (toolId: string) => void
  onOpenTool: (toolId: string, url?: string | null) => void
  onReviewTool: (toolId: string) => void
  onDeleteTool?: (toolId: string) => void
}

export function MarketToolGrid({
  tools,
  savedToolIds,
  onSaveTool,
  onRemoveTool,
  onOpenTool,
  onReviewTool,
  onDeleteTool,
}: MarketToolGridProps) {
  const grid = useRef<HTMLDivElement>(null)
  const [capacity, setCapacity] = useState<{ size: number; rowHeight: number } | null>({
    size: 6,
    rowHeight: 196,
  })
  const [anchor, setAnchor] = useState(0)
  useLayoutEffect(() => {
    const node = grid.current!
    const measure = () => {
      const css = getComputedStyle(node)
      if (css.getPropertyValue('--page-grid').trim() !== 'on') {
        setCapacity(null)
        return
      }
      const columns = css.gridTemplateColumns.split(' ').length
      const next = gridCapacity(
        node.clientHeight,
        columns,
        parseFloat(css.rowGap),
        parseFloat(css.fontSize) * 11.25,
      )
      setCapacity((last) =>
        last?.size === next.size && last.rowHeight === next.rowHeight ? last : next,
      )
    }
    measure()
    const resize = new ResizeObserver(measure)
    resize.observe(node)
    window.addEventListener('resize', measure)
    return () => {
      resize.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [])
  const size = capacity?.size ?? Math.max(1, tools.length)
  const { pages, current, start, end, numbers } = marketPage(
    tools.length,
    size,
    capacity ? anchor : 0,
  )
  const go = (page: number) => {
    setAnchor((page - 1) * size)
    grid.current?.scrollTo({ top: 0 })
  }
  return (
    <div className={styles.results}>
      <div
        ref={grid}
        className={styles.cards}
        data-compact={capacity && capacity.rowHeight < 196 ? 'yes' : undefined}
        style={capacity ? { gridAutoRows: capacity.rowHeight } : undefined}
      >
        {tools.slice(start, end).map((tool) => (
          <MarketToolCard
            key={tool.id}
            tool={tool}
            isSaved={savedToolIds.has(tool.id)}
            onSaveTool={onSaveTool}
            onRemoveTool={onRemoveTool}
            onOpenTool={onOpenTool}
            onReviewTool={onReviewTool}
            onDeleteTool={onDeleteTool}
          />
        ))}
      </div>
      {capacity && (
        <footer className={styles.footer}>
          <span role="status" aria-live="polite" className="text-xs tabular-nums text-slate-500">
            第 {start + 1}–{end} 项，共 {tools.length} 项
          </span>
          {pages > 1 && (
            <nav className="flex items-center gap-1" aria-label="道具库分页">
              <Button
                type="button"
                size="icon"
                variant="ghost"
                aria-label="上一页"
                disabled={current === 1}
                onClick={() => go(current - 1)}
              >
                <ChevronLeft />
              </Button>
              {numbers.map((n, i) => (
                <Fragment key={n}>
                  {i > 0 && numbers[i - 1] < n - 1 && (
                    <span aria-hidden className="w-5 text-center text-slate-400">
                      …
                    </span>
                  )}
                  <Button
                    type="button"
                    size="icon"
                    variant={current === n ? 'default' : 'ghost'}
                    aria-label={'第 ' + n + ' 页'}
                    aria-current={current === n ? 'page' : undefined}
                    className="rounded-full text-sm tabular-nums"
                    onClick={() => go(n)}
                  >
                    {n}
                  </Button>
                </Fragment>
              ))}
              <Button
                type="button"
                size="icon"
                variant="ghost"
                aria-label="下一页"
                disabled={current === pages}
                onClick={() => go(current + 1)}
              >
                <ChevronRight />
              </Button>
            </nav>
          )}
        </footer>
      )}
    </div>
  )
}
