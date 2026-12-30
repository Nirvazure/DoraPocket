import assert from 'node:assert/strict'
import test from 'node:test'

import {
  buildActivePocketToolIds,
  displayCategory,
  matchesSection,
  parseSection,
  type MarketToolCardItem,
} from '@/shared/market/market-scope'

const baseTool = (id: string, category: MarketToolCardItem['category']): MarketToolCardItem => ({
  id,
  name: id,
  iconUrl: null,
  url: 'https://example.com',
  description: `${id} desc`,
  category,
  tags: [],
  status: 'active',
  pricingModel: 'free',
  requiresAuth: false,
  platform: 'web',
  ratingSummary: {
    upvotes: 0,
    downvotes: 0,
    score: 0,
  },
  usageStats: {
    saves: 0,
    opens: 0,
  },
  reviewAggregate: null,
})

test('buildActivePocketToolIds excludes archived items', () => {
  const ids = buildActivePocketToolIds([
    {
      toolId: 'a',
      savedAt: 1,
      lastUsedAt: 1,
      useCount: 0,
      pinned: false,
      purchased: false,
      archived: false,
    },
    {
      toolId: 'b',
      savedAt: 1,
      lastUsedAt: 1,
      useCount: 0,
      pinned: false,
      purchased: false,
      archived: true,
    },
  ])
  assert.deepEqual([...ids], ['a'])
})

test('market navigation keeps resource zones independent from purposes', () => {
  const skill = { ...baseTool('s', 'development'), resourceType: 'skill' as const }
  assert.equal(displayCategory(skill), 'ai')
  assert.equal(matchesSection(skill, 'research'), false)
  assert.equal(matchesSection(skill, 'skill'), true)
  assert.equal(matchesSection(skill, 'ai'), true)
  assert.equal(
    displayCategory({ ...baseTool('vue', 'development'), resourceType: 'library' }),
    'frameworks',
  )
  assert.equal(displayCategory({ ...baseTool('cursor', 'development'), tags: ['AI 编程'] }), 'ai')
  assert.equal(displayCategory(baseTool('pdf', 'office')), 'productivity')
  assert.equal(displayCategory(baseTool('reader', 'writing')), 'productivity')
  assert.equal(parseSection('constructor'), 'all')
  assert.equal(parseSection('discover_home'), 'all')
  assert.equal(parseSection(null), 'all')
  assert.equal(parseSection('pocket'), 'all')
  assert.equal(parseSection('marketplace'), 'marketplace')
  assert.equal(parseSection('research'), 'research')
})
test('inspiration sites leave design tools and dedicated entries stay out of ordinary results', () => {
  const example = { ...baseTool('d', 'design'), resourceType: 'inspiration' as const }
  assert.equal(matchesSection(example, 'design'), false)
  assert.equal(matchesSection(example, 'all'), true)
  const dedicated = { ...example, placement: 'inspiration_only' as const }
  assert.equal(matchesSection(dedicated, 'all'), false)
  assert.equal(matchesSection(dedicated, 'inspiration'), true)
  assert.equal(matchesSection({ ...dedicated, status: 'inactive' }, 'inspiration'), false)
})
