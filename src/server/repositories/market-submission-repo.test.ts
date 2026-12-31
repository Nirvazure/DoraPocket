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
const index = mock.fn(async () => 1)
const update = mock.fn(async ({ data }: { data: Record<string, unknown> }) => ({
  ...existing,
  ...data,
}))
const claim = mock.fn(async () => ({ count: 1 }))
const tx = {
  tool: { update },
  $executeRawUnsafe: index,
  marketSubmission: {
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
const { reviewMarketChange } = await import('./market-submission-repo')
beforeEach(() => {
  for (const fn of [index, update, claim]) fn.mock.resetCalls()
})

test('approval updates only the requested fields and reindexes the tool', async () => {
  assert.equal(await reviewMarketChange('request', 'approve'), existing.id)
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
