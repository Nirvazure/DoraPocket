import { requiresPrivateSave } from '@/shared/site-metadata'
import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react'
import { Input } from '@/components/ui/input'
import { useSiteMetadata } from '@/lib/query/site-metadata'
import { COLLECTION_CATEGORIES, type CollectionCategory } from '@/shared/market/resource-types'
import { fillSiteDraft, previewUrl, type SiteDraft } from './site-draft'
import { SiteIconPicker } from './site-icon-picker'
import { ResourceIcon } from './market-tool-icon'

const field =
  'mt-1 block w-full rounded-xl border bg-white px-3 py-2 text-sm font-normal text-foreground outline-none focus-visible:ring-2 focus-visible:ring-primary/35'

export function SiteCategory({
  value,
  onChange,
}: {
  value: CollectionCategory
  onChange?: (value: CollectionCategory) => void
}) {
  return (
    <label>
      资源分类
      <select
        name="resourceType"
        className={field}
        value={onChange ? value : undefined}
        defaultValue={onChange ? undefined : value}
        onChange={(event) => {
          const selected = event.currentTarget.value
          if (Object.hasOwn(COLLECTION_CATEGORIES, selected))
            onChange?.(selected as CollectionCategory)
        }}
      >
        {Object.entries(COLLECTION_CATEGORIES).map(([key, label]) => (
          <option key={key} value={key}>
            {label}
          </option>
        ))}
      </select>
    </label>
  )
}

export function SiteTags({ tags = [] }: { tags?: string[] }) {
  return (
    <label>
      标签（选填）
      <Input
        name="tags"
        defaultValue={tags.join('，')}
        placeholder="用逗号分隔，最多 8 个"
        className={field}
      />
    </label>
  )
}

export function NewSiteFields({
  draft,
  onChange,
  presets,
  children,
}: {
  draft: SiteDraft
  onChange: (draft: SiteDraft) => void
  presets: Record<string, string>
  children: ReactNode
}) {
  const [preset, setPreset] = useState('')
  const manual = useRef(
    new Set<keyof SiteDraft>([
      ...(draft.name ? ['name' as const] : []),
      ...(draft.description ? ['description' as const] : []),
      ...(draft.iconDataUrl ? ['iconDataUrl' as const] : []),
      ...(draft.url ? ['resourceType' as const] : []),
    ]),
  )
  const url = previewUrl(draft.url)
  const restricted = requiresPrivateSave(draft.url)
  const { data, isError } = useSiteMetadata(restricted ? '' : url)
  const applyPreview = useEffectEvent(() => {
    if (data) onChange(fillSiteDraft(draft, manual.current, data))
  })
  useEffect(() => {
    if (data) applyPreview()
  }, [data])

  function edit<K extends keyof SiteDraft>(key: K, value: SiteDraft[K]) {
    manual.current.add(key)
    onChange({ ...draft, [key]: value })
  }
  function changeUrl(value: string) {
    const next = { ...draft, url: value }
    if (previewUrl(value) === url) return onChange(next)
    if (!preset) manual.current.delete('iconDataUrl')
    onChange(fillSiteDraft(next, manual.current))
  }
  return (
    <div className="grid min-w-0 gap-3 text-sm font-medium sm:col-span-2">
      <label>
        网站地址
        <Input
          name="url"
          type="url"
          required
          maxLength={4096}
          value={draft.url}
          onChange={(e) => changeUrl(e.target.value)}
          placeholder="粘贴 https:// 链接，自动获取名称和图标"
          className={field}
        />
        <span role="status" className="mt-1 block text-xs font-normal text-muted-foreground">
          {restricted
            ? '未向该地址发送预览请求，可手动填写。'
            : !url
              ? '只识别公开网页，查询参数和片段不会用于识别。'
              : isError || (data && !data.title && !data.icons.length)
                ? '未能识别网站，可手动填写并保存。'
                : data
                  ? '已获取网站信息，可自行修改。'
                  : '正在识别网站，可直接填写和保存。'}
        </span>
      </label>
      <label>
        名称
        <Input
          name="name"
          required
          maxLength={120}
          value={draft.name}
          onChange={(e) => edit('name', e.target.value)}
          className={field}
        />
      </label>
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1 basis-52">
          <SiteIconPicker
            key={url}
            name={draft.name}
            value={draft.iconDataUrl}
            icons={data?.icons ?? []}
            onChange={(value) => {
              setPreset('')
              edit('iconDataUrl', value)
            }}
          />
        </div>
        <label className="flex h-12 items-center gap-2 text-xs font-normal">
          {!draft.iconDataUrl && (
            <ResourceIcon icon={preset} resourceType={draft.resourceType} className="size-5" />
          )}
          <select
            name="icon"
            aria-label="预设图标"
            value={preset}
            className="h-9 rounded-lg border bg-white px-1"
            onChange={(e) => {
              setPreset(e.target.value)
              edit('iconDataUrl', undefined)
            }}
          >
            <option value="">{draft.iconDataUrl ? '自选图片' : '按类型显示'}</option>
            {Object.entries(presets).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <SiteCategory
          value={draft.resourceType ?? 'website'}
          onChange={(value) => edit('resourceType', value)}
        />
        {children}
      </div>
      <details>
        <summary className="cursor-pointer text-sm text-slate-600">标签与描述（选填）</summary>
        <div className="mt-3 grid gap-3">
          <SiteTags />
          <label>
            描述
            <textarea
              name="description"
              rows={2}
              maxLength={2000}
              value={draft.description}
              onChange={(e) => edit('description', e.target.value)}
              className={field}
            />
          </label>
        </div>
      </details>
    </div>
  )
}
