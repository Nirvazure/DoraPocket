import assert from 'node:assert/strict'
import test from 'node:test'
import { isResourceType, normalizeResourceType } from './resource-types'
import {
  normalizeToolCategory,
  normalizePreferredCategories,
  TOOL_CATEGORY_ORDER,
} from './tool-labels'
import {
  resolveCategoryKeysMatchingQuery,
  resolveResourceTypesMatchingQuery,
} from './market-search-query'

test('legacy categories survive normalization without duplicates or unknown preference signals', () => {
  assert.deepEqual(
    normalizePreferredCategories([
      'ai_assistant',
      'search',
      'developer',
      'development',
      '__proto__',
    ]),
    ['ai', 'research', 'development'],
  )
  assert.equal(normalizeToolCategory('toString'), 'other')
  assert.equal(normalizeToolCategory('office'), 'office')
  assert.equal(TOOL_CATEGORY_ORDER.length, 13)
  assert.equal(isResourceType('constructor'), false)
  assert.equal(normalizeResourceType('invalid'), 'other')
  assert.equal(normalizeResourceType('skill'), 'skill')
})

test('market search recognizes legacy categories and resource type labels', () => {
  assert.deepEqual(resolveCategoryKeysMatchingQuery('开发编程'), ['development', 'developer'])
  assert.deepEqual(resolveCategoryKeysMatchingQuery('资料搜索'), ['research', 'search'])
  assert.deepEqual(resolveResourceTypesMatchingQuery('Skill'), ['skill'])
  assert.deepEqual(resolveResourceTypesMatchingQuery('开发库'), ['library'])
})
