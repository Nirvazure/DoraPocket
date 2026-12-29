import assert from 'node:assert/strict'
import { mock, test } from 'node:test'

let submissionInput: Record<string, unknown> | null = null
let toolUpserted = false
mock.module('@/server/auth/dal', {
  namedExports: { verifySession: async () => ({ user: { id: 'user-1' } }) },
})
mock.module('@/server/repositories/tool-repo', {
  namedExports: {
    upsertImportedTool: async () => {
      toolUpserted = true
    },
  },
})
mock.module('@/server/repositories/market-submission-repo', {
  namedExports: {
    createMarketSubmission: async (_userId: string, input: Record<string, unknown>) => {
      submissionInput = input
      return [{ id: 'submission-1', status: 'listed' }]
    },
  },
})
const { POST } = await import('./route')

test('submission delegates the normalized URL without writing to the catalog separately', async () => {
  const response = await POST(
    new Request('https://example.com/api/tools/submit', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Example',
        url: 'https://example.com#anchor',
        description: 'Useful tool',
        tags: ['ai'],
      }),
    }),
  )
  assert.equal(response.status, 200)
  assert.equal(toolUpserted, false)
  assert.equal(submissionInput?.url, 'https://example.com/')
  assert.equal(submissionInput?.name, 'Example')
  assert.deepEqual(await response.json(), [{ id: 'submission-1', status: 'listed' }])
})
