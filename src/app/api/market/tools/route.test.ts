import assert from 'node:assert/strict'
import { mock, test } from 'node:test'

const calls: unknown[] = []
const searches: unknown[] = []
mock.module('@/server/auth/dal', { namedExports: { getCurrentUserOrNull: async () => null } })
mock.module('@/server/db/extensions', {
  namedExports: { getExtensionSchema: async () => 'extensions' },
})
mock.module('@/server/db/prisma', {
  namedExports: {
    prisma: {
      tool: {
        findMany: async ({ where }: { where: unknown }) => {
          calls.push(where)
          return []
        },
      },
      $queryRawUnsafe: async (_sql: string, ...args: unknown[]) => {
        searches.push(args[4])
        return [{ id: 'tool' }]
      },
    },
  },
})
const { GET } = await import('./route')
const load = (params: string) => GET(new Request('https://example.com/api/market/tools?' + params))

test('drawer loads all active tools in one read without widening the default or legacy inspiration scope', async () => {
  for (const placement of ['all', 'standard', 'unknown', 'inspiration']) {
    assert.equal((await load('placement=' + placement)).status, 200)
  }
  assert.deepEqual(calls, [
    { status: 'active' },
    { status: 'active', placement: 'standard' },
    { status: 'active', placement: 'standard' },
    { status: 'active', OR: [{ placement: 'inspiration_only' }, { resourceType: 'inspiration' }] },
  ])
})
test('drawer text search and result hydration use the same visibility scope', async () => {
  assert.equal((await load('placement=all&q=图')).status, 200)
  assert.deepEqual(searches, ['all'])
  assert.deepEqual(calls.at(-1), { status: 'active', id: { in: ['tool'] } })
})
