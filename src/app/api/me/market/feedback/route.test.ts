import assert from 'node:assert/strict'
import { mock, test } from 'node:test'

mock.module('@/server/auth/dal', {
  namedExports: { verifySession: async () => ({ user: { id: 'web' } }) },
})
mock.module('@/server/auth/mobile-user', {
  namedExports: {
    verifyMobileUser: async (request: Request) =>
      request.headers.get('authorization') === 'Bearer valid' ? { user: { id: 'mobile' } } : null,
  },
})
mock.module('@/server/repositories/tool-repo', {
  namedExports: { findToolById: async () => ({ id: 'tool' }) },
})
const save = mock.fn(async (id: string) => [id])
mock.module('@/server/repositories/market-feedback-repo', {
  namedExports: {
    listMarketFeedback: async (id: string) => [id],
    saveMarketFeedback: save,
    getMarketReviewAggregates: async () => ({}),
  },
})
const { GET, POST } = await import('./route')
function request(authorization?: string, post = false) {
  return new Request('https://example.com/api/me/market/feedback', {
    headers: authorization ? { authorization } : {},
    method: post ? 'POST' : 'GET',
    body: post
      ? JSON.stringify({
          toolId: 'tool',
          vote: 'up',
          starRating: 4,
          selectedTags: ['great_result'],
        })
      : undefined,
  })
}

test('评价读取兼容 Cookie，带令牌时只读取移动账号', async () => {
  assert.deepEqual((await (await GET(request())).json()).feedback, ['web'])
  assert.deepEqual((await (await GET(request('Bearer valid'))).json()).feedback, ['mobile'])
  assert.equal((await GET(request('Bearer invalid'))).status, 401)
})

test('移动评价不会在令牌失效时写入网页账号', async () => {
  assert.equal((await POST(request('Bearer invalid', true))).status, 401)
  assert.equal(save.mock.callCount(), 0)
  assert.equal((await POST(request('Bearer valid', true))).status, 200)
  assert.equal(save.mock.calls[0].arguments[0], 'mobile')
})
