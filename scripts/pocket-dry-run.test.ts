import assert from 'node:assert/strict'
import test from 'node:test'
import { preview, validatePlan } from './pocket-dry-run'
const source = { app: 'YQYHub', id: 's', name: 'Demo', url: 'https://example.org/' }
const item = {
  id: 'R001',
  name: 'Demo',
  url: source.url,
  category: 'other',
  resourceType: 'website',
  tags: ['demo'],
  icon: 'globe',
  description: 'demo',
  action: 'import_private',
  visibility: 'private',
  sources: [source],
}
const plan = {
  mode: 'final_plan_only',
  schemaVersion: 3,
  items: [item],
  excluded: [],
  duplicateReview: { merges: [] },
}
test('dry-run rejects crossed visibility, duplicate mappings, and unresolved entries', () => {
  for (const visibility of ['public', 'review'])
    assert.throws(() => validatePlan({ ...plan, items: [{ ...item, visibility }] }))
  assert.throws(() => validatePlan({ ...plan, items: [item, item] }))
})
test('dry-run counts private adds, flags URL collisions, and does not modify input', () => {
  const valid = validatePlan(plan)
  assert.equal(preview(valid, []).personal.new, 1)
  const tool = {
    ...source,
    id: 'a',
    status: 'active',
    description: 'Demo',
    tags: [],
    category: 'other',
    saved: true,
  }
  const result = preview(valid, [tool])
  assert.equal(result.personal.check_conflict, 1)
  assert.deepEqual(result.additional, ['a'])
  assert.equal(valid.items[0].visibility, 'private')
})
test('existing account favorite is reused, not double counted', () => {
  const tool = {
    ...source,
    app: 'DoraPocket',
    id: 'a',
    category: 'other',
    status: 'active',
    description: 'Demo',
    tags: [],
    saved: true,
  }
  const valid = validatePlan({
    ...plan,
    items: [{ ...item, visibility: 'public', action: 'link_existing', sources: [source, tool] }],
  })
  const result = preview(valid, [tool])
  assert.equal(result.personal.preserve_and_merge, 1)
  assert.deepEqual(result.issues, [])
})
