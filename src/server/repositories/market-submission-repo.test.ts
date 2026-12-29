import assert from 'node:assert/strict'
import { beforeEach, mock, test } from 'node:test'

const input = { name: 'Example', url: 'https://example.com/', description: 'A tool', tags: ['ai'] }
const existing = {
  ...input,
  name: 'Original',
  id: 'legacy',
  category: 'search',
  pricingModel: 'paid',
  createdByUserId: 'original',
}
const createMany = mock.fn(async () => ({ count: 1 }))
const findFirst = mock.fn(async (): Promise<typeof existing | null> => null)
const index = mock.fn(async () => 1)
const create = mock.fn(async ({ data }: { data: Record<string, unknown> }) => data)
const update = mock.fn(async ({ data }: { data: Record<string, unknown> }) => ({
  ...existing,
  ...data,
}))
const claim = mock.fn(async () => ({ count: 1 }))
const tx = {
  tool: { findFirst, createMany, update },
  $executeRawUnsafe: index,
  marketSubmission: {
    create,
    findUnique: async () => ({ ...input, id: 'request', status: 'review', toolId: existing.id }),
    updateMany: claim,
  },
}
mock.module('@/server/db/prisma', {
  namedExports: {
    prisma: {
      $transaction: (work: (db: typeof tx) => unknown) => work(tx),
      marketSubmission: { findMany: async () => [] },
    },
  },
})
const { createMarketSubmission, reviewMarketChange } = await import('./market-submission-repo')
beforeEach(() => {
  for (const fn of [createMany, findFirst, index, create, update, claim]) fn.mock.resetCalls()
})

test('new URLs publish and index once inside the submission transaction', async () => {
  assert.deepEqual(await createMarketSubmission('user-1', input), [])
  assert.equal(create.mock.calls[0].arguments[0].data.status, 'listed')
  assert.equal(index.mock.callCount(), 1)
  assert.equal(createMany.mock.callCount(), 1)
})

test('same URL with a legacy ID records a review without changing catalog or index', async () => {
  findFirst.mock.mockImplementationOnce(async () => existing)
  await createMarketSubmission('user-2', input)
  const { data } = create.mock.calls[0].arguments[0]
  assert.equal(data.toolId, 'legacy')
  assert.equal(data.status, 'review')
  assert.equal(createMany.mock.callCount() + update.mock.callCount() + index.mock.callCount(), 0)
})

test('concurrent duplicate becomes a review when insert loses the unique ID race', async () => {
  createMany.mock.mockImplementationOnce(async () => ({ count: 0 }))
  await createMarketSubmission('user-2', input)
  assert.equal(create.mock.calls[0].arguments[0].data.status, 'review')
  assert.equal(index.mock.callCount(), 0)
})

test('approval updates only the requested fields and reindexes the tool', async () => {
  await reviewMarketChange('request', 'approve')
  assert.deepEqual(update.mock.calls[0].arguments[0].data, {
    name: input.name,
    description: input.description,
    tags: input.tags,
  })
  assert.equal(index.mock.callCount(), 1)
})

test('a rejected or already handled change cannot write to the catalog', async () => {
  await reviewMarketChange('request', 'reject')
  claim.mock.mockImplementationOnce(async () => ({ count: 0 }))
  await assert.rejects(reviewMarketChange('request', 'approve'))
  assert.equal(update.mock.callCount() + index.mock.callCount(), 0)
})
