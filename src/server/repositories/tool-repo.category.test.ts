import assert from 'node:assert/strict'
import { mock, test } from 'node:test'

let viewer: string | null = 'owner'
const scheduled: (() => Promise<void>)[] = []
const embedded: string[] = []
mock.module('next/server', {
  namedExports: {
    NextResponse: Response,
    after: (task: () => Promise<void>) => scheduled.push(task),
  },
})
mock.module('@/server/auth/dal', {
  namedExports: { verifySession: async () => (viewer ? { user: { id: viewer } } : null) },
})
mock.module('@/server/retrieval/tool-embedding', {
  namedExports: { syncToolEmbedding: async (id: string) => embedded.push(id) },
})
const tool = {
  id: 'demo',
  createdByUserId: 'owner',
  status: 'active',
  placement: 'standard',
  resourceType: 'website',
  name: 'Demo',
  category: 'design',
  description: 'Public tool',
  tags: ['SVG'],
  updatedAt: new Date(5),
}
const updateManyAndReturn = mock.fn(
  async ({
    where,
    data,
  }: {
    where: {
      updatedAt: Date
      id: string
      createdByUserId: string
      status: string
      placement: string
      resourceType: { not: string }
    }
    data: { resourceType: string; updatedAt: Date }
  }) => {
    assert.equal(where.id, tool.id)
    assert.equal(where.status, 'active')
    assert.equal(where.placement, 'standard')
    assert.equal(where.createdByUserId, viewer)
    assert.equal(where.updatedAt.getTime(), 5)
    assert.equal(where.resourceType.not, data.resourceType)
    assert.deepEqual(Object.keys(data).sort(), ['resourceType', 'updatedAt'])
    return [{ ...tool, ...data }]
  },
)
type CurrentTool = Pick<typeof tool, 'placement' | 'updatedAt' | 'resourceType'> & {
  createdByUserId: string | null
}
const findUnique = mock.fn(async (): Promise<CurrentTool | null> => tool)
const index = mock.fn(async (sql: string, id: string, content: string) => {
  assert.match(sql, /ToolIndex/)
  assert.equal(id, tool.id)
  assert.match(content, /Tags: SVG/)
  return 1
})
const tx = { tool: { updateManyAndReturn, findUnique }, $executeRawUnsafe: index }
mock.module('@/server/db/prisma', {
  namedExports: { prisma: { $transaction: (work: (db: typeof tx) => unknown) => work(tx) } },
})
const { PATCH } = await import('@/app/api/market/tools/[toolId]/route')
const valid = { resourceType: 'official', updatedAt: 5 }
function move(body: unknown = valid, origin = 'https://example.com') {
  return PATCH(
    new Request('https://example.com/api/market/tools/demo', {
      method: 'PATCH',
      headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ toolId: 'demo' }) },
  )
}

test('rejects anonymous, cross-origin and malformed category changes before any write', async () => {
  viewer = null
  assert.equal((await move()).status, 401)
  viewer = 'owner'
  assert.equal((await move(valid, 'https://other.example')).status, 403)
  for (const body of [
    { resourceType: 'news' },
    { ...valid, updatedAt: -1 },
    { ...valid, category: 'ai' },
    ...['all', 'mcp', 'library', 'constructor', '__proto__'].map((resourceType) => ({
      ...valid,
      resourceType,
    })),
  ])
    assert.equal((await move(body)).status, 400)
  assert.equal(updateManyAndReturn.mock.callCount(), 0)
})
test('inactive, non-owned, inspiration-only and stale entries never update the index', async () => {
  for (const [row, status] of [
    [null, 404],
    [{ ...tool, createdByUserId: null }, 403],
    [{ ...tool, createdByUserId: 'another' }, 403],
    [{ ...tool, placement: 'inspiration_only' }, 403],
    [{ ...tool, updatedAt: new Date(8) }, 409],
  ] as const) {
    updateManyAndReturn.mock.mockImplementationOnce(async () => [])
    findUnique.mock.mockImplementationOnce(async () => row)
    assert.equal((await move()).status, status)
  }
  assert.equal(index.mock.callCount(), 0)
  assert.equal(scheduled.length, 0)
})
test('same-category move does not reindex; a successful move returns the new version before embedding', async () => {
  updateManyAndReturn.mock.mockImplementationOnce(async () => [])
  const unchanged = await move({ ...valid, resourceType: 'website' })
  assert.deepEqual(await unchanged.json(), { id: 'demo', resourceType: 'website', updatedAt: 5 })
  assert.equal(scheduled.length, 0)
  const response = await move()
  assert.equal(response.status, 200)
  const result = await response.json()
  assert.equal(result.id, 'demo')
  assert.equal(result.resourceType, 'official')
  assert.ok(result.updatedAt > 5)
  assert.equal(index.mock.callCount(), 1)
  assert.match(index.mock.calls[0].arguments[2], /Type: official 官方网站/)
  assert.equal(scheduled.length, 1)
  assert.equal(embedded.length, 0)
  await scheduled[0]()
  assert.deepEqual(embedded, ['demo'])
})
