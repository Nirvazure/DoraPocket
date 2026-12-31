import assert from 'node:assert/strict'
import { mock, test } from 'node:test'
const invokeModel = mock.fn(async () => {
  throw new Error('private provider detail')
})
mock.module('@/server/agent/model', { namedExports: { invokeModel } })
const { POST } = await import('./route')
const send = (text: unknown) =>
  POST(
    new Request('https://example.com/api/analyse/intent', {
      method: 'POST',
      body: JSON.stringify({ text }),
    }),
  )
test('拒绝无效输入，模型失败时仅返回安全回退信息', async (t) => {
  t.mock.method(console, 'warn', () => {})
  assert.equal((await send(123)).status, 400)
  assert.equal(invokeModel.mock.callCount(), 0)
  const result = await send('我想压缩 PDF')
  assert.equal(result.status, 200)
  const payload = await result.json()
  assert.equal(payload.source, 'fallback')
  assert.doesNotMatch(payload.warning, /private provider detail/)
})
