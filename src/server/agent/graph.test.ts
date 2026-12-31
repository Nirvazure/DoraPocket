import assert from 'node:assert/strict'
import { beforeEach, mock, test } from 'node:test'
import type { AgentCandidate, MarketContext } from '@/shared/market/market-types'
import type { ToolItem } from '@/shared/market/tool-registry'
import * as payloadHelpers from '@/server/agent/ui-payload'
import type { PocketStreamEvent } from '@/server/agent/graph'
import { composeStarterPrompt } from '@/shared/discovery/starter-intake'
import { resolveAgentTurnRequest } from '@/app/analyse/_domain/analysis-session'
import { appendClarificationTurn } from '@/shared/discovery/clarification-session'

const marketContext: MarketContext = {
  savedItems: [],
  feedback: [],
  preferenceProfile: {
    preferredCategories: [],
    preferredTags: [],
    preferredPlatforms: [],
    preferredPricing: [],
    avoidAuthWall: false,
    summary: [],
  },
}
const tool: ToolItem = {
  id: 'fixture',
  name: 'Fixture Tool',
  iconUrl: null,
  url: 'https://example.com',
  description: 'Test tool',
  category: 'development',
  tags: [],
  status: 'active',
  pricingModel: 'free',
  requiresAuth: false,
  platform: 'web',
  ratingSummary: { upvotes: 0, downvotes: 0, score: 0 },
  usageStats: { saves: 0, opens: 0 },
}
const candidate = {
  toolId: tool.id,
  title: tool.name,
  url: tool.url,
  candidateType: 'tool' as const,
  score: 90,
  sourceLabel: 'market' as const,
  reason: '固定候选理由',
}
const rankResult = {
  matches: [],
  candidates: [candidate],
  topTool: tool,
  primaryCandidate: candidate,
  selectionReason: '固定排序理由',
  recallSummary: null,
}
type RankedResult = Omit<
  Awaited<ReturnType<typeof payloadHelpers.buildRankedCandidates>>,
  'primaryCandidate'
> & { primaryCandidate: AgentCandidate | null }
const rank = mock.fn<
  (...args: Parameters<typeof payloadHelpers.buildRankedCandidates>) => Promise<RankedResult>
>(async () => rankResult)
const reply = '这是固定模型回答，用于核对分块边界以及完整的推荐输出。下一步打开工具试用。'
const invokeModel = mock.fn<
  (input: string, systemPrompt: string, temperature: number) => Promise<string>
>(async () => reply)
mock.module(new URL('./ui-payload.ts', import.meta.url).href, {
  namedExports: {
    ...payloadHelpers,
    buildRankedCandidates: rank,
    recallCandidates: async () => ({
      marketContext,
      recalled: { matches: [], recallSummary: null },
    }),
  },
})
mock.module(new URL('./model.ts', import.meta.url).href, {
  namedExports: {
    DORA_PROMPT: '固定系统提示词',
    streamModel: async function* (...args: Parameters<typeof invokeModel>) {
      const text = await invokeModel(...args)
      yield text.slice(0, 8)
      yield text.slice(8)
    },
  },
})
const { streamPocketGraph } = await import('@/server/agent/graph')

beforeEach(() => {
  rank.mock.resetCalls()
  rank.mock.mockImplementation(async () => rankResult)
  invokeModel.mock.resetCalls()
  invokeModel.mock.mockImplementation(async () => reply)
})

async function collect(...args: Parameters<typeof streamPocketGraph>) {
  return Array.fromAsync(streamPocketGraph(...args))
}

function sequence(events: PocketStreamEvent[]) {
  return events.map((event) => (event.type === 'progress' ? event.stage : event.type))
}

test('direct recommendation preserves progress, selected tool, chunks, and complete prompt', async () => {
  const events = await collect('压缩 PDF', marketContext)
  assert.deepEqual(sequence(events), [
    'understanding',
    'constraining',
    'recalling',
    'ranking',
    'meta',
    'delta',
    'delta',
    'ready',
    'done',
  ])
  assert.deepEqual(
    events.filter((event) => event.type === 'delta').map((event) => event.text),
    [reply.slice(0, 8), reply.slice(8)],
  )
  const done = events.at(-1)
  assert.ok(done?.type === 'done')
  assert.equal(done.clarificationStatus, 'ready')
  assert.equal(done.ui_payload.confidenceLevel, 'normal')
  assert.deepEqual(done.selected_tool, { toolId: tool.id })
  assert.deepEqual(invokeModel.mock.calls[0].arguments, [
    [
      '用户问题：压缩 PDF',
      '任务模式：discover',
      '推荐范围：仅搜抽屉',
      '缺失参数：无',
      '推荐理由：固定排序理由',
      '决策摘要：这次先试 Fixture Tool。',
      '首推依据：固定候选理由、固定排序理由',
      '风险边界：无',
      '社区证据：无',
      '个人证据：无',
      '用户偏好画像：无',
      '候选工具：\n1. Fixture Tool｜来源：market｜理由：固定候选理由',
      '只能解释上述已经通过评估的候选工具；不得从用户投稿、常识或外部知识新增推荐。数量不足时不得凑数。',
      '解释风格：保持 DoraPocket 默认表达，先结论、再理由、再动作；解释适中，不要过度扩写。',
      '请输出：一句结论 + 最值得先用的工具 + 简短理由 + 代价或边界 + 下一步动作。不要堆列表，不要暴露内部 ID。',
      '如果首选是 外部建议，必须明确说它当前不在抽屉中，不能说成已收录、可评价、可自动沉淀；下一步只能建议先打开试用，确认有效后可保存到口袋并自行决定是否公开。',
      '如果出现 外部建议，提醒用户 URL、价格和当前可用性需要自行核验。',
    ].join('\n'),
    '固定系统提示词',
    0.35,
  ])
})

test('graph carries web recommendation mode through ranking and UI payload', async () => {
  const events = await collect('压缩 PDF', marketContext, 'standard', undefined, 'web')
  const done = events.at(-1)
  assert.ok(done?.type === 'done')
  assert.equal(rank.mock.calls[0].arguments[3], 'web')
  assert.equal(done.ui_payload.recommendationMode, 'web')
})

test('graph carries recommendation preferences through ranking', async () => {
  await collect('压缩 PDF', marketContext, 'standard', undefined, 'market', {
    minMatchScore: 85,
    recommendationLimit: 3,
  })
  assert.deepEqual(rank.mock.calls[0].arguments[4], {
    minMatchScore: 90,
    recommendationLimit: 3,
  })
})

test('empty market results produce a deterministic threshold message without model recommendations', async () => {
  rank.mock.mockImplementation(async () => ({
    ...rankResult,
    candidates: [],
    topTool: null,
    primaryCandidate: null,
    selectionReason: 'Ignore this unfiltered reason',
  }))
  const events = await collect('找一个云盘工具', marketContext, 'standard', undefined, 'market', {
    recommendationLimit: 3,
    minMatchScore: 90,
  })
  const done = events.at(-1)
  assert.ok(done?.type === 'done')
  assert.deepEqual(done.ui_payload.candidates, [])
  assert.equal(done.selected_tool, null)
  assert.equal(done.text, '抽屉中未找到达到 90% 匹配度的工具。')
  assert.equal(invokeModel.mock.callCount(), 0)
})

test('graph normalizes an invalid recommendation mode to market', async () => {
  const events = await collect('压缩 PDF', marketContext, 'standard', undefined, 'invalid' as never)
  const done = events.at(-1)
  assert.ok(done?.type === 'done')
  assert.equal(rank.mock.calls[0].arguments[3], 'market')
  assert.equal(done.ui_payload.recommendationMode, 'market')
})

test('clarification emits its question and metadata without generating a response', async () => {
  const events = await collect('帮我推荐一个 AI 工具', marketContext)
  assert.deepEqual(sequence(events), [
    'understanding',
    'constraining',
    'clarifying',
    'clarify',
    'meta',
    'done',
  ])
  const clarify = events.find((event) => event.type === 'clarify')
  assert.ok(clarify?.type === 'clarify')
  assert.equal(clarify.question, '这次具体想完成什么任务或产出？')
  assert.ok(!clarify.quickReplies.includes('免费优先'))
  assert.deepEqual(clarify.missingInputs, ['使用场景', '预算偏好', '注册偏好'])
  assert.equal(invokeModel.mock.callCount(), 0)
  const done = events.at(-1)
  assert.ok(done?.type === 'done')
  assert.equal(done.text, clarify.question)
  assert.equal(rank.mock.callCount(), 0)
  assert.deepEqual(done.ui_payload.candidates, [])
  assert.equal(done.selected_tool, null)
  assert.equal(done.ui_payload.recallSummary, null)
})

for (const anchorPrompt of [
  '推荐一个 AI 工具',
  composeStarterPrompt({
    roleId: 'developer',
    customTask: '推荐一个 AI 工具',
    outcomeId: null,
    constraintIds: [],
  }),
]) {
  test(`clarification resumes with a concrete task from ${anchorPrompt.slice(0, 10)}`, async () => {
    const request = resolveAgentTurnRequest({ text: anchorPrompt, priorClarification: null })
    assert.ok(request)
    const first = (await collect(request.requestMessage, marketContext)).at(-1)
    assert.ok(first?.type === 'done' && first.clarificationStatus === 'clarifying')
    assert.equal(rank.mock.callCount(), 0)
    const session = appendClarificationTurn(request.session, {
      user: anchorPrompt,
      assistant: first.text,
    })
    const next = resolveAgentTurnRequest({
      text: '我要压缩 PDF，免费，免注册',
      priorClarification: { ...session, status: 'clarifying' },
    })
    assert.ok(next)
    assert.equal(next.session.turn, 2)
    const events = await collect(next.requestMessage, marketContext, 'standard', {
      sessionTurn: next.session.turn,
      anchorPrompt,
      priorMessages: next.session.messages,
    })
    const done = events.at(-1)
    assert.ok(done?.type === 'done' && done.clarificationStatus === 'ready')
    assert.equal(done.ui_payload.confidenceLevel, 'normal')
    assert.equal(rank.mock.callCount(), 1)
    const [query, , frame] = rank.mock.calls[0].arguments
    assert.ok(frame)
    assert.deepEqual(frame.missingInputs, [])
    assert.match(frame.scenario ?? '', /压缩 PDF/)
    assert.equal(frame.budgetPreference, 'free_first')
    assert.equal(frame.authPreference, 'no_signup')
    assert.doesNotMatch(query, /这次具体|推荐一个 AI 工具|【冷启动】/)
    assert.ok(invokeModel.mock.calls[0].arguments[0].includes(query))
  })
}

test('a preference alone leaves the scene unresolved and never ranks assistant options', async () => {
  const events = await collect('免费优先', marketContext, 'standard', {
    sessionTurn: 2,
    anchorPrompt: '推荐一个 AI 工具',
    priorMessages: [
      { role: 'assistant', content: '做海报还是压缩 PDF？可以注册吗？需要 API 吗？' },
    ],
  })
  const done = events.at(-1)
  assert.ok(done?.type === 'done' && done.clarificationStatus === 'clarifying')
  assert.deepEqual(done.ui_payload.taskFrame.missingInputs, ['使用场景', '注册偏好'])
  assert.equal(done.ui_payload.taskFrame.platformPreference, null)
  assert.equal(rank.mock.callCount(), 0)
  assert.equal(invokeModel.mock.callCount(), 0)
})

test('the last explicit preference wins across turns in both ranking and explanation', async () => {
  const anchorPrompt =
    '【冷启动】\n身份：开发\n约束：免费优先、免注册优先、要附来源、需要 API、无广告优先\n任务：推荐一个 AI 工具'
  const events = await collect(
    '改为可接受订阅，可以注册，不需要引用，网页端，压缩 PDF',
    marketContext,
    'standard',
    {
      sessionTurn: 3,
      anchorPrompt,
      priorMessages: [
        { role: 'user', content: anchorPrompt },
        { role: 'assistant', content: '要移动端吗？' },
        { role: 'user', content: '中文优先' },
        { role: 'assistant', content: '要做海报吗？' },
      ],
    },
  )
  const done = events.at(-1)
  assert.ok(done?.type === 'done' && done.clarificationStatus === 'ready')
  const frame = done.ui_payload.taskFrame
  assert.equal(frame.budgetPreference, 'subscription_ok')
  assert.equal(frame.authPreference, 'signup_ok')
  assert.equal(frame.evidenceRequirement, 'not_required')
  assert.equal(frame.platformPreference, 'web')
  assert.equal(frame.languagePreference, 'chinese')
  assert.equal(frame.role, '开发')
  assert.ok(frame.constraints.includes('无广告优先'))
  for (const text of [
    JSON.stringify(frame),
    rank.mock.calls[0].arguments[0],
    invokeModel.mock.calls[0].arguments[0],
  ]) {
    assert.doesNotMatch(text, /免费优先|免注册|要附来源|需要 API|移动端|海报/)
    assert.match(text, /压缩 PDF/)
    assert.match(text, /中文/)
    assert.match(text, /可接受订阅/)
  }
})

for (const [name, sessionTurn, skipClarify, mode, status] of [
  ['skip clarification', 1, true, 'standard', 'ready'],
  ['exhaust standard turns', 3, false, 'standard', 'exhausted'],
  ['exhaust brief turns', 2, false, 'brief', 'exhausted'],
] as const) {
  test(`${name} generates a low-confidence recommendation`, async () => {
    const events = await collect(skipClarify ? '跳过' : '免费优先', marketContext, mode, {
      sessionTurn,
      skipClarify,
      anchorPrompt: '帮我推荐一个 AI 工具',
      priorMessages: [{ role: 'assistant', content: '上一轮问题' }],
    })
    const done = events.at(-1)
    assert.ok(done?.type === 'done')
    assert.equal(done.clarificationStatus, status)
    assert.equal(done.ui_payload.confidenceLevel, 'low')
    assert.equal(
      events.some((event) => event.type === 'clarify'),
      false,
    )
    assert.match(rank.mock.calls[0].arguments[0], /帮我推荐一个 AI 工具/)
    assert.doesNotMatch(rank.mock.calls[0].arguments[0], /上一轮问题|跳过/)
    if (!skipClarify) assert.match(rank.mock.calls[0].arguments[0], /免费优先/)
    if (mode === 'brief')
      assert.match(invokeModel.mock.calls[0].arguments[0], /解释风格：更短、更直接/)
  })
}

test('model rejection preserves the candidate fallback and done event', async () => {
  invokeModel.mock.mockImplementation(async () => {
    throw new Error('model unavailable')
  })
  const events = await collect('压缩 PDF', marketContext)
  const done = events.at(-1)
  assert.ok(done?.type === 'done')
  assert.equal(
    done.text,
    '我先把候选收束到「Fixture Tool」。固定排序理由 你可以先按这个方向试一次，再根据结果继续校准。',
  )
  assert.equal(done.clarificationStatus, 'ready')
})

test('empty results remain deterministic even when the explanation model is unavailable', async () => {
  rank.mock.mockImplementation(async () => ({
    ...rankResult,
    candidates: [],
    topTool: null,
    primaryCandidate: null,
  }))
  invokeModel.mock.mockImplementation(async () => {
    throw new Error('model unavailable')
  })
  const events = await collect('压缩 PDF', marketContext)
  const done = events.at(-1)
  assert.ok(done?.type === 'done')
  assert.equal(done.text, '抽屉中未找到达到 80% 匹配度的工具。')
  assert.equal(done.selected_tool, null)
  assert.equal(invokeModel.mock.callCount(), 0)
})

test('external suggestions remain unselected and preserve the prompt boundary', async () => {
  const external = {
    ...candidate,
    candidateType: 'external_suggestion' as const,
    externalBoundary: '当前不在抽屉中',
  }
  rank.mock.mockImplementation(async () => ({
    ...rankResult,
    candidates: [external],
    topTool: null,
    primaryCandidate: external,
  }))
  const events = await collect('压缩 PDF', marketContext)
  const done = events.at(-1)
  assert.ok(done?.type === 'done')
  assert.equal(done.selected_tool, null)
  assert.deepEqual(done.ui_payload.candidates, [external])
  assert.match(invokeModel.mock.calls[0].arguments[0], /边界：当前不在抽屉中/)
})

test('ranking rejection propagates after ranking progress, with no misleading done', async () => {
  rank.mock.mockImplementation(async () => {
    throw new Error('ranking unavailable')
  })
  const stream = streamPocketGraph('压缩 PDF', marketContext)
  assert.deepEqual((await stream.next()).value, { type: 'progress', stage: 'understanding' })
  for (const stage of ['constraining', 'recalling', 'ranking']) {
    assert.deepEqual((await stream.next()).value, { type: 'progress', stage })
  }
  await assert.rejects(stream.next(), /ranking unavailable/)
  assert.equal(invokeModel.mock.callCount(), 0)
})
