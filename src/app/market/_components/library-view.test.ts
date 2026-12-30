import assert from 'node:assert/strict'
import test from 'node:test'
import { defaultFilters, filterLibrary, guessResourceType } from './library-view'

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
  toolId: 'public-id',
  archived: false,
  pinned: false,
  purchased: false,
  savedAt: 1,
}
const saved = {
  ...base,
  name: '已收藏',
  toolId: null,
  folderId: 'docs',
  pinned: true,
  purchased: true,
}
const archived = { ...base, name: '已归档', archived: true }

test('个人口袋支持按文件夹、状态、类型、私人备注组合查找，不改变缓存顺序', () => {
  const items = [base, saved, archived]
  assert.deepEqual(filterLibrary(items, defaultFilters), [saved, base, archived])
  assert.equal(items[0], base)
  assert.deepEqual(
    filterLibrary(items, {
      ...defaultFilters,
      query: ' 表单 ',
      folder: 'docs',
      status: 'private',
      type: 'documentation',
      category: 'development',
    }),
    [saved],
  )
  assert.deepEqual(
    filterLibrary(items, { ...defaultFilters, query: 'REACT', folder: 'none', status: 'want' }),
    [base],
  )
  assert.deepEqual(filterLibrary(items, { ...defaultFilters, status: 'archived' }), [archived])
  assert.deepEqual(filterLibrary(items, { ...defaultFilters, status: 'purchased' }), [saved])
  assert.deepEqual(filterLibrary(items, { ...defaultFilters, type: 'github' }), [])
})

test('仓库、Skill 深链接和普通网址使用不同默认类型', () => {
  assert.equal(guessResourceType('https://github.com/a/b'), 'github')
  assert.equal(guessResourceType('https://github.com/a/b/tree/main/skills/code-review'), 'skill')
  assert.equal(guessResourceType('https://github.com/a/b/blob/main/C/SKILL.md'), 'skill')
  assert.equal(guessResourceType('https://github.com.invalid/a/b'), 'website')
  assert.equal(guessResourceType('https://skillsmp.com'), 'website')
})
