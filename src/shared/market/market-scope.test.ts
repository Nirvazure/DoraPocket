import assert from 'node:assert/strict'
import test from 'node:test'

import {
  buildActivePocketToolIds,
  filterMarketTools,
  sectionCounts,
  SECTIONS,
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

test('buildActivePocketToolIds includes all saved tools', () => {
  const ids = buildActivePocketToolIds([
    {
      toolId: 'a',
      savedAt: 1,
      lastUsedAt: 1,
      useCount: 0,
    },
    {
      toolId: 'b',
      savedAt: 1,
      lastUsedAt: 1,
      useCount: 0,
    },
  ])
  assert.deepEqual([...ids], ['a', 'b'])
})

test('the drawer has ten flat classes and every active entry counts exactly once', () => {
  const tools: MarketToolCardItem[] = [
    { ...baseTool('skill', 'development'), resourceType: 'skill' },
    { ...baseTool('app', 'ai'), resourceType: 'software', tags: ['AI 编程'] },
    { ...baseTool('web', 'design'), resourceType: 'website' },
    { ...baseTool('site', 'design'), resourceType: 'website', placement: 'inspiration_only' },
    { ...baseTool('site2', 'other'), resourceType: 'inspiration' },
    { ...baseTool('old', 'design'), resourceType: 'inspiration', status: 'inactive' },
  ]
  const counts = sectionCounts(tools)
  assert.equal(Object.keys(SECTIONS).length, 11)
  assert.equal(counts.all, 5)
  assert.equal(counts.inspiration, 2)
  assert.equal(counts.software, 1)
  assert.equal(counts.skill, 1)
  assert.equal(
    Object.values(counts).reduce((n, m) => n + m, 0),
    2 * counts.all,
  )
  assert.equal(matchesSection(tools[3], 'all'), true)
  assert.equal(matchesSection(tools[5], 'inspiration'), false)
})
test('legacy section URLs resolve safely and old type parameters are recognized', () => {
  for (const key of ['constructor', '__proto__', 'discover_home', null, 'pocket', 'research'])
    assert.equal(parseSection(key), 'all')
  assert.equal(parseSection('all', 'mcp'), 'skill')
  assert.equal(parseSection('productivity', 'software'), 'software')
  assert.equal(parseSection('ai'), 'skill')
  assert.equal(parseSection('learning'), 'documentation')
  assert.equal(parseSection('frameworks'), 'github')
  assert.equal(parseSection('news'), 'news')
  assert.equal(parseSection('marketplace'), 'marketplace')
})
test('search respects the selected class and adds projected labels and tags without duplicate results', () => {
  const web = { ...baseTool('web', 'ai'), resourceType: 'website' as const, tags: ['长文阅读'] }
  const app = {
    ...baseTool('app', 'office'),
    resourceType: 'software' as const,
    tags: ['长文阅读'],
  }
  const tools = [web, app]
  assert.deepEqual(filterMarketTools(tools, 'all', '长文', [app]), [app, web])
  assert.deepEqual(filterMarketTools(tools, 'website', '长文', [app]), [web])
  assert.deepEqual(filterMarketTools(tools, 'all', '在线工具', [app]), [web])
  assert.deepEqual(filterMarketTools(tools, 'software', '', []), [app])
})
