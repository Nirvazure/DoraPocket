import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { AnalysisInteractionDock } from './analysis-interaction-dock'
import { resolveCurrentStep } from '@/app/analyse/_domain/analysis-stage-content'
import {
  appendClarificationTurn,
  createClarificationSession,
} from '@/shared/discovery/clarification-session'
import { composeStarterPrompt, createEmptyStarterIntake } from '@/shared/discovery/starter-intake'

test('clarification shows the question, task shortcuts, skip and an unlocked input in the active step', () => {
  const intake = { ...createEmptyStarterIntake(), customTask: '推荐一个 AI 工具' }
  const anchor = composeStarterPrompt(intake)
  const question = '这次具体想完成什么任务或产出？'
  const clarification = {
    ...appendClarificationTurn(createClarificationSession(anchor), {
      user: anchor,
      assistant: question,
    }),
    status: 'clarifying' as const,
    quickReplies: ['压缩 PDF'],
  }
  const analysisFlow = { phase: 'analyzing', beat: 'working', clarification } as const
  const step = resolveCurrentStep(analysisFlow, true, true)
  assert.equal(step, 2)
  const noop = () => {}
  const html = renderToStaticMarkup(
    createElement(AnalysisInteractionDock, {
      activePanelStep: step,
      starterActionsEnabled: false,
      intake,
      hasPrompt: true,
      showRecommendationActions: false,
      naturalDescription: intake.customTask,
      intentStatus: 'ready',
      onApplyNaturalDescription: noop,
      onReviewBackToInput: noop,
      onStartAnalysis: noop,
      onStartNewTask: noop,
      onReturnToUnderstanding: noop,
      sessionZone: {
        analysisFlow,
        appState: 'idle',
        botResponse: question,
        clarificationSession: clarification,
        canSkipVoice: false,
        inputMode: 'text',
        textFallback: '免费',
        canSendText: true,
        placeholder: '补充需求',
        onToggleInputMode: noop,
        onTextChange: noop,
        onSubmit: noop,
        onHoldToTalkStart: noop,
        onHoldToTalkEnd: noop,
        onCancelVoiceInput: noop,
        onStopVoicePlayback: noop,
        onRevealNow: noop,
        onQuickReply: noop,
        onToggleDialogueExpanded: noop,
      },
    }),
  )
  assert.ok(html.includes(question))
  assert.ok(html.includes('压缩 PDF'))
  assert.ok(html.includes('跳过'))
  assert.match(html, /<input[^>]*placeholder="补充需求"/)
  assert.doesNotMatch(html, /【冷启动】|<input[^>]*disabled/)
})
