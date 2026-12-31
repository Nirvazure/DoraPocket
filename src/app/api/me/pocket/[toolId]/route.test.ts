import assert from 'node:assert/strict'
import { mock, test } from 'node:test'
import { NextRequest } from 'next/server'

let viewer: string | null = null
const remove = mock.fn<(args: unknown) => Promise<{ count: number }>>(async () => ({ count: 0 }))
const findFirst = mock.fn<(args: unknown) => Promise<{ id: string } | null>>(async () => ({
  id: 'pocket-id',
}))
mock.module('@/server/auth/dal', {
  namedExports: { verifySession: async () => (viewer ? { user: { id: viewer } } : null) },
})
mock.module('@/server/db/prisma', {
  namedExports: {
    prisma: { pocketItem: { deleteMany: remove, findMany: async () => [], findFirst } },
  },
})
const { DELETE } = await import('./route')
function action() {
  return DELETE(new NextRequest('https://example.com/api/me/pocket/abc', { method: 'DELETE' }), {
    params: Promise.resolve({ toolId: 'abc' }),
  })
}
test('匿名用户不能删除收藏', async () => {
  viewer = null
  assert.equal((await action()).status, 401)
  assert.equal(remove.mock.callCount(), 0)
})
test('本人已公开的工具受写入条件保护，取消收藏前需先取消公开', async () => {
  viewer = 'owner'
  const response = await action()
  assert.equal(response.status, 409)
  assert.match((await response.json()).message, /先取消公开/)
  assert.deepEqual(remove.mock.calls[0].arguments[0], {
    where: {
      userId: 'owner',
      toolId: 'abc',
      NOT: { tool: { status: 'active', createdByUserId: 'owner' } },
    },
  })
  assert.deepEqual(findFirst.mock.calls[0].arguments[0], {
    where: { userId: 'owner', toolId: 'abc', tool: { status: 'active', createdByUserId: 'owner' } },
    select: { id: true },
  })
})
test('其他用户取消收藏和重复取消都返回最新口袋', async () => {
  viewer = 'viewer'
  remove.mock.mockImplementationOnce(async () => ({ count: 1 }))
  assert.deepEqual(await (await action()).json(), [])
  findFirst.mock.mockImplementationOnce(async () => null)
  assert.deepEqual(await (await action()).json(), [])
})
