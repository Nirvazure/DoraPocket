'use client'

import { useCallback } from 'react'
import { useAuthenticatedToolActions } from '@/hooks/use-authenticated-tool-actions'
import { candidateUrl, type TurnActions } from '@/app/analyse/_domain/turn-actions'
import type { AgentCandidate } from '@/shared/market/market-types'
import type { ToolLookupFn } from '@/shared/market/tool-lookup'

type UseDiscoveryWorkspaceActionsOptions = {
  authPending: boolean
  isAuthenticated: boolean
  getTool: ToolLookupFn
  getLatestUserPrompt: () => string
  saveToolToPocket: (input: { toolId: string; sourceQuestion?: string }) => void
  markToolUsed: (input: { toolId: string }) => void
  setSystemNotice: (notice: {
    level: 'task' | 'ambient' | 'critical' | 'silent'
    message: string
    autoDismissMs?: number
  }) => void
  turnActions: TurnActions | null
  candidates?: AgentCandidate[]
}

export function useDiscoveryWorkspaceActions({
  authPending,
  isAuthenticated,
  getTool,
  getLatestUserPrompt,
  saveToolToPocket,
  markToolUsed,
  setSystemNotice,
  turnActions,
  candidates,
}: UseDiscoveryWorkspaceActionsOptions) {
  const { openTool, saveTool } = useAuthenticatedToolActions({
    authPending,
    isAuthenticated,
    markToolUsed,
    saveToolToPocket,
    getSourceQuestion: getLatestUserPrompt,
    getTool,
  })

  const onSaveCandidate = useCallback(
    (toolId: string) => {
      const saved = saveTool(toolId)
      if (saved || authPending || !isAuthenticated) return
      setSystemNotice({
        level: 'critical',
        message: '暂时无法收进口袋，请稍后再试。',
        autoDismissMs: 2200,
      })
    },
    [authPending, isAuthenticated, saveTool, setSystemNotice],
  )

  const onLaunchCandidate = useCallback(
    (toolId: string) => {
      const url = getTool(toolId)?.url ?? candidateUrl(toolId, candidates ?? [])
      if (openTool(toolId, url)) turnActions?.record(toolId, 'opened')
      else
        setSystemNotice({
          level: 'critical',
          message: '工具地址无效，暂时无法打开。',
          autoDismissMs: 2200,
        })
    },
    [getTool, candidates, openTool, turnActions, setSystemNotice],
  )

  const onOpenExternalCandidate = useCallback(
    (url: string) => {
      try {
        const parsed = new URL(url)
        if (!['http:', 'https:'].includes(parsed.protocol)) return
        window.open(parsed.toString(), '_blank', 'noopener,noreferrer')
        setSystemNotice({
          level: 'task',
          message: '已打开外部建议，试用后可在我的口袋添加链接。',
          autoDismissMs: 2200,
        })
      } catch {
        setSystemNotice({
          level: 'critical',
          message: '外部建议链接无效，暂时不能打开。',
          autoDismissMs: 2200,
        })
      }
    },
    [setSystemNotice],
  )

  return {
    onSaveCandidate,
    onLaunchCandidate,
    onOpenExternalCandidate,
  }
}
