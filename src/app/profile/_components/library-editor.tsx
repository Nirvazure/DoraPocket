'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { X, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ResourceIcon } from '@/components/shared/market-tool-icon'
import { TOOL_CATEGORY_LABELS, normalizeToolCategory } from '@/shared/market/tool-labels'
import { RESOURCE_TYPE_LABELS, normalizeResourceType } from '@/shared/market/resource-types'
import type { LibraryCommand, LibraryData, LibraryItem } from '@/shared/user/library'
import { guessResourceType } from './library-view'

type Folder = LibraryData['folders'][number]
export type LibraryDialog =
  | { kind: 'item'; item?: LibraryItem; folder?: string }
  | { kind: 'folder'; folder?: Folder }

const fieldClass =
  'mt-1 block w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-normal outline-none focus-visible:ring-2 focus-visible:ring-primary/35'
const iconOptions: Record<string, string> = {
  bookmark: '收藏',
  globe: '网站',
  monitor: '软件',
  'git-branch': '代码',
  sparkles: '技能',
  'book-open': '文档',
  blocks: '组件',
  palette: '设计',
  store: '市场',
  bot: '智能体',
}

function ItemFields({
  item,
  folders,
  folder,
}: {
  item?: LibraryItem
  folders: Folder[]
  folder?: string
}) {
  const [icon, setIcon] = useState(item?.customIcon ?? '')
  const [url, setUrl] = useState(item?.url ?? '')
  const [type, setType] = useState<string | undefined>(item?.resourceType)
  const resourceType = type ?? guessResourceType(url)
  return (
    <>
      <p className="text-xs font-normal text-slate-500 sm:col-span-2">
        {item?.toolId
          ? '仅更改你的收藏，公共工具信息保持不变。'
          : '私人收藏仅自己可见，不会投稿至工具市场。'}
      </p>
      <label className="sm:col-span-2">
        名称
        <Input
          required
          maxLength={120}
          className={fieldClass}
          name="name"
          defaultValue={item?.name}
        />
      </label>
      {!item?.toolId && (
        <>
          <label className="sm:col-span-2">
            链接
            <Input
              type="url"
              name="url"
              required
              maxLength={4096}
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              placeholder="https://"
              className={fieldClass}
            />
          </label>
          <label>
            资源类型
            <select
              name="resourceType"
              value={resourceType}
              className={fieldClass}
              onChange={(e) => setType(e.target.value)}
            >
              {Object.entries(RESOURCE_TYPE_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            用途分类
            <select name="category" defaultValue={item?.category ?? 'other'} className={fieldClass}>
              {Object.entries(TOOL_CATEGORY_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </>
      )}
      <label className="sm:col-span-2">
        描述
        <textarea
          name="description"
          rows={2}
          maxLength={2000}
          className={fieldClass}
          defaultValue={item?.description}
        />
      </label>
      <label>
        存放位置
        <select
          name="folderId"
          defaultValue={item?.folderId ?? folder ?? ''}
          className={fieldClass}
        >
          <option value="">未分组</option>
          {folders.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        使用状态
        <select
          name="usageStatus"
          className={fieldClass}
          defaultValue={item?.usageStatus ?? 'want'}
        >
          <option value="want">想用</option>
          <option value="using">在用</option>
        </select>
      </label>
      <label>
        个人评分
        <select
          name="personalRating"
          className={fieldClass}
          defaultValue={item?.personalRating ?? ''}
        >
          <option value="">未评分</option>
          {[5, 4, 3, 2, 1].map((n) => (
            <option key={n} value={n}>
              {n} 星
            </option>
          ))}
        </select>
      </label>
      <label>
        图标
        <div className="flex items-center gap-2">
          <ResourceIcon
            icon={icon || item?.icon}
            iconUrl={!icon ? item?.iconUrl : null}
            originalLogo={!icon ? item?.originalLogo : null}
            resourceType={resourceType}
            className="size-5 shrink-0"
          />
          <select
            name="icon"
            className={fieldClass}
            value={icon}
            onChange={(e) => setIcon(e.target.value)}
          >
            <option value="">
              {item?.originalLogo ? '原收藏图标' : item?.iconUrl ? '网站图标' : '按类型显示'}
            </option>
            {icon && !iconOptions[icon] && <option value={icon}>自选图标</option>}
            {Object.entries(iconOptions).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </label>
      <label className="sm:col-span-2">
        私人备注
        <textarea
          name="personalNote"
          rows={2}
          maxLength={2000}
          className={fieldClass}
          defaultValue={item?.personalNote}
        />
      </label>
      <div className="flex flex-wrap gap-5 sm:col-span-2">
        {(['pinned', 'purchased', 'archived'] as const).map((key) => (
          <label key={key} className="flex items-center gap-2">
            <input
              type="checkbox"
              name={key}
              defaultChecked={item?.[key]}
              className="size-4 accent-primary"
            />
            {{ pinned: '置顶', purchased: '已购', archived: '归档' }[key]}
          </label>
        ))}
      </div>
    </>
  )
}

function toCommand(dialog: LibraryDialog, form: FormData): LibraryCommand {
  const text = (key: string) => String(form.get(key) ?? '').trim()
  const name = text('name')
  if (dialog.kind === 'folder')
    return dialog.folder
      ? { action: 'renameFolder', id: dialog.folder.id, name }
      : { action: 'createFolder', name }
  const { item } = dialog
  const userFields = {
    name,
    description: text('description'),
    personalNote: text('personalNote'),
    icon: text('icon') || null,
    folderId: text('folderId') || null,
    personalRating: Number(text('personalRating')) || null,
    usageStatus: text('usageStatus') === 'using' ? ('using' as const) : ('want' as const),
    pinned: form.has('pinned'),
    purchased: form.has('purchased'),
    archived: form.has('archived'),
  }
  const fields = {
    ...userFields,
    url: text('url'),
    category: normalizeToolCategory(text('category')),
    resourceType: normalizeResourceType(text('resourceType')),
  }
  if (!item) return { action: 'create', ...fields }
  const patch = item.toolId
    ? {
        ...userFields,
        name: name === item.name ? undefined : name,
        description:
          userFields.description === item.description ? undefined : userFields.description,
        icon: userFields.icon === (item.customIcon ?? null) ? undefined : userFields.icon,
      }
    : fields
  return { action: 'update', id: item.id, updatedAt: item.updatedAt, patch }
}

export function LibraryEditor({
  dialog,
  folders,
  pending,
  error,
  close,
  save,
}: {
  dialog: LibraryDialog
  folders: Folder[]
  pending: boolean
  error?: string
  close: () => void
  save: (cmd: LibraryCommand) => void
}) {
  const modal = useRef<HTMLDialogElement>(null)
  const [confirm, setConfirm] = useState<'delete' | 'discard' | null>(null)
  const initial = useRef('')
  useEffect(() => {
    const el = modal.current!
    el.showModal()
    initial.current = JSON.stringify([...new FormData(el.querySelector('form')!)])
    return () => el.close()
  }, [])
  const folderMode = dialog.kind === 'folder'
  const current = folderMode ? dialog.folder : dialog.item
  const title = folderMode
    ? current
      ? '管理文件夹'
      : '新建文件夹'
    : current
      ? '编辑收藏'
      : '添加私人收藏'
  function cancel() {
    if (pending) return
    if (confirm) {
      setConfirm(null)
      return
    }
    if (
      initial.current !== JSON.stringify([...new FormData(modal.current!.querySelector('form')!)])
    )
      setConfirm('discard')
    else close()
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (pending) return
    if (confirm === 'discard') close()
    else if (confirm === 'delete' && current)
      save({ action: folderMode ? 'deleteFolder' : 'delete', id: current.id })
    else save(toCommand(dialog, new FormData(e.currentTarget)))
  }
  return (
    <dialog
      ref={modal}
      aria-labelledby="library-title"
      onCancel={(e) => {
        e.preventDefault()
        cancel()
      }}
      className="m-auto max-h-[90dvh] w-[min(94vw,34rem)] overflow-y-auto rounded-3xl bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/40 backdrop:backdrop-blur-sm"
    >
      <form onSubmit={submit} noValidate={!!confirm} className="p-5">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold" id="library-title">
            {confirm === 'delete' ? '确认删除' : confirm === 'discard' ? '放弃更改？' : title}
          </h2>
          <Button type="button" variant="ghost" size="icon" aria-label="关闭" onClick={cancel}>
            <X />
          </Button>
        </div>
        <fieldset
          disabled={pending}
          className={confirm ? 'hidden' : 'grid min-w-0 gap-3 text-sm font-medium sm:grid-cols-2'}
        >
          {folderMode ? (
            <label className="sm:col-span-2">
              文件夹名称
              <Input
                name="name"
                required
                maxLength={60}
                defaultValue={dialog.folder?.name}
                className={fieldClass}
              />
            </label>
          ) : (
            <ItemFields item={dialog.item} folder={dialog.folder} folders={folders} />
          )}
        </fieldset>
        {confirm && (
          <p className="break-words text-sm text-slate-600">
            {confirm === 'discard'
              ? '未保存的更改将丢失。'
              : folderMode
                ? '删除后，文件夹里的收藏会移到未分组。'
                : '将从你的口袋移除「' + current?.name + '」及其私人记录，此操作无法撤销。'}
          </p>
        )}
        {error && (
          <p role="alert" className="mt-3 text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="mt-5 flex items-center justify-end gap-2">
          {current && !confirm && (
            <Button
              type="button"
              className="mr-auto"
              variant="destructive"
              disabled={pending}
              onClick={() => setConfirm('delete')}
            >
              <Trash2 />
              删除
            </Button>
          )}
          <Button type="button" variant="outline" disabled={pending} onClick={cancel}>
            {confirm ? '返回编辑' : '取消'}
          </Button>
          <Button type="submit" disabled={pending} variant={confirm ? 'destructive' : 'default'}>
            {pending
              ? '处理中…'
              : confirm === 'delete'
                ? '确认删除'
                : confirm
                  ? '放弃更改'
                  : '保存'}
          </Button>
        </div>
      </form>
    </dialog>
  )
}
