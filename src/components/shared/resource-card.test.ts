import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MarketToolCard } from '@/app/market/_components/market-tool-card'
import type { MarketToolCardItem } from '@/shared/market/market-scope'

const tool: MarketToolCardItem = {
  id: 'one',
  name: 'Demo',
  url: 'https://example.com',
  description: '快速生成可交互的应用',
  tags: ['多模态', '多模态', '中文问答', '阅读', '第四个标签'],
  iconUrl: null,
  category: 'ai',
  resourceType: 'website',
  status: 'active',
  platform: 'web',
  pricingModel: 'unknown',
  requiresAuth: null,
  reviewAggregate: null,
  ratingSummary: { upvotes: 0, downvotes: 0, score: 0 },
  usageStats: { opens: 0, saves: 0 },
}
const noop = () => {}
const render = (overrides: Partial<MarketToolCardItem> = {}) =>
  renderToStaticMarkup(
    createElement(MarketToolCard, {
      tool: { ...tool, ...overrides },
      isSaved: false,
      onOpenTool: noop,
      onReviewTool: noop,
      onSaveTool: noop,
      onRemoveTool: noop,
    }),
  )

test('抽屉使用可聚焦的整卡链接，标签紧跟标题，未知信息不占位', () => {
  const html = render()
  assert.match(html, /href="https:\/\/example.com\/?"/)
  assert.match(html, /aria-label="打开 Demo"/)
  assert.match(html, /aria-label="添加收藏 Demo"/)
  assert.match(html, /aria-label="Demo 更多操作"/)
  assert.match(html, /Demo<.*多模态.*中文问答.*阅读.*快速生成/)
  assert.equal(html.match(/多模态/g)?.length, 1)
  assert.doesNotMatch(html, /第四个标签|>评分<|>打开<|网站应用|>example.com<|>未知</)
})
test('已知仓库提供独立入口，真实评分可见，卡片不展示价格和登录要求', () => {
  const html = render({
    url: 'https://github.com/example/project',
    pricingModel: 'free',
    reviewAggregate: {
      toolId: 'one',
      averageStar: 4.8,
      reviewCount: 5,
      upvoteCount: 4,
      downvoteCount: 1,
      topTags: [],
      currentUserReview: null,
    },
  })
  assert.match(html, /aria-label="Demo 的 GitHub 仓库"/)
  assert.match(html, /github.com.png/)
  assert.match(html, /4.8/)
  assert.doesNotMatch(html, /免费/)
  for (const pricingModel of ['free', 'freemium', 'paid', 'subscription'] as const) {
    const card = render({ pricingModel, requiresAuth: true })
    assert.doesNotMatch(card, /免费|付费|订阅制|需登录/)
  }
})
test('无标签的历史收藏仍能展示标题和描述，非安全链接不提供外链', () => {
  const html = render({ url: 'javascript:alert(1)', tags: [] })
  assert.match(html, /Demo/)
  assert.match(html, /快速生成/)
  assert.doesNotMatch(html, /href=|javascript:|暂无标签/)
})
