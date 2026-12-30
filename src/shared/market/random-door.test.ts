import test from 'node:test'
import assert from 'node:assert/strict'
import { rankToolItems, type ToolItem } from '@/shared/market/tool-registry'
import {
  buildRandomDoorAnalysisPayload,
  buildRandomDoorReason,
  isRandomDoorEligible,
  pickRandomDoorRecommendation,
} from '@/shared/market/random-door'

function makeTool(overrides: Partial<ToolItem> = {}): ToolItem {
  return {
    id: 'tool-1',
    name: 'Door Tool',
    iconUrl: null,
    url: 'https://example.com',
    description: 'A useful tool',
    category: 'development',
    tags: ['code', 'ship'],
    status: 'active',
    pricingModel: 'freemium',
    requiresAuth: false,
    platform: 'web',
    ratingSummary: { upvotes: 1, downvotes: 0, score: 1 },
    usageStats: { saves: 1, opens: 1 },
    ...overrides,
  }
}

test('isRandomDoorEligible excludes unusable tools', () => {
  assert.equal(isRandomDoorEligible(makeTool()), true)
  assert.equal(isRandomDoorEligible(makeTool({ placement: 'inspiration_only' })), false)
  assert.equal(isRandomDoorEligible(makeTool({ url: '' })), false)
  assert.equal(isRandomDoorEligible(makeTool({ status: 'inactive' })), false)
})

test('pickRandomDoorRecommendation selects from eligible tools only', () => {
  const tools = [
    makeTool({ id: 'first', name: 'First', tags: ['alpha'] }),
    makeTool({ id: 'skip-no-url', url: '' }),
    makeTool({ id: 'second', name: 'Second', category: 'design', tags: [] }),
  ]

  const recommendation = pickRandomDoorRecommendation(tools, () => 0.9)

  assert.ok(recommendation)
  assert.equal(recommendation?.tool.id, 'second')
  assert.equal(recommendation?.poolSize, 2)
})

test('buildRandomDoorReason returns a short explanation', () => {
  const reason = buildRandomDoorReason(makeTool({ name: 'Alpha', category: 'research', tags: [] }))
  assert.equal(typeof reason, 'string')
  assert.ok(reason.length > 0)
})

test('buildRandomDoorAnalysisPayload creates a Step 3 recommendation payload', () => {
  const tool = makeTool({ id: 'door-tool', name: 'Door Tool', tags: ['code', 'ship'] })
  const payload = buildRandomDoorAnalysisPayload({
    tool,
    reason: 'Good random starting point.',
    poolSize: 12,
  })

  assert.equal(payload.selectedToolPayload.toolId, 'door-tool')
  assert.equal(payload.uiPayload.candidates[0]?.toolId, 'door-tool')
  assert.equal(payload.uiPayload.candidates[0]?.reason, 'Good random starting point.')
  assert.equal(payload.uiPayload.taskFrame.goal, '任意门随机推荐')
  assert.ok(payload.uiPayload.selectionReason.length > 0)
  assert.ok(payload.uiPayload.selectionSignals.length > 0)
  assert.ok(payload.uiPayload.recommendedActions.length > 0)
})

test('recommendations exclude inspiration-only and inactive entries even for saved or vector-matched tools', () => {
  const hidden = makeTool({ placement: 'inspiration_only' })
  const inactive = makeTool({ id: 'inactive', status: 'inactive' })
  const active = makeTool({ id: 'active' })
  const matches = rankToolItems([hidden, inactive, active], 'code', {
    preferredCategories: ['developer'],
    savedToolIds: [hidden.id, inactive.id],
    vectorSimilarity: new Map([[hidden.id, 1]]),
  })
  assert.deepEqual(
    matches.map((m) => m.tool.id),
    [active.id],
  )
  assert.equal(matches[0].score, rankToolItems([active], 'code')[0].score + 14)
})
