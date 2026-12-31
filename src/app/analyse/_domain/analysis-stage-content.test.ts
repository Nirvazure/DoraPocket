import test from 'node:test'
import assert from 'node:assert/strict'

import {
  IDLE_ANALYSIS_FLOW,
  isAnalyzingFlow,
  isInputLockedFlow,
  isStepDone,
  resolveCurrentStep,
  resolvePocketBarCopy,
  resolveAnalysisFlowAfterError,
  shouldShowRecommendationWaiting,
  shouldPreserveTurnFlow,
  resolveLeadingCandidate,
} from '@/app/analyse/_domain/analysis-stage-content'
import type { AgentUiPayload } from '@/shared/market/market-types'
import { createClarificationSession } from '@/shared/discovery/clarification-session'

test('resolveAnalysisFlowAfterError unlocks input and stops analyzing UI', () => {
  const flow = resolveAnalysisFlowAfterError()
  assert.deepEqual(flow, IDLE_ANALYSIS_FLOW)
  assert.equal(isAnalyzingFlow(flow), false)
  assert.equal(isInputLockedFlow(flow), false)
})

test('an authoritative empty payload cannot restore a stale selected tool', () => {
  assert.equal(
    resolveLeadingCandidate({ candidates: [] } as unknown as AgentUiPayload, {
      toolId: 'stale',
    }),
    null,
  )
})

test('legacy selected-tool-only payloads remain readable', () => {
  assert.equal(resolveLeadingCandidate(null, { toolId: 'legacy' })?.toolId, 'legacy')
})

test('shouldPreserveTurnFlow keeps cover and reveal beats but not working', () => {
  assert.equal(shouldPreserveTurnFlow({ phase: 'analyzing', beat: 'working' }), false)
  assert.equal(shouldPreserveTurnFlow({ phase: 'analyzing', beat: 'cover' }), true)
  assert.equal(shouldPreserveTurnFlow({ phase: 'analyzing', beat: 'reveal' }), true)
  assert.equal(shouldPreserveTurnFlow({ phase: 'revealed', beat: 'working' }), true)
})

test('resolveCurrentStep opens recommendation panel during recommendation analysis', () => {
  assert.equal(resolveCurrentStep({ phase: 'analyzing', beat: 'working' }, true, false), 3)
  assert.equal(resolveCurrentStep({ phase: 'analyzing', beat: 'cover' }, true, true), 3)
})

test('resolveCurrentStep stays on analysis panel when prompt exists before result', () => {
  assert.equal(resolveCurrentStep(IDLE_ANALYSIS_FLOW, true, false), 2)
})

test('a clarification payload opens the step with the input composer even during analysis', () => {
  const clarification = {
    ...createClarificationSession('推荐一个 AI 工具'),
    status: 'clarifying' as const,
  }
  assert.equal(
    resolveCurrentStep({ phase: 'analyzing', beat: 'working', clarification }, true, true),
    2,
  )
  assert.equal(resolveCurrentStep({ phase: 'idle', beat: 'working', clarification }, true, true), 2)
})

test('new task resets to the first step even when an old result remains', () => {
  assert.equal(resolveCurrentStep({ phase: 'revealed', beat: 'working' }, false, true), 1)
})

test('completed steps remain available for review during recommendation generation', () => {
  const currentStep = resolveCurrentStep({ phase: 'analyzing', beat: 'cover' }, true, true)
  assert.deepEqual(
    [1, 2, 3].map((step) => isStepDone(step, currentStep)),
    [true, true, false],
  )
})

test('resolveCurrentStep opens recommendation panel at reveal beat', () => {
  assert.equal(resolveCurrentStep({ phase: 'analyzing', beat: 'reveal' }, true, true), 3)
})

test('resolveCurrentStep opens recommendation panel after revealed', () => {
  assert.equal(resolveCurrentStep({ phase: 'revealed', beat: 'working' }, true, true), 3)
})

test('the waiting panel reflects retrieval and ranking as separate stages', () => {
  const flow = { phase: 'analyzing', beat: 'cover' } as const
  assert.match(resolvePocketBarCopy({ ...flow, progress: 'recalling' }).detail, /检索/)
  assert.match(resolvePocketBarCopy({ ...flow, progress: 'ranking' }).detail, /比较/)
})

test('recommendations are available during the reveal animation', () => {
  assert.equal(
    shouldShowRecommendationWaiting({ phase: 'analyzing', beat: 'working' }, false),
    true,
  )
  assert.equal(shouldShowRecommendationWaiting({ phase: 'analyzing', beat: 'cover' }, true), true)
  assert.equal(shouldShowRecommendationWaiting({ phase: 'analyzing', beat: 'reveal' }, true), false)
  assert.equal(shouldShowRecommendationWaiting({ phase: 'revealed', beat: 'working' }, true), false)
})

test('isInputLockedFlow returns false while clarification is active', () => {
  assert.equal(
    isInputLockedFlow({
      phase: 'analyzing',
      beat: 'working',
      clarification: {
        turn: 1,
        anchorPrompt: '???',
        messages: [],
        status: 'clarifying',
        dialogueExpanded: false,
        quickReplies: ['??'],
      },
    }),
    false,
  )
})
