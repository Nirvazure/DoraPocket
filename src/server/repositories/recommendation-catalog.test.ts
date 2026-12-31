import assert from 'node:assert/strict'
import { mock, test } from 'node:test'

const findMany = mock.fn(async () => [] as { id: string; updatedAt: Date }[])
mock.module('@/server/db/prisma', { namedExports: { prisma: { tool: { findMany } } } })
const { readRecommendationCatalog, invalidateRecommendationCatalog } = await import('./tool-repo')
test('public catalog coalesces reads, drops failures and refreshes after a write', async () => {
  findMany.mock.mockImplementationOnce(async () => {
    throw new Error('offline')
  })
  await assert.rejects(readRecommendationCatalog(), /offline/)
  await Promise.all([readRecommendationCatalog(), readRecommendationCatalog()])
  assert.equal(findMany.mock.callCount(), 2)
  invalidateRecommendationCatalog()
  await readRecommendationCatalog()
  assert.equal(findMany.mock.callCount(), 3)
})

test('an unpublish on another instance invalidates a warm catalog before recommendation', async () => {
  invalidateRecommendationCatalog()
  findMany.mock.mockImplementationOnce(async () => [{ id: 'old', updatedAt: new Date() }])
  assert.equal((await readRecommendationCatalog()).length, 1)
  assert.deepEqual(await readRecommendationCatalog(), [])
})
