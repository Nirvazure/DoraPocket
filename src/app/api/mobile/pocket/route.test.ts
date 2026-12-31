import { mock, test } from 'node:test'
import assert from 'node:assert/strict'

const remove = mock.fn(
  async (input: { where: { userId: string; OR: Record<string, unknown>[]; tool: unknown } }) =>
    input,
)
const add = mock.fn(async () => [{ toolId: 'public' }])
const count = mock.fn(async () => ({ count: 1 }))
const tx = {
  tool: { findMany: async () => [{ id: 'public' }] },
  pocketItem: { createManyAndReturn: add, deleteMany: remove, findMany: async () => [] },
  toolActivity: { createMany: async () => ({ count: 1 }), updateMany: count },
}
mock.module('@/server/db/prisma', {
  namedExports: { prisma: { $transaction: (fn: (value: typeof tx) => unknown) => fn(tx) } },
})
mock.module('@/server/auth/mobile-user', {
  namedExports: {
    verifyMobileUser: async (r: Request) =>
      r.headers.get('authorization') === 'Bearer valid'
        ? { user: { id: 'owner' }, subject: 'account' }
        : null,
  },
})
mock.module('@/server/repositories/library-repo', {
  namedExports: {
    listLibrary: async (userId: string, options: unknown, db: unknown) => {
      assert.equal(userId, 'owner')
      assert.equal(db, tx)
      return { items: [{ id: 'private', toolId: null }], folders: [] }
    },
  },
})
const { POST } = await import('./route')
const request = (body: unknown, token = 'valid') =>
  POST(
    new Request('https://example.com/api/mobile/pocket', {
      method: 'POST',
      headers: { authorization: 'Bearer ' + token },
      body: JSON.stringify(body),
    }),
  )
test('移动同步拒绝无效令牌和无版本删除', async () => {
  assert.equal((await request({ add: [], remove: [] }, 'expired')).status, 401)
  assert.equal((await request({ version: 2, add: [], remove: ['a'] })).status, 400)
  assert.equal(remove.mock.callCount(), 0)
})
test('新版快照含私人收藏并以同一用户、收藏 ID、工具 ID 和时间执行条件删除', async () => {
  const response = await request({
    version: 2,
    add: ['public', 'offline'],
    remove: [{ id: 'x', itemId: 'r', updatedAt: 5 }],
  })
  assert.equal(response.status, 200)
  const data = await response.json()
  assert.equal(data.profile.subject, 'account')
  assert.equal(data.library.items[0].id, 'private')
  assert.deepEqual(data.unavailable, ['offline'])
  assert.equal(count.mock.callCount(), 1)
  const { where } = remove.mock.calls[0].arguments[0]
  assert.equal(where.userId, 'owner')
  assert.deepEqual(where.OR, [{ id: 'r', toolId: 'x', updatedAt: new Date(5) }])
  assert.ok(where.tool)
})
test('旧版客户端只接收公开列表，不能删除带备注和评分的收藏', async () => {
  const data = await (await request({ add: [], remove: ['x'] })).json()
  assert.equal(data.library, undefined)
  assert.deepEqual(data.tools, [])
  const filter = remove.mock.calls.at(-1)?.arguments[0].where.OR[0]
  assert.equal(filter?.personalNote, '')
  assert.equal(filter?.personalRating, null)
  assert.equal(filter?.folderId, null)
})
