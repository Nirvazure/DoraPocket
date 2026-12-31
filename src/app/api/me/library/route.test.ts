import { mock, test } from 'node:test'
import assert from 'node:assert/strict'

let viewer: { user: { id: string } } | null = null
const scheduled: (() => Promise<void>)[] = []
const embedded: string[] = []
mock.module('next/server', {
  namedExports: { after: (fn: () => Promise<void>) => scheduled.push(fn) },
})
mock.module('@/server/retrieval/tool-embedding', {
  namedExports: { syncToolEmbedding: async (id: string) => embedded.push(id) },
})
const command = mock.fn(
  async (userId: string, input: { action: string; privateOnly?: boolean }) => {
    if (input.action === 'create' && input.privateOnly === false)
      return { visibilityChanged: true, publishedId: 'favorite' }
    if (['publish', 'editPublic', 'unpublish'].includes(input.action))
      return { visibilityChanged: true, publishedId: input.action === 'unpublish' ? null : 'demo' }
    assert.equal(userId, 'owner')
  },
)
mock.module('@/server/auth/dal', { namedExports: { verifySession: async () => viewer } })
mock.module('@/server/repositories/library-repo', {
  namedExports: {
    attachPublishedIcon: async () => undefined,
    listLibraryIcons: async () => ({}),
    countLibrary: async (id: string) => (id === 'owner' ? 94 : 0),
    listLibrary: async (userId: string) => ({ userId, items: [], folders: [] }),
    applyLibraryCommand: command,
    LibraryError: class extends Error {},
  },
})
mock.module('@/server/auth/mobile-user', {
  namedExports: {
    verifyMobileUser: async (req: Request) =>
      req.headers.get('authorization') === 'Bearer valid'
        ? { user: { id: 'owner' }, subject: 's' }
        : null,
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

test('page and icon queries are bounded and isolated by user', async () => {
  viewer = { user: { id: 'owner' } }
  const view = (params: string, user = 'owner') =>
    GET(
      new Request('https://example.com/api/me/library?' + params, {
        headers: { 'x-library-user': user },
      }),
    )
  assert.equal((await view('page=-1')).status, 400)
  assert.equal((await view('status=unknown')).status, 400)
  assert.equal((await view('view=icons&id=a', 'another')).status, 403)
  assert.equal((await view('view=icons' + '&id=a'.repeat(13))).status, 400)
  assert.equal((await view('view=icons&id=a')).status, 200)
})

test('only explicit public writes schedule vectors and personal fields never join a public request', async () => {
  viewer = { user: { id: 'owner' } }
  const data = {
    id: 'mine',
    updatedAt: 1,
    name: 'example',
    description: 'example',
    category: 'other',
    resourceType: 'website',
    tags: [],
    url: 'https://example.com/',
  }
  for (const injected of [
    { personalNote: 'note' },
    { personalRating: 5 },
    { folderId: 'mine' },
    { createdByUserId: 'fake' },
    { toolId: 'fake' },
  ])
    assert.equal(
      (await POST(request('owner', { action: 'publish', ...data, ...injected }))).status,
      400,
    )
  assert.equal(
    (
      await POST(
        request('owner', { action: 'unpublish', id: 'mine', updatedAt: 1, toolVersion: 3 }),
      )
    ).status,
    200,
  )
  assert.equal(scheduled.length, 0)
  for (const action of ['publish', 'editPublic'])
    assert.equal((await POST(request('owner', { action, ...data, toolVersion: 3 }))).status, 200)
  assert.equal(embedded.length, 0)
  await Promise.all(scheduled.map((task) => task()))
  assert.deepEqual(embedded, ['demo', 'demo'])
})

test('新收藏按实际发布结果刷新抽屉并在响应后同步向量', async () => {
  viewer = { user: { id: 'owner' } }
  const add = {
    action: 'create',
    url: 'https://example.com/',
    name: 'Example',
    description: '',
    category: 'other',
    resourceType: 'website',
  }
  scheduled.length = 0
  embedded.length = 0
  const personal = await POST(request('owner', { ...add, privateOnly: true }))
  assert.deepEqual(await personal.json(), { ok: true })
  assert.equal(scheduled.length, 0)
  const published = await POST(request('owner', { ...add, privateOnly: false }))
  assert.deepEqual(await published.json(), { ok: true, visibilityChanged: true })
  assert.equal(embedded.length, 0)
  assert.equal(scheduled.length, 1)
  await scheduled[0]()
  assert.deepEqual(embedded, ['favorite'])
})

test('移动登录不回退 Cookie，移动删除必须有版本', async () => {
  viewer = { user: { id: 'owner' } }
  const mobile = (token: string, body?: unknown) => {
    const req = request('', body)
    req.headers.set('authorization', 'Bearer ' + token)
    return req
  }
  assert.equal((await GET(mobile('invalid'))).status, 401)
  assert.equal((await GET(mobile('valid'))).status, 200)
  assert.equal((await POST(mobile('valid', { action: 'delete', id: 'x' }))).status, 409)
  assert.equal(
    (await POST(mobile('valid', { action: 'delete', id: 'x', updatedAt: 1 }))).status,
    200,
  )
})
