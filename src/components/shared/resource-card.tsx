'use client'

import { Menu } from '@base-ui/react/menu'
import { ArrowUpRight, Copy, Ellipsis, type LucideIcon } from 'lucide-react'
import { useEffect, useState, type MouseEventHandler, type ReactNode } from 'react'
import { githubRepository } from '@/shared/market/resource-types'
import { cn } from '@/lib/utils'
import { useCardMove, type MoveCard } from './card-move'
import { ResourceIcon } from './market-tool-icon'

type Resource = {
  name: string
  description: string
  tags: string[]
  url: string
  icon?: string | null
  iconUrl?: string | null
  originalLogo?: string | null
  resourceType?: string
}
type Action = {
  label: string
  icon: LucideIcon
  onSelect: () => void
  disabled?: boolean
}

export const cardAction =
  'grid size-8 shrink-0 place-items-center rounded-full text-slate-500 hover:bg-sky-100/80 hover:text-sky-800 focus-visible:outline-2 focus-visible:outline-sky-600 disabled:cursor-default'

export function ResourceCard({
  resource,
  move,
  available = true,
  onOpen,
  action,
  menu,
  children,
}: {
  move?: MoveCard
  resource: Resource
  available?: boolean
  onOpen: MouseEventHandler<HTMLAnchorElement>
  action?: ReactNode
  menu: Action[]
  children?: ReactNode
}) {
  const { enabled, setNodeRef, setActivatorNodeRef, isDragging, attributes, listeners } =
    useCardMove(move)
  const [notice, setNotice] = useState('')
  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(''), 2000)
    return () => window.clearTimeout(timer)
  }, [notice])

  const { name, url, description, icon, iconUrl, originalLogo, resourceType } = resource
  const target = available ? URL.parse(url) : null
  const href =
    target && ['http:', 'https:'].includes(target.protocol) && !target.username && !target.password
      ? target.href
      : null
  const repository = href ? githubRepository(url) : null
  const tags = [...new Set(resource.tags.map((tag) => tag.trim()).filter(Boolean))].slice(0, 3)
  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setNotice('已复制链接')
    } catch {
      setNotice('复制失败')
    }
  }
  const options = href ? [...menu, { label: '复制链接', icon: Copy, onSelect: copy }] : menu
  return (
    <article
      ref={setNodeRef}
      data-moving={isDragging || undefined}
      className="data-[moving=true]:opacity-40 group relative isolate flex min-h-[8.5rem] min-w-0 items-center gap-3 [container-type:inline-size] rounded-[1.25rem] border border-white/90 bg-gradient-to-br from-white via-white/95 to-sky-50/80 px-3 py-2 text-slate-900 shadow-[0_4px_14px_-10px_rgba(15,71,103,0.27)] ring-1 ring-inset ring-sky-900/5 transition-[box-shadow,border-color] hover:border-sky-200 hover:shadow-[0_8px_22px_-12px_rgba(2,132,199,0.32)] motion-reduce:transition-none"
    >
      {href && (
        <a
          {...listeners}
          ref={setActivatorNodeRef}
          aria-describedby={enabled ? attributes['aria-describedby'] : undefined}
          aria-keyshortcuts={enabled ? 'Space' : undefined}
          data-move-link={enabled || undefined}
          draggable={enabled ? false : undefined}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          onClick={onOpen}
          title={name + ' · ' + target?.hostname + (enabled ? ' · 拖动整理' : '')}
          aria-label={'打开 ' + name}
          className="absolute inset-0 z-10 rounded-[inherit] data-[move-link=true]:cursor-grab data-[move-link=true]:active:cursor-grabbing focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sky-600"
        />
      )}
      <span className="relative grid size-[clamp(3.5rem,22cqw,5.5rem)] shrink-0 place-items-center rounded-[24%] bg-white text-sky-700 ring-1 ring-slate-900/5">
        <ResourceIcon
          icon={icon}
          iconUrl={iconUrl}
          originalLogo={originalLogo}
          resourceType={resourceType}
          className="size-full rounded-[inherit]"
        />
        {href && (
          <span className="pointer-events-none absolute -bottom-1 -right-1 grid size-[18px] place-items-center rounded-full bg-sky-600 text-white opacity-0 ring-2 ring-white transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 motion-reduce:transition-none">
            <ArrowUpRight className="size-3.5" aria-hidden />
          </span>
        )}
      </span>
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-1.5">
        <header className="relative min-w-0">
          <div className="flex min-w-0 items-center gap-1.5 pr-14">
            <h3
              className={cn(
                'min-w-0 break-words text-base font-bold leading-5 tracking-tight',
                tags.length ? 'truncate' : 'line-clamp-2',
              )}
            >
              {name}
            </h3>
            {repository && (
              <a
                className="relative z-20 grid size-5 shrink-0 place-items-center rounded-full opacity-75 hover:opacity-100 focus-visible:outline-2 focus-visible:outline-sky-600"
                href={repository}
                title={repository}
                aria-label={name + ' 的 GitHub 仓库'}
                target="_blank"
                rel="noopener noreferrer"
              >
                <span
                  aria-hidden
                  className="size-4 bg-[url('/site-icons/github.com.png')] bg-contain bg-center bg-no-repeat"
                />
              </a>
            )}
          </div>
          {tags.length > 0 && (
            <div className="mt-1 flex gap-1 text-[11px] font-medium leading-[18px] text-sky-900/80">
              {tags.map((tag) => (
                <span key={tag} className="min-w-0 truncate rounded-md bg-sky-100/70 px-1.5">
                  {tag}
                </span>
              ))}
            </div>
          )}
          <div className="absolute -right-1.5 -top-1 z-20 flex items-center">
            {action}
            <Menu.Root>
              <Menu.Trigger className={cardAction} aria-label={name + ' 更多操作'}>
                <Ellipsis aria-hidden className="size-4" />
              </Menu.Trigger>
              <Menu.Portal>
                <Menu.Positioner sideOffset={6} align="end" className="z-50">
                  <Menu.Popup className="min-w-36 rounded-xl border border-slate-200 bg-white p-1 text-sm shadow-xl">
                    {options.map(({ label, icon: Icon, onSelect, disabled }) => (
                      <Menu.Item
                        key={label}
                        disabled={disabled}
                        className="flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-slate-700 outline-none data-[disabled]:opacity-50 data-[highlighted]:bg-sky-50"
                        onClick={onSelect}
                      >
                        <Icon className="size-4" aria-hidden />
                        {label}
                      </Menu.Item>
                    ))}
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>
          </div>
        </header>
        {description && (
          <p className="line-clamp-2 break-words text-[13px] leading-[17px] text-slate-600">
            {description}
          </p>
        )}
        <div className="flex min-w-0 items-center gap-1.5 text-xs tabular-nums text-slate-500 empty:hidden">
          {children}
        </div>
      </div>
      {notice && (
        <span
          className="pointer-events-none absolute right-3 top-12 z-30 rounded-lg bg-slate-900 px-2 py-1 text-xs text-white"
          role="status"
        >
          {notice}
        </span>
      )}
    </article>
  )
}
