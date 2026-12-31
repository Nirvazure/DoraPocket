import { mobileSnapshot } from './mobile'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { authorizeUrl, bearer, mobileLogin, mobileRedirect, pocketChanges } from './mobile'
const state = 'a'.repeat(32)
test('PKCE redirect has a fixed host, state and provider', () => {
  const url = new URL(
    authorizeUrl('https://example.org', {
      action: 'start',
      platform: 'native',
      state,
      challenge: 'a'.repeat(43),
    }),
  )
  const callback = new URL(url.searchParams.get('redirect_to')!)
  assert.equal(callback.origin, 'https://dorapocket.nirvazure.cn')
  assert.equal(url.searchParams.get('provider'), 'github')
  assert.equal(url.searchParams.get('code_challenge_method'), 's256')
  assert.equal(
    mobileRedirect(callback.searchParams.get('next')!, 'abc&next=z'),
    'cn.nirvazure.dorapocket://auth/callback?state=' + state + '&code=abc%26next%3Dz',
  )
  assert.equal(
    mobileRedirect('/app-auth/preview/' + state, null),
    'http://localhost:8097/#state=' + state + '&error=cancelled',
  )
  for (const path of [
    '/market',
    '//evil',
    '/app-auth/evil/' + state,
    '/app-auth/native/xx',
    '/app-auth/native/' + state + '?url=https://evil',
  ])
    assert.equal(mobileRedirect(path, 'abc'), null)
  assert.equal(
    mobileLogin.safeParse({ action: 'exchange', code: 'x', verifier: 'short' }).success,
    false,
  )
})
test('sync never accepts user identity, duplicates, or conflicting operations in the body', () => {
  for (const body of [
    { userId: 'x', add: [], remove: [] },
    { add: ['x'], remove: ['x'] },
    { add: ['a', 'a'], remove: [] },
    { add: Array(101).fill('1'), remove: [] },
  ])
    assert.equal(pocketChanges.safeParse(body).success, false)
  assert.equal(pocketChanges.safeParse({ add: ['a'], remove: ['b'] }).success, true)
  assert.equal(
    bearer(new Request('https://example.com', { headers: { cookie: 'secret=123' } })),
    undefined,
  )
})

test('新版离线删除必须绑定记录和版本，不能同时收藏', () => {
  const row = { id: 't', itemId: 'r', updatedAt: 7 }
  const parse = (remove: unknown[], add: string[] = []) =>
    mobileSnapshot.safeParse({ version: 2, add, remove }).success
  assert.ok(parse([row]))
  assert.ok(!parse(['t']))
  assert.ok(!parse([{ id: 't', itemId: 'r' }]))
  assert.ok(!parse([row], ['t']))
})
