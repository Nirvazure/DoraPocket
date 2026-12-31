import assert from 'node:assert/strict'
import { mock, test } from 'node:test'
import { askQwen } from '@/lib/client/llm'

const load = mock.fn(async () => {
  throw new Error('unexpected catalog read')
})
mock.module('@/server/agent/model', {
  namedExports: {
    DORA_PROMPT: 'test',
    streamModel: async function* () {
      throw new Error('unexpected model call')
    },
  },
})
const verifySession = mock.fn(async () => null)
const verifyMobileUser = mock.fn(async () => null)
mock.module('@/server/auth/mobile-user', { namedExports: { verifyMobileUser } })
mock.module('@/server/repositories/user-settings-repo', {
  namedExports: { getUserSettings: async () => ({ explanationMode: 'brief' }) },
})
mock.module('@/server/auth/dal', { namedExports: { verifySession } })
mock.module('@/server/market/context', { namedExports: { loadRecommendationMarket: load } })
mock.module('@/server/repositories/recommendation-session-repo', {
  namedExports: {
    createRecommendationSession: async () => {
      throw new Error('unexpected write')
    },
  },
})
const { POST } = await import('./route')
const make = (message: string) =>
  new Request('http://localhost/api/chat', { method: 'POST', body: JSON.stringify({ message }) })

test('移动端令牌无效时不得退回到浏览器账号或匿名推荐', async () => {
  const request = make('找一个工具')
  request.headers.set('Authorization', 'Bearer expired')
  assert.equal((await POST(request)).status, 401)
  assert.equal(verifyMobileUser.mock.callCount(), 1)
  assert.equal(verifySession.mock.callCount(), 0)
})

test('chat accepts just a message and streams clarification without extra catalog or model calls', async (t) => {
  assert.equal((await POST(make('  '))).status, 400)
  const result = await POST(make('推荐一个 AI 工具'))
  assert.equal(result.status, 200)
  assert.match(result.headers.get('server-timing') ?? '', /auth;dur=/)
  t.mock.method(globalThis, 'fetch', async () => result)
  const progress: string[] = []
  const reply = await askQwen('推荐一个 AI 工具', { onProgress: (s) => progress.push(s) })
  assert.deepEqual(progress, ['understanding', 'constraining', 'clarifying'])
  assert.equal(reply.clarificationStatus, 'clarifying')
  assert.equal(load.mock.callCount(), 0)
})

test('an interrupted response cannot be mistaken for an empty recommendation', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response(''))
  await assert.rejects(askQwen('aborted'), /中断/)
})

test('认证异常不向浏览器泄露内部细节', async (t) => {
  t.mock.method(console, 'error', () => {})
  verifySession.mock.mockImplementationOnce(async () => {
    throw new Error('sensitive connection detail')
  })
  const response = await POST(make('生成演示文稿'))
  assert.equal(response.status, 500)
  assert.doesNotMatch(await response.text(), /sensitive connection detail/)
})
