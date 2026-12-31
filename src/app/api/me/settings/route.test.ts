import assert from 'node:assert/strict'
import { mock, test } from 'node:test'

let authenticated = true
let requestedUserId: string | null = null
const savedSettings = {
  voicePlaybackEnabled: false,
  voicePlaybackMode: 'off',
  soundEffectsEnabled: true,
  defaultInputMode: 'text',
  memoryEnabled: true,
  explanationMode: 'brief',
  fontPreset: 'b',
}

mock.module('@/server/auth/mobile-user', {
  namedExports: {
    verifyMobileUser: async (request: Request) =>
      request.headers.get('authorization') === 'Bearer mobile'
        ? { user: { id: 'mobile-user' } }
        : null,
  },
})
mock.module('@/server/auth/dal', {
  namedExports: {
    verifySession: async () => (authenticated ? { user: { id: 'user-1' } } : null),
  },
})
mock.module('@/server/repositories/user-settings-repo', {
  namedExports: {
    saveExplanationMode: async (userId: string, explanationMode: string) => {
      requestedUserId = userId
      return { explanationMode }
    },
    getUserSettings: async (userId: string) => {
      requestedUserId = userId
      return savedSettings
    },
  },
})

const { GET, PATCH } = await import('./route')

test('移动端读取和编辑本人的解释方式，拒绝无效令牌和其他字段', async () => {
  const request = (token: string, body?: object) =>
    new Request('http://localhost/api/me/settings', {
      method: body ? 'PATCH' : 'GET',
      headers: { Authorization: 'Bearer ' + token },
      body: JSON.stringify(body),
    })
  assert.equal((await GET(request('invalid'))).status, 401)
  assert.equal((await GET(request('mobile'))).status, 200)
  assert.equal(requestedUserId, 'mobile-user')
  assert.equal((await PATCH(request('invalid', { explanationMode: 'brief' }))).status, 401)
  assert.equal(
    (await PATCH(request('mobile', { explanationMode: 'brief', userId: 'other' }))).status,
    400,
  )
  const res = await PATCH(request('mobile', { explanationMode: 'brief' }))
  assert.equal(requestedUserId, 'mobile-user')
  assert.deepEqual(await res.json(), { explanationMode: 'brief' })
})

test('settings remain readable for analysis only with a valid session', async () => {
  const response = await GET()
  assert.equal(response.status, 200)
  assert.equal(requestedUserId, 'user-1')
  assert.deepEqual(await response.json(), savedSettings)

  authenticated = false
  requestedUserId = null
  const anonymousResponse = await GET()
  assert.equal(anonymousResponse.status, 401)
  assert.equal(requestedUserId, null)
})
