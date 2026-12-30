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
