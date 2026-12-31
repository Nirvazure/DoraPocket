import assert from 'node:assert/strict'
import { mock, test } from 'node:test'
const read = mock.fn(async () => ({ title: '网站', description: '', icons: [] }))
mock.module('@/server/auth/dal', {
  namedExports: { verifySession: async () => ({ user: { id: 'owner' } }) },
})
mock.module('@/server/auth/mobile-user', {
  namedExports: {
    verifyMobileUser: async (request: Request) => {
      const token = request.headers.get('authorization')
      if (token === 'Bearer outage') throw new Error('authentication unavailable')
      return token === 'Bearer valid' ? { user: { id: 'mobile' } } : null
    },
  },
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

test('移动端识别网站需有效令牌，失效时不能退回浏览器登录态', async () => {
  const preview = (token: string) =>
    POST(
      new Request('https://app.example/api/site-metadata', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token },
        body: JSON.stringify({ url: 'https://example.com/docs' }),
      }),
    )
  assert.equal((await preview('expired')).status, 401)
  assert.equal((await preview('outage')).status, 503)
  assert.equal((await preview('valid')).status, 200)
})
