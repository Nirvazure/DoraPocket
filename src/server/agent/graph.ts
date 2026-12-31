import type { AgentUiPayload, MarketContext } from '@/shared/market/market-types'
import type {
  ProgressStage,
  ClarificationDoneStatus,
} from '@/shared/discovery/clarification-session-types'
import type { ExplanationMode } from '@/shared/user/user-settings'
import {
  DEFAULT_RECOMMENDATION_MODE,
  normalizeRecommendationMode,
  type RecommendationMode,
} from '@/shared/discovery/recommendation-mode'
import {
  DEFAULT_RECOMMENDATION_PREFERENCES,
  normalizeRecommendationPreferences,
  type RecommendationPreferences,
} from '@/shared/discovery/recommendation-preferences'
import { buildClarifyQuestion, resolveClarifyOutcome } from '@/server/agent/clarify'
import { resolveQuickReplies } from '@/server/agent/quick-replies'
import { DORA_PROMPT, streamModel } from '@/server/agent/model'
import {
  buildAgentUiPayload,
  buildRankedCandidates,
  recallCandidates,
  type MarketSource,
  defaultSelectionReason,
} from '@/server/agent/ui-payload'
import { createEmptyMarketContext } from '@/shared/market/market-defaults'
import type { ToolRecallResult } from '@/server/retrieval/tool-recall'
import { buildDiscoveryResponsePrompt } from '@/server/agent/prompts'
import { resolveConversationTask } from '@/server/agent/task-frame'

type SelectedTool = { toolId: string } | null

async function rankTask(
  message: string,
  taskFrame: AgentUiPayload['taskFrame'],
  marketContext: MarketContext,
  recommendationMode: RecommendationMode,
  recommendationPreferences: RecommendationPreferences,
  recalled: ToolRecallResult,
) {
  const {
    candidates,
    topTool,
    primaryCandidate,
    selectionReason: judgedSelectionReason,
    recallSummary,
  } = await buildRankedCandidates(
    message,
    marketContext,
    taskFrame,
    recommendationMode,
    recommendationPreferences,
    recalled,
  )

  const selectedTool: SelectedTool =
    topTool && primaryCandidate?.candidateType !== 'external_suggestion'
      ? { toolId: topTool.id }
      : null
  const selectionReason =
    (primaryCandidate ? judgedSelectionReason : undefined) ??
    defaultSelectionReason(
      taskFrame,
      topTool,
      primaryCandidate,
      recommendationMode,
      recommendationPreferences.minMatchScore,
    )
  const uiPayload = buildAgentUiPayload(
    taskFrame,
    topTool,
    candidates,
    selectionReason,
    marketContext,
    primaryCandidate,
    recallSummary,
    recommendationMode,
  )
  return { selectedTool, uiPayload }
}

export type ClarificationGraphInput = {
  sessionTurn: 1 | 2 | 3
  anchorPrompt: string
  priorMessages: Array<{ role: 'user' | 'assistant'; content: string }>
  skipClarify?: boolean
}

export type PocketStreamEvent =
  | { type: 'progress'; stage: ProgressStage }
  | {
      type: 'clarify'
      question: string
      missingInputs: string[]
      quickReplies: string[]
    }
  | { type: 'meta'; selected_tool: SelectedTool; ui_payload: AgentUiPayload }
  | { type: 'delta'; text: string }
  | {
      type: 'done'
      text: string
      clarificationStatus: ClarificationDoneStatus
      selected_tool: SelectedTool
      ui_payload: AgentUiPayload
    }

export async function* streamPocketGraph(
  message: string,
  source: MarketSource,
  explanationMode: ExplanationMode = 'standard',
  clarificationInput?: ClarificationGraphInput,
  recommendationMode: RecommendationMode = DEFAULT_RECOMMENDATION_MODE,
  recommendationPreferences: RecommendationPreferences = DEFAULT_RECOMMENDATION_PREFERENCES,
): AsyncGenerator<PocketStreamEvent> {
  const sessionTurn = clarificationInput?.sessionTurn ?? 1
  const skipClarify = clarificationInput?.skipClarify === true
  const normalizedRecommendationMode = normalizeRecommendationMode(recommendationMode)
  const normalizedRecommendationPreferences =
    normalizeRecommendationPreferences(recommendationPreferences)

  yield { type: 'progress', stage: 'understanding' }

  const { taskFrame, query } = resolveConversationTask(message, clarificationInput)
  const { missingInputs } = taskFrame
  yield { type: 'progress', stage: 'constraining' }

  const outcome = resolveClarifyOutcome({
    missingInputs,
    sessionTurn,
    skipClarify,
    explanationMode,
  })

  if (outcome === 'clarifying') {
    const question = buildClarifyQuestion(missingInputs, explanationMode)
    const quickReplies = resolveQuickReplies(missingInputs)
    const selectedTool = null
    const classifiedUi = buildAgentUiPayload(
      taskFrame,
      null,
      [],
      question,
      typeof source === 'function' ? createEmptyMarketContext() : source,
      null,
      null,
      normalizedRecommendationMode,
    )
    yield { type: 'progress', stage: 'clarifying' }
    yield { type: 'clarify', question, missingInputs, quickReplies }
    yield { type: 'meta', selected_tool: selectedTool, ui_payload: classifiedUi }
    yield {
      type: 'done',
      text: question,
      clarificationStatus: 'clarifying',
      selected_tool: selectedTool,
      ui_payload: classifiedUi,
    }
    return
  }

  yield { type: 'progress', stage: 'recalling' }
  const { marketContext, recalled } = await recallCandidates(query, source)
  yield { type: 'progress', stage: 'ranking' }
  const { selectedTool, uiPayload: classifiedUi } = await rankTask(
    query,
    taskFrame,
    marketContext,
    normalizedRecommendationMode,
    normalizedRecommendationPreferences,
    recalled,
  )
  const uiPayload: AgentUiPayload = {
    ...classifiedUi,
    confidenceLevel: outcome === 'exhausted' || skipClarify ? 'low' : 'normal',
  }
  yield { type: 'meta', selected_tool: selectedTool, ui_payload: uiPayload }

  let text = ''
  if (uiPayload.candidates.length === 0) {
    text = uiPayload.selectionReason
    yield { type: 'delta', text }
  } else {
    const promptInput = buildDiscoveryResponsePrompt({
      message: query,
      uiPayload,
      explanationMode,
    })
    try {
      for await (const chunk of streamModel(promptInput, DORA_PROMPT, 0.35)) {
        text += chunk
        yield { type: 'delta', text: chunk }
      }
    } catch (error) {
      console.warn('[chat] explanation fallback', error instanceof Error ? error.name : 'unknown')
      // Never persist a truncated explanation as the final answer.
      text = ''
    }
    if (!text.trim()) {
      const candidate = uiPayload.candidates[0]
      text = `我先把候选收束到「${candidate.title}」。${uiPayload.selectionReason} 你可以先按这个方向试一次，再根据结果继续校准。`
    }
  }
  yield { type: 'progress', stage: 'ready' }
  yield {
    type: 'done',
    text,
    clarificationStatus: outcome,
    selected_tool: selectedTool,
    ui_payload: uiPayload,
  }
}
