'use client'
import { MarketDialog } from './market-dialog'

import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DisplayPanel,
  DisplayPanelContent,
  DisplayPanelHeader,
  DisplayPanelTitle,
} from '@/components/ui/display-shell'
import { Input } from '@/components/ui/input'

import type { SubmissionDraft as Draft } from '@/shared/market/submission'
import { RESOURCE_TYPE_LABELS, isResourceType } from '@/shared/market/resource-types'
import { TOOL_CATEGORY_LABELS, isToolCategory } from '@/shared/market/tool-labels'

type MarketSubmitModalProps = {
  open: boolean
  draft: Draft
  onClose: () => void
  onDraftChange: (draft: Draft) => void
  pending: boolean
  error?: string | null
  onSubmit: () => void
}

export function MarketSubmitModal({
  open,
  draft,
  onClose,
  onDraftChange,
  onSubmit,
  pending,
  error,
}: MarketSubmitModalProps) {
  if (!open) return null

  return (
    <MarketDialog title="提交到道具库" pending={pending} onClose={onClose}>
      <DisplayPanel className="max-h-[90dvh] overflow-auto w-full max-w-xl rounded-[2rem] bg-white p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <DisplayPanelHeader className="p-0">
            <DisplayPanelTitle className="text-2xl">提交到道具库</DisplayPanelTitle>
            <p className="text-sm text-muted-foreground">
              新网址将公开上架。分类与类型仅用于新工具，已有网址的内容变更需审核。私人链接请添加到我的口袋。
            </p>
          </DisplayPanelHeader>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="关闭"
            className="rounded-full text-muted-foreground hover:bg-slate-100 hover:text-foreground"
            disabled={pending}
            onClick={onClose}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
        <fieldset disabled={pending}>
          <DisplayPanelContent className="mt-4 space-y-3 p-0">
            <Input
              value={draft.name}
              onChange={(event) => onDraftChange({ ...draft, name: event.target.value })}
              aria-label="工具名称"
              placeholder="工具名称"
              className="rounded-2xl"
            />
            <Input
              value={draft.url}
              onChange={(event) => onDraftChange({ ...draft, url: event.target.value })}
              aria-label="工具网址"
              placeholder="工具网址"
              className="rounded-2xl"
            />
            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs text-muted-foreground">
                用途分类
                <select
                  className="mt-1 block h-10 w-full rounded-xl border bg-background px-2 text-sm text-foreground"
                  value={draft.category ?? 'other'}
                  onChange={(e) => {
                    const v = e.currentTarget.value
                    if (isToolCategory(v)) onDraftChange({ ...draft, category: v })
                  }}
                >
                  {Object.entries(TOOL_CATEGORY_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs text-muted-foreground">
                资源类型
                <select
                  className="mt-1 block h-10 w-full rounded-xl border bg-background px-2 text-sm text-foreground"
                  value={draft.resourceType ?? 'website'}
                  onChange={(e) => {
                    const v = e.currentTarget.value
                    if (isResourceType(v)) onDraftChange({ ...draft, resourceType: v })
                  }}
                >
                  {Object.entries(RESOURCE_TYPE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <textarea
              value={draft.description}
              onChange={(event) => onDraftChange({ ...draft, description: event.target.value })}
              placeholder="它解决什么问题？为什么值得进入 DoraPocket 的道具库？"
              className="min-h-28 w-full rounded-2xl border border-border/70 bg-background px-3 py-2 text-sm outline-none ring-primary/30 focus-visible:ring-2"
            />
            <Input
              value={draft.tags}
              onChange={(event) => onDraftChange({ ...draft, tags: event.target.value })}
              placeholder="标签，使用逗号分隔"
              className="rounded-2xl"
            />
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
          </DisplayPanelContent>
        </fieldset>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-10 rounded-full px-4"
            disabled={pending}
            onClick={onClose}
          >
            取消
          </Button>
          <Button
            type="button"
            className="h-10 rounded-full px-4"
            disabled={pending}
            onClick={onSubmit}
          >
            提交工具
          </Button>
        </div>
      </DisplayPanel>
    </MarketDialog>
  )
}
