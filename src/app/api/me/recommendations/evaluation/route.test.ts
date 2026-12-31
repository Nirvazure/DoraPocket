import { mock, test } from 'node:test'
import assert from 'node:assert/strict'
import { NextRequest } from 'next/server'

const save = mock.fn(async (query: { create: object }) => query.create)
const update = mock.fn(async () => ({}))
mock.module('@/server/db/prisma', {
  namedExports: {
    prisma: {
      recommendationSession: {
        findFirst: async ({ where }: { where: { id: string; userId: string } }) =>
          where.id === 'own' && where.userId === 'app'
            ? { openedToolId: 'a', savedToolId: 'a' }
            : null,
        update,
      },
      recommendationEvaluation: { upsert: save },
    },
  },
})
mock.module('@/server/auth/mobile-user', {
  namedExports: {
    verifyMobileUser: async (request: Request) =>
      request.headers.get('authorization') === 'Bearer valid' ? { user: { id: 'app' } } : null,
  },
})
mock.module('@/server/auth/dal', {
  namedExports: { verifySession: async () => ({ user: { id: 'browser' } }) },
})
const { POST } = await import('./route')
function evaluate(recommendationSessionId: string, token = 'valid') {
  return POST(
    new NextRequest('http://localhost/api/me/recommendations/evaluation', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token },
      body: JSON.stringify({ recommendationSessionId, outcome: 'helpful', selectedToolId: 'a' }),
    }),
  )
}
test('移动评价只能关联本人会话，并保留打开和收藏记录', async () => {
  assert.equal((await evaluate('own', 'expired')).status, 401)
  assert.equal((await evaluate('other')).status, 404)
  assert.equal(save.mock.callCount(), 0)
  assert.equal(update.mock.callCount(), 0)
  const res = await evaluate('own')
  assert.equal(res.status, 200)
  const { evaluation } = await res.json()
  assert.equal(evaluation.userId, 'app')
  assert.equal(evaluation.opened, true)
  assert.equal(evaluation.saved, true)
  assert.equal(update.mock.callCount(), 1)
})
