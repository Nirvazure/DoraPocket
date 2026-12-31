import assert from 'node:assert/strict'
import { mock, test } from 'node:test'

let viewer: string | null = null
let owner: string | null = 'creator'
let active = true
const updateMany = mock.fn(
  async (args: {
    where: { id: string; createdByUserId: string; status: string }
    data: { status: string }
  }) => {
    assert.deepEqual(args.data, { status: 'inactive' })
    assert.deepEqual(args.where, { id: 'demo', createdByUserId: viewer, status: 'active' })
    if (!active || !owner || owner !== args.where.createdByUserId) return { count: 0 }
    active = false
    return { count: 1 }
  },
)
mock.module('@/server/auth/dal', {
  namedExports: { verifySession: async () => (viewer ? { user: { id: viewer } } : null) },
})
mock.module('@/server/db/prisma', {
  namedExports: {
    prisma: {
      $transaction: async (work: (tx: unknown) => unknown) =>
        work({
          tool: { updateMany },
          pocketItem: {
            createMany: async (args: unknown) => {
              assert.deepEqual(args, {
                data: [{ userId: 'creator', toolId: 'demo' }],
                skipDuplicates: true,
              })
            },
          },
        }),
      tool: {
        updateMany,
        findUnique: async ({ where }: { where: Record<string, unknown> }) => {
          assert.deepEqual(where, { id: 'demo', status: 'active' })
          return active ? { id: 'demo' } : null
        },
      },
    },
  },
})

mock.module('@/server/repositories/pocket-repo', {
  namedExports: {
    listPocketItems: async () => [],
    saveToolToPocket: async () => assert.fail('inactive tool cannot be saved'),
    markToolUsed: async () => assert.fail('inactive tool cannot record opens'),
  },
})
mock.module('@/server/repositories/market-feedback-repo', {
  namedExports: {
    getMarketReviewAggregates: async () => ({}),
    listMarketFeedback: async () => [],
    saveMarketFeedback: async () => assert.fail('inactive tool cannot be reviewed'),
  },
})

const { NextRequest } = await import('next/server')
const { POST: save } = await import('@/app/api/me/pocket/route')
const { POST: feedback } = await import('@/app/api/me/market/feedback/route')
const { POST: open } = await import('@/app/api/me/pocket/[toolId]/used/route')
const { DELETE } = await import('@/app/api/market/tools/[toolId]/route')
function unlist(origin = 'https://example.com') {
  const request = new Request('https://example.com/api/market/tools/demo', {
    method: 'DELETE',
    headers: { origin },
  })
  return DELETE(request, { params: Promise.resolve({ toolId: 'demo' }) })
}

test('unauthenticated and cross-site DELETE requests never reach the database', async () => {
  const before = updateMany.mock.callCount()
  viewer = null
  assert.equal((await unlist()).status, 401)
  viewer = 'creator'
  assert.equal((await unlist('https://other.example')).status, 403)
  assert.equal(updateMany.mock.callCount(), before)
})

test('non-creators cannot unlist active tools, including unowned imports', async () => {
  active = true
  viewer = 'someone-else'
  owner = 'creator'
  assert.equal((await unlist()).status, 403)
  owner = null
  assert.equal((await unlist()).status, 403)
  assert.equal(active, true)
})

test('creator DELETE only changes status, preserves related rows and returns 404 on retry', async () => {
  active = true
  viewer = 'creator'
  owner = 'creator'
  const response = await unlist()
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { id: 'demo' })
  assert.equal(active, false)
  assert.equal((await unlist()).status, 404)
})

test('inactive tools reject new saves, feedback and opening activity', async () => {
  viewer = 'visitor'
  active = false
  const request = () =>
    new NextRequest('https://example.com/api/me/pocket', {
      method: 'POST',
      body: JSON.stringify({ toolId: 'demo', vote: 'up', starRating: 4, selectedTags: [] }),
    })
  assert.equal((await save(request())).status, 404)
  assert.equal((await feedback(request())).status, 404)
  assert.equal((await open(request(), { params: Promise.resolve({ toolId: 'demo' }) })).status, 404)
})
