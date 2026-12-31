import { requiresPrivateSave } from '@/shared/site-metadata'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { libraryCommandSchema, libraryUrl } from './library'

const draft = {
  action: 'create',
  name: '测试',
  description: '',
  url: 'https://github.com/org/repo/tree/main/skills/demo',
  resourceType: 'skill',
  category: 'development',
}
test('validates library data without accepting injected scope, public keys or unknown attributes', () => {
  assert.ok(libraryCommandSchema.safeParse(draft).success)
  for (const fields of [
    { userId: 'victim' },
    { toolId: 'spoof' },
    { privateToolId: 'other' },
    { personalRating: 0 },
    { personalRating: 6 },
    { category: 'constructor' },
    { resourceType: 'prototype' },
    { icon: 'https://example.org/avatar' },
    { name: ' ' },
  ]) {
    assert.equal(libraryCommandSchema.safeParse({ ...draft, ...fields }).success, false)
  }
})
test('requires an edit version, keeps null ratings and folder clearing', () => {
  const patch = { action: 'update', id: 'row', patch: { personalRating: null, folderId: null } }
  assert.equal(libraryCommandSchema.safeParse(patch).success, false)
  assert.ok(libraryCommandSchema.safeParse({ ...patch, updatedAt: 500 }).success)
  assert.equal(
    libraryCommandSchema.safeParse({ ...patch, updatedAt: 500, patch: { toolId: 'another' } })
      .success,
    false,
  )
})
test('accepts full deep links but rejects credentials, unsafe protocols and malformed URLs', () => {
  for (const url of [
    'javascript:alert(1)',
    'https://person:pw@example.org',
    'https://',
    '/relative',
    'https://wrong url',
    'file:///path',
    'https://bad\\evil',
  ]) {
    assert.equal(libraryUrl.safeParse(url).success, false)
  }
  const url = draft.url + '?lang=zh#install'
  assert.equal(libraryUrl.parse(url), url)
})

test('普通网址允许公开，内网、临时授权和敏感参数保留在口袋', () => {
  for (const url of [
    'https://example.com/',
    'https://github.com/org/repo?tab=readme',
    'https://example.com/?lang=zh#intro',
  ])
    assert.equal(requiresPrivateSave(url), false, url)
  for (const url of [
    'http://localhost:3000',
    'http://127.1',
    'http://[::1]',
    'https://wiki.internal',
    'https://abc.lan',
    'https://example.com/?access_token=s',
    'https://example.com/?sessionId=demo',
    'https://example.com/?access_key=demo',
    'https://example.com/?secret_key=demo',
    'https://example.com/?authorization_code=demo',
    'https://example.com/#/auth?inviteCode=demo',
    'https://example.com/?X-Amz-Security-Token=demo',
    'https://example.com/?next=%253Fsession_id%253Dsecret',
    'https://example.com/#id_token=secret',
    'https://example.com/?X-Amz-Signature=abc',
    'https://example.com/?%61pi_key=123',
    'https://example.com/reset-password/secret',
    'https://user:pass@example.org',
    'https://example.com/?next=https%3A%2F%2Fapp.example.org%2F%3Ftoken%3Dsecret',
  ])
    assert.equal(requiresPrivateSave(url), true, url)
  assert.equal(libraryCommandSchema.safeParse({ ...draft, privateOnly: 'false' }).success, false)
  assert.equal(
    libraryCommandSchema.safeParse({
      action: 'update',
      id: 'a',
      updatedAt: 1,
      patch: { privateOnly: false },
    }).success,
    false,
  )
})

test('分类和用途标签独立校验，不能绕过标签上限或写入未知类型', () => {
  const input = {
    ...draft,
    resourceType: 'news',
    tags: ['资讯阅读', '数据分析', '数据分析', 'JavaScript'],
  }
  const parsed = libraryCommandSchema.parse(input)
  assert.equal(parsed.action, 'create')
  assert.deepEqual(parsed.tags, ['数据分析', 'JavaScript'])
  assert.equal(
    libraryCommandSchema.safeParse({ ...input, tags: Array(9).fill('tag') }).success,
    false,
  )
  assert.equal(libraryCommandSchema.safeParse({ ...input, tags: ['a'.repeat(61)] }).success, false)
  assert.equal(libraryCommandSchema.safeParse({ ...input, resourceType: 'official' }).success, true)
})
