import { mock, test } from 'node:test'
import assert from 'node:assert/strict'

let viewer: { user: { id: string } } | null = null
const command = mock.fn(async (userId: string) => {
  assert.equal(userId, 'owner')
})
mock.module('@/server/auth/dal', { namedExports: { verifySession: async () => viewer } })
mock.module('@/server/repositories/library-repo', {
  namedExports: {
    countLibrary: async (id: string) => (id === 'owner' ? 94 : 0),
    listLibrary: async (userId: string) => ({ userId, items: [], folders: [] }),
    applyLibraryCommand: command,
    LibraryError: class extends Error {},
  },
})
const { GET, POST } = await import('./route')

function request(user: string, body?: unknown, origin = 'https://example.com') {
  return new Request('https://example.com/api/me/library', {
    method: body ? 'POST' : 'GET',
    headers: { 'x-library-user': user, origin },
    body: body ? JSON.stringify(body) : undefined,
  })
}
test('library rejects anonymous and stale account requests and prevents shared caching', async () => {
  viewer = null
  assert.equal((await GET(request('owner'))).status, 401)
  viewer = { user: { id: 'owner' } }
  assert.equal((await GET(request('stale'))).status, 403)
  const result = await GET(request('owner'))
  assert.equal(result.status, 200)
  assert.equal(result.headers.get('Cache-Control'), 'private, no-store')
  assert.deepEqual(await result.json(), { userId: 'owner', items: [], folders: [] })
})
test('library mutation rejects cross-origin writes, stale sessions and injected user IDs', async () => {
  viewer = { user: { id: 'owner' } }
  const body = { action: 'createFolder', name: 'test' }
  assert.equal((await POST(request('owner', body, 'https://other.example'))).status, 403)
  assert.equal((await POST(request('stale', body))).status, 403)
  assert.equal((await POST(request('owner', { ...body, userId: 'other' }))).status, 400)
  assert.equal(command.mock.callCount(), 0)
  assert.equal((await POST(request('owner', body))).status, 200)
  assert.equal(command.mock.callCount(), 1)
})

test('library count is scoped without returning the private list', async () => {
  viewer = { user: { id: 'owner' } }
  const count = (id: string) =>
    GET(
      new Request('https://example.com/api/me/library?view=count', {
        headers: { 'x-library-user': id },
      }),
    )
  assert.equal((await count('another')).status, 403)
  assert.deepEqual(await (await count('owner')).json(), { count: 94 })
})
