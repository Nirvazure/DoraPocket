import assert from 'node:assert/strict'
import test from 'node:test'
import {
  defaultFilters,
  filterLibrary,
  folderCounts,
  libraryPageSchema,
  statuses,
} from './library-view'
import { guessResourceType } from '@/shared/market/resource-types'

const base = {
  name: 'React',
  url: 'https://react.dev/',
  tags: ['React'],
  description: '',
  personalNote: '表单',
  category: 'development' as const,
  resourceType: 'documentation' as const,
  folderId: null,
  usageStatus: 'want' as const,
  savedAt: 1,
  lastUsedAt: null,
  useCount: 0,
  personalRating: null,
}
const saved = {
  ...base,
  name: '已收藏',
  usageStatus: 'using' as const,
  savedAt: 2,
  folderId: 'docs',
}
const legacy = {
  ...base,
  name: '原有收藏',
  archived: true,
  pinned: true,
  purchased: true,
  savedAt: 0,
}

test('仅保留使用状态，兼容旧收藏时间排序', () => {
  assert.deepEqual(Object.keys(statuses), ['all', 'want', 'using'])
  for (const status of ['archived', 'private', 'purchased', 'pinned'])
    assert.equal(libraryPageSchema.safeParse({ status }).success, false)
  assert.equal(libraryPageSchema.parse({ sort: 'saved' }).sort, 'default')
})

test('个人口袋支持按文件夹、状态、类型、私人备注组合查找，不改变缓存顺序', () => {
  const items = [base, saved, legacy]
  assert.deepEqual(filterLibrary(items, defaultFilters), [saved, base, legacy])
  assert.equal(items[0], base)
  assert.deepEqual(
    filterLibrary(items, {
      ...defaultFilters,
      query: ' 表单 ',
      folder: 'docs',
      status: 'using',
      type: 'documentation',
    }),
    [saved],
  )
  assert.deepEqual(
    filterLibrary(items, { ...defaultFilters, query: 'REACT', folder: 'none', status: 'want' }),
    [base, legacy],
  )
  assert.deepEqual(filterLibrary(items, { ...defaultFilters, status: 'using' }), [saved])
  assert.deepEqual(filterLibrary(items, { ...defaultFilters, type: 'github' }), [])
})

test('仓库、Skill 深链接和普通网址使用不同默认类型', () => {
  assert.equal(guessResourceType('https://github.com/a/b'), 'github')
  assert.equal(guessResourceType('https://github.com/a/b/tree/main/skills/code-review'), 'skill')
  assert.equal(guessResourceType('https://github.com/a/b/blob/main/C/SKILL.md'), 'skill')
  assert.equal(guessResourceType('https://github.com.invalid/a/b'), 'website')
  assert.equal(guessResourceType('https://skillsmp.com'), 'skill')
})

test('侧栏展示所有文件夹的收藏数，包括未分组', () => {
  const counts = folderCounts([
    { folderId: null, _count: 2 },
    { folderId: 'docs', _count: 1 },
  ])
  assert.equal(counts[''], 3)
  assert.equal(counts['none'], 2)
  assert.equal(counts['docs'], 1)
})

test('默认按最近收藏排序，空评分和未打开的条目排在有记录的条目后', () => {
  const a = { ...base, name: 'A10', lastUsedAt: 5, personalRating: 3, useCount: 7 }
  const b = { ...saved, name: 'A2', savedAt: 10 }
  const c = { ...base, name: 'A9', lastUsedAt: 2, personalRating: 5, useCount: 2 }
  const items = [a, b, c]
  assert.deepEqual(filterLibrary(items, { ...defaultFilters, sort: 'name' }), [b, c, a])
  assert.deepEqual(filterLibrary(items, { ...defaultFilters, sort: 'rating' }), [c, a, b])
  assert.deepEqual(filterLibrary(items, { ...defaultFilters, sort: 'opened' }), [a, c, b])
  assert.deepEqual(filterLibrary(items, defaultFilters), [b, a, c])
  assert.deepEqual(filterLibrary(items, { ...defaultFilters, sort: 'count' }), [a, c, b])
  assert.deepEqual(items, [a, b, c])
})
