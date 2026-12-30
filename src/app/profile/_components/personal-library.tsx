'use client'

import { useRef, useState } from 'react'
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Folder,
  FolderPlus,
  FolderCog,
  LockKeyhole,
  Pin,
  Plus,
  Search,
  Star,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ResourceIcon } from '@/components/shared/market-tool-icon'
import { useLibrary } from '@/lib/query/library'
import { TOOL_CATEGORY_LABELS, normalizeToolCategory } from '@/shared/market/tool-labels'
import { RESOURCE_TYPE_LABELS, normalizeResourceType } from '@/shared/market/resource-types'
import type { LibraryCommand, LibraryItem } from '@/shared/user/library'
import { LibraryEditor, type LibraryDialog } from './library-editor'
import {
  defaultFilters,
  filterLibrary,
  folderCounts,
  sortOptions,
  statuses,
  type LibraryFilters,
} from './library-view'

const pageSize = 12
const selectClass =
  'min-w-0 max-w-full truncate rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-primary/35'
const labels = Object.keys(statuses) as (keyof typeof statuses)[]

function LibraryCard({
  item,
  folder,
  edit,
  open,
  toggleUsage,
  busy,
}: {
  item: LibraryItem
  folder?: string
  edit: () => void
  open: () => void
  toggleUsage: () => void
  busy: boolean
}) {
  const url = URL.parse(item.url)
  const available =
    item.available &&
    url &&
    ['http:', 'https:'].includes(url.protocol) &&
    !url.username &&
    !url.password
  return (
    <article className="flex min-w-0 flex-col gap-3 rounded-3xl border border-slate-200/80 bg-white p-4 shadow-sm transition hover:border-slate-300">
      <div className="flex items-center gap-3">
        <ResourceIcon
          icon={item.icon}
          iconUrl={item.customIcon ? null : item.iconUrl}
          originalLogo={item.customIcon ? null : item.originalLogo}
          resourceType={item.resourceType}
          className="size-7 shrink-0 text-slate-800"
        />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-base font-bold text-slate-900" title={item.name}>
            {item.name}
          </h3>
          <div className="truncate text-xs text-slate-500">
            {available ? url.hostname : '资源暂不可用'}
          </div>
        </div>
        {item.pinned && <Pin className="size-4" aria-label="置顶" />}
        {!item.toolId && <LockKeyhole className="size-4 text-slate-500" aria-label="私人收藏" />}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
        {item.archived ? (
          <span className="rounded-full bg-slate-100 px-2 py-1">已归档</span>
        ) : (
          <button
            type="button"
            onClick={toggleUsage}
            disabled={busy || !item.available}
            aria-label={
              item.name +
              '，' +
              statuses[item.usageStatus] +
              '，切换为' +
              (item.usageStatus === 'want' ? '在用' : '想用')
            }
            title={item.usageStatus === 'want' ? '切换为在用' : '切换为想用'}
            className="cursor-pointer rounded-full border border-slate-200 bg-white px-2 py-1 font-medium transition-colors hover:border-primary/30 hover:text-primary focus-visible:ring-2 focus-visible:ring-primary/40 disabled:cursor-default disabled:opacity-60"
          >
            {statuses[item.usageStatus]}
          </button>
        )}
        <span>{RESOURCE_TYPE_LABELS[normalizeResourceType(item.resourceType)]}</span>
        <span>{TOOL_CATEGORY_LABELS[normalizeToolCategory(item.category)]}</span>
        {item.purchased && <span>已购</span>}
        {item.personalRating && (
          <span className="ml-auto inline-flex items-center gap-1">
            <Star aria-label="个人评分" className="size-3.5" />
            {item.personalRating}
          </span>
        )}
      </div>
      <p className="line-clamp-2 min-h-10 break-all text-sm leading-5 text-slate-600">
        {item.personalNote || item.description || '暂未添加描述'}
      </p>
      <div className="mt-auto flex items-center gap-1 border-t border-slate-100 pt-2">
        <span className="mr-auto truncate text-xs text-slate-500" title={folder}>
          {folder ?? '未分组'} · 打开 {item.useCount} 次
        </span>
        <Button variant="ghost" size="sm" onClick={edit} aria-label={'编辑 ' + item.name}>
          编辑
        </Button>
        {available && (
          <a
            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1.5 text-xs font-medium hover:bg-slate-200"
            aria-label={'打开 ' + item.name}
            href={url.href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={open}
          >
            打开
            <ArrowUpRight className="size-3.5" />
          </a>
        )}
      </div>
    </article>
  )
}

export function PersonalLibrary({ userId }: { userId: string }) {
  const { library, change } = useLibrary(userId)
  const [dialog, setDialog] = useState<LibraryDialog | null>(null)
  const [filters, setFilters] = useState(defaultFilters)
  const [page, setPage] = useState(1)
  const scroll = useRef<HTMLDivElement>(null)
  function filter(patch: Partial<LibraryFilters>) {
    setFilters((f) => ({ ...f, ...patch }))
    setPage(1)
  }
  function edit(target: LibraryDialog | null) {
    change.reset()
    setDialog(target)
  }
  function save(cmd: LibraryCommand) {
    change.mutate(cmd, {
      onSuccess: () => {
        if (cmd.action === 'deleteFolder' && cmd.id === filters.folder) filter({ folder: '' })
        if (cmd.action === 'create') filter(defaultFilters)
        edit(null)
      },
    })
  }
  if (library.isPending)
    return (
      <p role="status" className="p-8 text-center text-sm">
        正在读取我的口袋…
      </p>
    )
  if (!library.data || (library.isError && !dialog))
    return (
      <div role="alert" className="p-8 text-center text-sm">
        无法读取口袋，请检查登录状态。
        <Button variant="link" onClick={() => void library.refetch()}>
          重试
        </Button>
      </div>
    )
  const { items, folders } = library.data
  const folder = folders.find((f) => f.id === filters.folder)
  const counts = folderCounts(items)
  const navigation = [{ id: '', name: '全部收藏' }, { id: 'none', name: '未分组' }, ...folders]
  const results = filterLibrary(items, filters)
  const pages = Math.max(1, Math.ceil(results.length / pageSize))
  const current = Math.min(page, pages)
  function navigate(next: number) {
    setPage(next)
    scroll.current?.scrollIntoView({ block: 'start' })
  }
  return (
    <div
      ref={scroll}
      className="mb-16 grid min-w-0 scroll-mt-6 items-start gap-4 text-slate-900 lg:grid-cols-[224px_minmax(0,1fr)]"
    >
      <aside className="dp-market-sidebar hidden lg:flex">
        <div className="relative flex items-center justify-between px-2 pb-2">
          <h2 className="font-semibold">文件夹</h2>
          <Button
            size="icon"
            variant="ghost"
            aria-label="新建文件夹"
            title="新建文件夹"
            onClick={() => edit({ kind: 'folder' })}
          >
            <FolderPlus />
          </Button>
        </div>
        <nav
          aria-label="收藏文件夹"
          className="relative space-y-1 overflow-y-auto [scrollbar-width:thin]"
        >
          {navigation.map((entry, index) => (
            <div key={entry.id} className="flex items-center gap-0.5">
              <button
                type="button"
                aria-pressed={filters.folder === entry.id}
                className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-2xl px-2.5 py-3 text-left text-sm text-slate-600 transition-colors hover:bg-white aria-pressed:bg-sky-100 aria-pressed:font-semibold aria-pressed:text-sky-800"
                title={entry.name}
                onClick={() => filter({ folder: entry.id })}
              >
                <Folder className="size-4 shrink-0" />
                <span className="flex-1 truncate">{entry.name}</span>
                <span className="text-xs tabular-nums">{counts.get(entry.id) ?? 0}</span>
              </button>
              {index >= 2 && (
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={'管理文件夹 ' + entry.name}
                  title={'管理文件夹 ' + entry.name}
                  className="text-slate-400 hover:text-slate-800"
                  onClick={() => edit({ kind: 'folder', folder: entry })}
                >
                  <FolderCog className="size-3.5" />
                </Button>
              )}
            </div>
          ))}
        </nav>
      </aside>
      <div className="dp-market-content-shell min-w-0">
        <div className="relative row-span-2 min-w-0 px-1 pb-2">
          <header className="mb-4 flex flex-wrap items-center gap-3">
            <h1 className="mr-auto text-xl font-bold">
              我的口袋{' '}
              <span className="ml-1 text-sm font-medium tabular-nums text-slate-500">
                {items.length}
              </span>
            </h1>
            <div className="relative min-w-44 flex-1 sm:max-w-sm">
              <Search className="absolute left-4 top-3 size-4 text-slate-400" />
              <Input
                type="search"
                className="bg-white pl-10"
                aria-label="搜索我的口袋"
                placeholder="搜索名称、网址、标签或备注"
                value={filters.query}
                onChange={(e) => filter({ query: e.target.value })}
              />
            </div>
            <Button
              className="h-10 rounded-full px-4"
              onClick={() => edit({ kind: 'item', folder: folder?.id })}
            >
              <Plus />
              添加工具
            </Button>
          </header>
          <div className="mb-3 flex flex-wrap gap-1">
            {labels.map((status) => (
              <Button
                key={status}
                variant={filters.status === status ? 'secondary' : 'ghost'}
                className="rounded-full aria-pressed:bg-sky-100 aria-pressed:text-sky-800 aria-pressed:font-semibold"
                aria-pressed={filters.status === status}
                onClick={() => filter({ status })}
              >
                {statuses[status]}
              </Button>
            ))}
          </div>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <div className="flex min-w-0 max-w-full items-center gap-2 lg:hidden">
              <select
                value={filters.folder}
                aria-label="筛选文件夹"
                onChange={(e) => filter({ folder: e.target.value })}
                className={selectClass + ' max-w-48'}
              >
                {navigation.map((f) => (
                  <option value={f.id} key={f.id}>
                    {f.name} ({counts.get(f.id) ?? 0})
                  </option>
                ))}
              </select>
              <Button
                size="icon"
                aria-label="新建文件夹"
                title="新建文件夹"
                variant="outline"
                onClick={() => edit({ kind: 'folder' })}
              >
                <FolderPlus />
              </Button>
              {folder && (
                <Button
                  size="icon"
                  variant="outline"
                  aria-label="管理文件夹"
                  title="管理文件夹"
                  onClick={() => edit({ kind: 'folder', folder })}
                >
                  <FolderCog />
                </Button>
              )}
            </div>
            <select
              aria-label="筛选资源类型"
              value={filters.type}
              onChange={(e) => filter({ type: e.target.value })}
              className={selectClass}
            >
              <option value="">全部类型</option>
              {Object.entries(RESOURCE_TYPE_LABELS).map(([key, label]) => (
                <option value={key} key={key}>
                  {label}
                </option>
              ))}
            </select>
            <select
              aria-label="筛选用途"
              value={filters.category}
              onChange={(e) => filter({ category: e.target.value })}
              className={selectClass}
            >
              <option value="">全部用途</option>
              {Object.entries(TOOL_CATEGORY_LABELS).map(([key, label]) => (
                <option value={key} key={key}>
                  {label}
                </option>
              ))}
            </select>
            <select
              aria-label="收藏排序"
              value={filters.sort}
              onChange={(event) => filter({ sort: event.target.value as LibraryFilters['sort'] })}
              className={selectClass}
            >
              {Object.entries(sortOptions).map(([key, label]) => (
                <option value={key} key={key}>
                  {label}
                </option>
              ))}
            </select>
            <span role="status" className="ml-auto text-sm text-slate-500">
              {results.length} 项
            </span>
          </div>
          {!dialog && change.isError && (
            <p role="alert" className="mb-2 text-sm text-destructive">
              {change.error.message}
            </p>
          )}
          {!results.length ? (
            <div className="rounded-3xl border border-dashed border-slate-300 py-12 text-center text-sm text-slate-600">
              {items.length ? (
                <>
                  <p>没有符合条件的收藏</p>
                  <Button variant="link" onClick={() => filter(defaultFilters)}>
                    清除筛选
                  </Button>
                </>
              ) : (
                <p>还没有收藏。添加私人链接，或从道具库收藏工具。</p>
              )}
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {results.slice((current - 1) * pageSize, current * pageSize).map((item) => (
                <LibraryCard
                  key={item.id}
                  item={item}
                  folder={folders.find((f) => f.id === item.folderId)?.name}
                  edit={() => edit({ kind: 'item', item })}
                  open={() => change.mutate({ action: 'open', id: item.id })}
                  busy={change.isPending}
                  toggleUsage={() =>
                    change.mutate({
                      action: 'update',
                      id: item.id,
                      updatedAt: item.updatedAt,
                      patch: { usageStatus: item.usageStatus === 'want' ? 'using' : 'want' },
                    })
                  }
                />
              ))}
            </div>
          )}
          {pages > 1 && (
            <nav
              aria-label="收藏分页"
              className="mt-5 flex items-center justify-center gap-3 text-sm"
            >
              <Button
                variant="outline"
                size="icon"
                aria-label="上一页"
                disabled={current <= 1}
                onClick={() => navigate(current - 1)}
              >
                <ChevronLeft />
              </Button>
              {current} / {pages}
              <Button
                variant="outline"
                size="icon"
                aria-label="下一页"
                disabled={current >= pages}
                onClick={() => navigate(current + 1)}
              >
                <ChevronRight />
              </Button>
            </nav>
          )}
        </div>
      </div>
      {dialog && (
        <LibraryEditor
          dialog={dialog}
          folders={folders}
          pending={change.isPending}
          error={change.error?.message}
          close={() => edit(null)}
          save={save}
        />
      )}
    </div>
  )
}
