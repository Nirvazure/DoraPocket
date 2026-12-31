import type { AgentUiPayload } from '@/shared/market/market-types'
import type {
  ClarificationDoneStatus,
  ClarificationMessage,
  ProgressStage,
} from '@/shared/discovery/clarification-session-types'
import type { ExplanationMode } from '@/shared/user/user-settings'
import {
  DEFAULT_RECOMMENDATION_MODE,
  type RecommendationMode,
} from '@/shared/discovery/recommendation-mode'
import {
  normalizeRecommendationPreferences,
  type RecommendationPreferences,
} from '@/shared/discovery/recommendation-preferences'

export type AskQwenOptions = {
  signal?: AbortSignal
  explanationMode?: ExplanationMode
  sessionTurn?: 1 | 2 | 3
  anchorPrompt?: string
  priorMessages?: ClarificationMessage[]
  skipClarify?: boolean
  recommendationMode?: RecommendationMode
  recommendationPreferences?: RecommendationPreferences
  onClarify?: (payload: {
    question: string
    missingInputs: string[]
    quickReplies: string[]
  }) => void
  onProgress?: (stage: ProgressStage) => void
  onMeta?: (payload: { selectedTool: ChatToolPayload; uiPayload: AgentUiPayload | null }) => void
  onRecommendationSession?: (payload: {
    recommendationSessionId: string
    selectedToolId: string | null
  }) => void
  onDelta?: (text: string) => void
}

export type ChatToolPayload = {
  toolId: string
} | null

export type ChatReply = {
  text: string
  selectedTool: ChatToolPayload
  uiPayload: AgentUiPayload | null
  clarificationStatus: ClarificationDoneStatus
  recommendationSessionId?: string | null
}

type StreamProgressEvent = {
  type: 'progress'
  stage?: unknown
}

type StreamClarifyEvent = {
  type: 'clarify'
  question?: string
  missingInputs?: string[]
  quickReplies?: string[]
}

type StreamMetaEvent = {
  type: 'meta'
  selected_tool?: ChatToolPayload
  ui_payload?: AgentUiPayload
}

type StreamDeltaEvent = {
  type: 'delta'
  text?: string
}

type StreamDoneEvent = {
  type: 'done'
  text?: string
  clarificationStatus?: ClarificationDoneStatus
  selected_tool?: ChatToolPayload
  ui_payload?: AgentUiPayload
}

type StreamRecommendationSessionEvent = {
  type: 'recommendation_session'
  recommendationSessionId?: string
  selectedToolId?: string | null
}

type StreamErrorEvent = {
  type: 'error'
  error?: string
}

type StreamEvent =
  | StreamProgressEvent
  | StreamClarifyEvent
  | StreamMetaEvent
  | StreamDeltaEvent
  | StreamDoneEvent
  | StreamRecommendationSessionEvent
  | StreamErrorEvent

function parseStreamLine(line: string): StreamEvent | null {
  if (!line.trim()) return null
  try {
    return JSON.parse(line) as StreamEvent
  } catch {
    return null
  }
}

export async function askQwen(message: string, opts?: AskQwenOptions): Promise<ChatReply> {
  const preferences = normalizeRecommendationPreferences(opts?.recommendationPreferences)
  const response = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: opts?.signal
      ? AbortSignal.any([opts.signal, AbortSignal.timeout(50_000)])
      : AbortSignal.timeout(50_000),
    body: JSON.stringify({
      message,
      explanationMode: opts?.explanationMode ?? 'standard',
      sessionTurn: opts?.sessionTurn ?? 1,
      anchorPrompt: opts?.anchorPrompt,
      priorMessages: opts?.priorMessages ?? [],
      skipClarify: opts?.skipClarify === true,
      recommendationMode: opts?.recommendationMode ?? DEFAULT_RECOMMENDATION_MODE,
      minMatchScore: preferences.minMatchScore,
      recommendationLimit: preferences.recommendationLimit,
    }),
  })

  if (!response.ok) {
    const detail = await response.text().catch(() => '')
    throw new Error(`chat api failed: ${response.status} ${detail}`)
  }
  if (!response.body) {
    throw new Error('chat api stream body is empty')
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let selectedTool: ChatToolPayload = null
  let uiPayload: AgentUiPayload | null = null
  let completed = false
  let fullText = ''
  let clarificationStatus: ClarificationDoneStatus = 'ready'
  let recommendationSessionId: string | null = null
  let buffer = ''

  while (true) {
    if (opts?.signal?.aborted) {
      throw new DOMException('The operation was aborted.', 'AbortError')
    }
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''

    for (const line of lines) {
      if (opts?.signal?.aborted) {
        throw new DOMException('The operation was aborted.', 'AbortError')
      }
      const event = parseStreamLine(line)
      if (!event) continue
      if (event.type === 'progress') {
        const stage = event.stage
        if (
          stage === 'understanding' ||
          stage === 'constraining' ||
          stage === 'recalling' ||
          stage === 'ranking' ||
          stage === 'clarifying' ||
          stage === 'ready'
        )
          opts?.onProgress?.(stage)
        continue
      }
      if (event.type === 'clarify') {
        opts?.onClarify?.({
          question: event.question ?? '',
          missingInputs: event.missingInputs ?? [],
          quickReplies: event.quickReplies ?? [],
        })
        continue
      }
      if (event.type === 'meta') {
        selectedTool = event.selected_tool ?? null
        uiPayload = event.ui_payload ?? null
        opts?.onMeta?.({ selectedTool, uiPayload })
        continue
      }
      if (event.type === 'delta') {
        const text = event.text ?? ''
        fullText += text
        if (text) opts?.onDelta?.(text)
        continue
      }
      if (event.type === 'done') {
        completed = true
        if (typeof event.text === 'string' && event.text.length > 0) {
          fullText = event.text
        }
        clarificationStatus = event.clarificationStatus ?? 'ready'
        if (event.selected_tool !== undefined) {
          selectedTool = event.selected_tool
        }
        if (event.ui_payload !== undefined) {
          uiPayload = event.ui_payload ?? null
        }
        continue
      }
      if (event.type === 'recommendation_session') {
        recommendationSessionId = event.recommendationSessionId ?? null
        if (recommendationSessionId) {
          opts?.onRecommendationSession?.({
            recommendationSessionId,
            selectedToolId: event.selectedToolId ?? null,
          })
        }
        continue
      }
      if (event.type === 'error') {
        throw new Error(event.error || 'chat stream failed')
      }
    }
  }

  if (!completed) throw new Error('分析连接已中断，请重试。')
  return {
    text: fullText,
    selectedTool,
    uiPayload,
    clarificationStatus,
    recommendationSessionId,
  }
}
