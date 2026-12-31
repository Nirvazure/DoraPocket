'use client'

import { requiresPrivateSave } from '@/shared/site-metadata'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { X, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NewSiteFields, SiteCategory, SiteTags } from '@/components/shared/new-site-fields'
import type { SiteDraft } from '@/components/shared/site-draft'
import { ResourceIcon } from '@/components/shared/market-tool-icon'
import {
  collectionCategory,
  type CollectionCategory,
  normalizeTags,
  normalizeResourceType,
  guessResourceType,
} from '@/shared/market/resource-types'
import { type LibraryCommand, type LibraryData, type LibraryItem } from '@/shared/user/library'

type Folder = LibraryData['folders'][number]
export type LibraryDialog =
  | { kind: 'item'; item?: LibraryItem; folder?: string }
  | { kind: 'folder'; folder?: Folder }
  | { kind: 'publish'; item: LibraryItem }
  | {
      kind: 'editPublic' | 'unpublish'
      item: LibraryItem & { publicInfo: NonNullable<LibraryItem['publicInfo']> }
    }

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

function PublicFields({ item, unpublish }: { item: LibraryItem; unpublish: boolean }) {
  const info = item.publicInfo ?? item
  if (unpublish)
    return (
      <p className="break-words text-sm font-normal text-slate-600 sm:col-span-2">
        「{info.name}」将从抽屉和 AI 推荐中移除，仍保留在你的口袋中。已有的收藏关联和评价会保留。
      </p>
    )
  return (
    <>
      <p className="text-sm font-normal text-slate-600 sm:col-span-2">
        以下信息会展示在抽屉中，并可用于 AI 推荐。个人备注、评分、文件夹和使用记录仅自己可见。
      </p>
      <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-3 sm:col-span-2">
        <ResourceIcon
          icon={info.icon}
          iconUrl={info.iconUrl}
          originalLogo={item.toolId || item.customIcon ? null : item.originalLogo}
          resourceType={info.resourceType}
          className="size-8 shrink-0"
        />
        <div className="min-w-0">
          <p className="text-xs font-normal text-slate-500">
            {item.toolId
              ? '保留抽屉中的图标'
              : item.originalLogo || item.customIcon
                ? '同时公开当前收藏图标'
                : '使用默认类型图标'}
          </p>
          <p className="break-all text-sm" dir="ltr">
            {info.url}
          </p>
        </div>
      </div>
      <p className="text-xs font-normal text-amber-800 sm:col-span-2">
        请确认完整网址可以公开，尤其注意链接参数中是否包含密钥、登录凭证或个人信息。
      </p>
      <label className="sm:col-span-2">
        工具名称
        <Input
          name="name"
          required
          maxLength={120}
          defaultValue={info.name}
          className={fieldClass}
        />
      </label>
      {item.publicInfo?.inspirationOnly ? (
        <div>
          资源分类
          <input type="hidden" name="resourceType" value="inspiration" />
          <p className="mt-1 text-sm font-normal text-slate-600">创意灵感（仅在灵感专区展示）</p>
        </div>
      ) : (
        <SiteCategory value={collectionCategory(info)} />
      )}
      <SiteTags tags={info.tags} />
      <label className="sm:col-span-2">
        描述（选填）
        <textarea
          name="description"
          maxLength={2000}
          rows={3}
          defaultValue={info.description}
          className={fieldClass}
        />
      </label>
    </>
  )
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
  const [draft, setDraft] = useState<SiteDraft>({ url: '', name: '', description: '' })
  const [icon, setIcon] = useState(item?.customIcon ?? '')
  const [url, setUrl] = useState(item?.url ?? '')
  const [type, setType] = useState<CollectionCategory>()
  const resourceType =
    type ?? (item && url === item.url ? collectionCategory(item) : guessResourceType(url))
  const [privateOnly, setPrivateOnly] = useState(false)
  const folderSelect = (
    <label>
      文件夹
      <select name="folderId" defaultValue={item?.folderId ?? folder ?? ''} className={fieldClass}>
        <option value="">未分组</option>
        {folders.map((f) => (
          <option key={f.id} value={f.id}>
            {f.name}
          </option>
        ))}
      </select>
    </label>
  )
  if (!item) {
    const locked = requiresPrivateSave(draft.url)
    return (
      <>
        <NewSiteFields draft={draft} onChange={setDraft} presets={iconOptions}>
          {folderSelect}
        </NewSiteFields>
        <div className="rounded-xl bg-slate-50 px-3 py-2.5 sm:col-span-2">
          <label className="flex items-center justify-between gap-3">
            仅自己可见
            <input
              type="checkbox"
              role="switch"
              name="privateOnly"
              aria-describedby="favorite-visibility"
              className="h-5 w-9 shrink-0 cursor-pointer appearance-none rounded-full bg-slate-300 p-0.5 transition-colors before:block before:size-4 before:rounded-full before:bg-white before:shadow-sm before:transition-transform checked:bg-sky-600 checked:before:translate-x-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 disabled:cursor-not-allowed"
              checked={locked || privateOnly}
              disabled={locked}
              onChange={(e) => setPrivateOnly(e.target.checked)}
            />
          </label>
          <p
            id="favorite-visibility"
            role="status"
            className="mt-1 text-xs font-normal leading-5 text-slate-600"
          >
            {locked
              ? '该链接可能包含敏感信息或指向内部地址，仅保存到你的口袋。'
              : privateOnly
                ? '只放入你的口袋，不会公开新工具。'
                : '新工具会公开到抽屉，已有工具只收藏。收藏记录仅自己可见。'}
          </p>
        </div>
      </>
    )
  }
  return (
    <>
      <p className="text-xs font-normal text-slate-500 sm:col-span-2">
        {item.owned && item.published
          ? '此处仅修改你的收藏。要修改抽屉中的信息，请编辑公开资料。'
          : item.published
            ? '仅修改你的收藏，抽屉中的信息保持不变。'
            : '这条收藏仅自己可见。'}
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
          <SiteCategory value={resourceType} onChange={setType} />
          <SiteTags tags={item.tags} />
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
      {folderSelect}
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
        个人备注
        <textarea
          name="personalNote"
          rows={2}
          maxLength={2000}
          className={fieldClass}
          defaultValue={item?.personalNote}
        />
      </label>
    </>
  )
}

export function toCommand(dialog: LibraryDialog, form: FormData): LibraryCommand {
  const text = (key: string) => String(form.get(key) ?? '').trim()
  const name = text('name')
  const tags = normalizeTags(text('tags').split(/[,，]/))
  if (dialog.kind === 'folder')
    return dialog.folder
      ? { action: 'renameFolder', id: dialog.folder.id, name }
      : { action: 'createFolder', name }
  if (dialog.kind !== 'item') {
    const { item } = dialog
    const { id, updatedAt, publicInfo } = item
    if (dialog.kind === 'unpublish') {
      return { action: 'unpublish', id, updatedAt, toolVersion: dialog.item.publicInfo.version }
    }
    const details = {
      id,
      updatedAt,
      name,
      description: text('description'),
      url: publicInfo?.url ?? item.url,
      category: publicInfo?.category ?? item.category,
      resourceType: normalizeResourceType(text('resourceType')),
      tags,
    }
    return dialog.kind === 'publish'
      ? {
          action: 'publish',
          ...details,
          toolVersion: publicInfo?.version,
          includeLogo: !!item.originalLogo && !item.toolId && !item.customIcon,
        }
      : { action: 'editPublic', ...details, toolVersion: dialog.item.publicInfo.version }
  }
  const { item } = dialog
  const userFields = {
    name,
    description: text('description'),
    icon: text('icon') || null,
    folderId: text('folderId') || null,
  }
  const fields = {
    ...userFields,
    url: text('url'),
    category: item?.category ?? ('other' as const),
    tags,
    resourceType: normalizeResourceType(text('resourceType')),
  }
  if (!item)
    return {
      action: 'create',
      ...fields,
      privateOnly: requiresPrivateSave(fields.url) || form.has('privateOnly'),
      iconDataUrl: text('iconDataUrl') || undefined,
    }
  const personal = {
    personalNote: text('personalNote'),
    personalRating: Number(text('personalRating')) || null,
    usageStatus: text('usageStatus') === 'using' ? ('using' as const) : ('want' as const),
  }
  const patch = item.toolId
    ? {
        ...userFields,
        name: name === item.name ? undefined : name,
        description:
          userFields.description === item.description ? undefined : userFields.description,
        icon: userFields.icon === (item.customIcon ?? null) ? undefined : userFields.icon,
      }
    : fields
  return {
    action: 'update',
    id: item.id,
    updatedAt: item.updatedAt,
    patch: { ...patch, ...personal },
  }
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
  const title = {
    folder: current ? '管理文件夹' : '新建文件夹',
    item: current ? '编辑收藏' : '添加收藏',
    publish: '公开到抽屉',
    editPublic: '编辑公开资料',
    unpublish: '设为仅自己可见',
  }[dialog.kind]
  const canRemove =
    dialog.kind === 'folder'
      ? !!current
      : dialog.kind === 'item' && dialog.item && !(dialog.item.owned && dialog.item.published)
  const removeLabel =
    dialog.kind === 'item' && dialog.item && !dialog.item.owned ? '取消收藏' : '删除'
  const actionLabel = {
    folder: '保存',
    item: current ? '保存' : '确认收藏',
    publish: '确认公开',
    editPublic: '更新公开资料',
    unpublish: '确认仅自己可见',
  }[dialog.kind]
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
            {confirm === 'delete'
              ? '确认' + removeLabel
              : confirm === 'discard'
                ? '放弃更改？'
                : title}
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
          ) : dialog.kind === 'item' ? (
            <ItemFields item={dialog.item} folder={dialog.folder} folders={folders} />
          ) : (
            <PublicFields item={dialog.item} unpublish={dialog.kind === 'unpublish'} />
          )}
        </fieldset>
        {confirm && (
          <p className="break-words text-sm text-slate-600">
            {confirm === 'discard'
              ? '未保存的更改将丢失。'
              : folderMode
                ? '删除后，文件夹里的收藏会移到未分组。'
                : '将从你的口袋移除「' + current?.name + '」及其个人记录，此操作无法撤销。'}
          </p>
        )}
        {error && (
          <p role="alert" className="mt-3 text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="mt-5 flex items-center justify-end gap-2">
          {canRemove && !confirm && (
            <Button
              type="button"
              className="mr-auto"
              variant="destructive"
              disabled={pending}
              onClick={() => setConfirm('delete')}
            >
              <Trash2 />
              {removeLabel}
            </Button>
          )}
          <Button type="button" variant="outline" disabled={pending} onClick={cancel}>
            {confirm ? '返回编辑' : '取消'}
          </Button>
          <Button type="submit" disabled={pending} variant={confirm ? 'destructive' : 'default'}>
            {pending
              ? '处理中…'
              : confirm === 'delete'
                ? '确认' + removeLabel
                : confirm
                  ? '放弃更改'
                  : actionLabel}
          </Button>
        </div>
      </form>
    </dialog>
  )
}
