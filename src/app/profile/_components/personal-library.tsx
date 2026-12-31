'use client'

import { requiresPrivateSave } from '@/shared/site-metadata'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import {
  Pencil,
  ChevronLeft,
  ChevronRight,
  Folder,
  FolderPlus,
  FolderCog,
  Globe,
  LockKeyhole,
  Plus,
  Search,
  Star,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { CardMoves, MoveTarget } from '@/components/shared/card-move'
import { ResourceCard, cardAction } from '@/components/shared/resource-card'
import { COLLECTION_CATEGORIES } from '@/shared/market/resource-types'
import { useLibrary } from '@/lib/query/library'
import { type LibraryCommand, type LibraryItem } from '@/shared/user/library'
import { LibraryEditor, type LibraryDialog } from './library-editor'
import {
  defaultFilters,
  libraryPageSize as pageSize,
  sortOptions,
  statuses,
  type LibraryFilters,
} from '@/shared/user/library-view'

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
  edit: (dialog: LibraryDialog) => void
  open: () => void
  toggleUsage: () => void
  busy: boolean
}) {
  const shared =
    item.owned && item.published && item.publicInfo
      ? { ...item, publicInfo: item.publicInfo }
      : null
  const canPublish =
    item.owned &&
    !item.published &&
    (!item.toolId || !!item.publicInfo) &&
    !requiresPrivateSave(item.publicInfo?.url ?? item.url)
  const shareLabel = item.published ? '设为仅自己可见' : '公开'
  const toggleLabel = item.usageStatus === 'want' ? '切换为在用' : '切换为想用'
  return (
    <ResourceCard
      move={{
        id: item.id,
        name: item.name,
        from: item.folderId ?? 'none',
        updatedAt: item.updatedAt,
      }}
      resource={{
        ...item,
        description: item.personalNote || item.description,
        iconUrl: item.customIcon ? null : item.iconUrl,
        originalLogo: item.customIcon ? null : item.originalLogo,
      }}
      available={item.available}
      onOpen={open}
      menu={[
        {
          label: '编辑收藏',
          icon: Pencil,
          disabled: busy,
          onSelect: () => edit({ kind: 'item', item }),
        },
      ]}
      action={
        (shared || canPublish) && (
          <button
            type="button"
            className={cardAction}
            title={shareLabel}
            aria-haspopup="dialog"
            aria-label={shareLabel + ' ' + item.name}
            disabled={busy || (!item.available && !item.published)}
            onClick={() =>
              edit(shared ? { kind: 'unpublish', item: shared } : { kind: 'publish', item })
            }
          >
            {item.published ? (
              <LockKeyhole aria-hidden className="size-4" />
            ) : (
              <Globe aria-hidden className="size-4" />
            )}
          </button>
        )
      }
    >
      {item.available ? (
        <button
          type="button"
          onClick={toggleUsage}
          disabled={busy}
          aria-label={item.name + '，' + statuses[item.usageStatus] + '，' + toggleLabel}
          title={toggleLabel}
          className="relative z-20 h-6 shrink-0 rounded-full bg-sky-50 px-2 text-[11px] font-medium text-sky-800 hover:bg-sky-100 focus-visible:outline-2 focus-visible:outline-sky-600 disabled:opacity-60"
        >
          {statuses[item.usageStatus]}
        </button>
      ) : (
        <span className="shrink-0">暂不可用</span>
      )}
      <span className="min-w-0 flex-1 truncate">
        {folder ?? '未分组'}
        {item.useCount > 0 && ' · 打开 ' + item.useCount + ' 次'}
      </span>
      {item.personalRating && (
        <span className="inline-flex shrink-0 items-center gap-1 font-medium text-slate-700">
          <Star aria-label="个人评分" className="size-3.5 fill-amber-400 text-amber-400" />
          {item.personalRating}
        </span>
      )}
      {shared && (
        <button
          type="button"
          className="relative z-20 h-6 shrink-0 rounded-md px-1 text-sky-700 hover:bg-sky-50 focus-visible:outline-2 focus-visible:outline-sky-600"
          disabled={busy}
          aria-haspopup="dialog"
          onClick={() => edit({ kind: 'editPublic', item: shared })}
          aria-label={'编辑公开资料 ' + item.name}
        >
          公开资料
        </button>
      )}
    </ResourceCard>
  )
}

const folderSidebar = '(min-width: 1024px)'
function watchSidebar(update: () => void) {
  const media = window.matchMedia(folderSidebar)
  media.addEventListener('change', update)
  return () => media.removeEventListener('change', update)
}

export function PersonalLibrary({ userId }: { userId: string }) {
  const sidebarVisible = useSyncExternalStore(
    watchSidebar,
    () => window.matchMedia(folderSidebar).matches,
    () => false,
  )
  const [dialog, setDialog] = useState<LibraryDialog | null>(null)
  const [warning, setWarning] = useState<string>()
  const [filters, setFilters] = useState(defaultFilters)
  const [page, setPage] = useState(1)
  const [query, setQuery] = useState('')
  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(filters.query), 250)
    return () => window.clearTimeout(timer)
  }, [filters.query])
  const { library, change, logos } = useLibrary(userId, { ...filters, query }, page)
  const waiting = library.isPlaceholderData || filters.query !== query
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
      onSuccess: (result) => {
        setWarning(result.warning)
        if (result.warning) scroll.current?.scrollIntoView({ block: 'start' })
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
  const { items, folders, total, counts, page: current } = library.data
  const folder = folders.find((f) => f.id === filters.folder)
  const navigation = [{ id: '', name: '全部收藏' }, { id: 'none', name: '未分组' }, ...folders]
  const pages = Math.max(1, Math.ceil(total / pageSize))
  function navigate(next: number) {
    setPage(next)
    scroll.current?.scrollIntoView({ block: 'start' })
  }
  return (
    <CardMoves
      label="文件夹"
      disabled={!sidebarVisible || !folders.length || change.isPending || waiting || !!dialog}
      onMove={async (card, target) => {
        await change.mutateAsync({
          action: 'update',
          id: card.id,
          updatedAt: card.updatedAt,
          patch: { folderId: target === 'none' ? null : target },
        })
      }}
    >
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
                <MoveTarget
                  destination={entry.id || undefined}
                  label={entry.name}
                  type="button"
                  aria-pressed={filters.folder === entry.id}
                  className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-2xl px-2.5 py-3 text-left text-sm text-slate-600 transition-colors hover:bg-white aria-pressed:bg-sky-100 aria-pressed:font-semibold aria-pressed:text-sky-800"
                  title={entry.name}
                  onClick={() => filter({ folder: entry.id })}
                >
                  <Folder className="size-4 shrink-0" />
                  <span className="flex-1 truncate">{entry.name}</span>
                  <span className="text-xs tabular-nums">{counts[entry.id] ?? 0}</span>
                </MoveTarget>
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
                  {counts['']}
                </span>
              </h1>
              <div className="relative min-w-44 flex-1 sm:max-w-sm">
                <Search className="absolute left-4 top-3 size-4 text-slate-400" />
                <Input
                  type="search"
                  maxLength={512}
                  className="bg-white pl-10"
                  aria-label="搜索我的口袋"
                  placeholder="搜索名称、网址、标签或备注"
                  value={filters.query}
                  onChange={(e) => filter({ query: e.target.value })}
                />
              </div>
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
                      {f.name} ({counts[f.id] ?? 0})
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
                aria-label="筛选资源分类"
                value={filters.type}
                onChange={(e) => filter({ type: e.target.value })}
                className={selectClass}
              >
                <option value="">全部分类</option>
                {Object.entries(COLLECTION_CATEGORIES).map(([key, label]) => (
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
                {waiting ? '查询中' : total + ' 项'}
              </span>
            </div>
            {warning && (
              <div
                role="alert"
                className="mb-2 flex items-center justify-between gap-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900"
              >
                {warning}
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setWarning(undefined)}
                >
                  知道了
                </Button>
              </div>
            )}
            {!dialog && change.isError && (
              <p role="alert" className="mb-2 text-sm text-destructive">
                {change.error.message}
              </p>
            )}
            {waiting ? (
              <p className="p-8 text-center text-sm" role="status">
                正在读取收藏…
              </p>
            ) : !items.length ? (
              <div className="rounded-3xl border border-dashed border-slate-300 py-12 text-center text-sm text-slate-600">
                {counts[''] ? (
                  <>
                    <p>没有符合条件的收藏</p>
                    <Button variant="link" onClick={() => filter(defaultFilters)}>
                      清除筛选
                    </Button>
                  </>
                ) : (
                  <p>点击右下角添加收藏，或去抽屉看看。</p>
                )}
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                {items.map((row) => {
                  const item = { ...row, originalLogo: logos?.[row.id] }
                  return (
                    <LibraryCard
                      key={item.id}
                      item={item}
                      folder={folders.find((f) => f.id === item.folderId)?.name}
                      edit={edit}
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
                  )
                })}
              </div>
            )}
            {!waiting && pages > 1 && (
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
        <Button
          type="button"
          size="icon"
          aria-label="添加收藏"
          title="添加收藏"
          aria-haspopup="dialog"
          className="fixed bottom-6 right-5 z-20 size-12 rounded-full shadow-lg shadow-sky-500/25 ring-2 ring-white transition-transform hover:bg-sky-600 motion-safe:hover:-translate-y-0.5 lg:right-[max(2rem,calc((100vw-120rem)/2+2rem))]"
          onClick={() => edit({ kind: 'item', folder: folder?.id })}
        >
          <Plus aria-hidden className="size-6" />
        </Button>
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
    </CardMoves>
  )
}
