import assert from 'node:assert/strict'
import { mock, test } from 'node:test'
const read = mock.fn(async () => ({ title: '网站', description: '', icons: [] }))
mock.module('@/server/auth/dal', {
  namedExports: { verifySession: async () => ({ user: { id: 'owner' } }) },
})
mock.module('@/server/site-metadata/preview', { namedExports: { readSiteMetadata: read } })
const { POST } = await import('./route')

test('直接访问预览接口也会在外部请求前拒绝敏感链接', async () => {
  const preview = (url: string) =>
    POST(
      new Request('https://app.example/api/site-metadata', {
        method: 'POST',
        body: JSON.stringify({ url }),
      }),
    )
  for (const url of [
    'https://example.com/invite/key',
    'https://example.com/#sessionId=value',
    'https://site.internal/',
  ]) {
    assert.equal((await preview(url)).status, 400)
  }
  assert.equal(read.mock.callCount(), 0)
  assert.equal((await preview('https://example.com/docs')).status, 200)
  assert.equal(read.mock.callCount(), 1)
})
