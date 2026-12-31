import assert from 'node:assert/strict'
import test from 'node:test'
import {
  githubRepository,
  normalizeTags,
  collectionCategory,
  guessResourceType,
} from './resource-types'

test('仓库链接取项目根目录，拒绝身份信息、仿冒域名和非仓库路径', () => {
  assert.equal(
    githubRepository('https://github.com/team/a.git/tree/main?q=1'),
    'https://github.com/team/a',
  )
  assert.equal(githubRepository('https://nextjs.org/docs'), 'https://github.com/vercel/next.js')
  for (const url of [
    'https://github.com/orgs/example',
    'https://github.com.invalid/a/b',
    'https://github.com/a',
    'https://me@github.com/a/b',
    'https://4gray.github.io/other/',
  ])
    assert.equal(githubRepository(url), null)
})
test('默认按网页用途分类，手选分类优先，兼容旧类型', () => {
  assert.equal(guessResourceType('https://docs.example.org/'), 'documentation')
  assert.equal(guessResourceType('https://example.com/blog/news'), 'news')
  assert.equal(guessResourceType('https://example.com/', '示例官方网站'), 'official')
  assert.equal(guessResourceType('https://example.com/downloads/'), 'software')
  const item = { url: 'https://github.com/team/example', tags: ['AI 编程'] }
  assert.equal(collectionCategory({ ...item, resourceType: 'software' }), 'software')
  assert.equal(collectionCategory({ ...item, resourceType: 'mcp' }), 'skill')
  assert.equal(collectionCategory({ ...item, resourceType: 'library' }), 'github')
})
test('分类名不会重复成为标签，保留第一个有意义的标签顺序', () => {
  assert.deepEqual(
    normalizeTags(['在线工具', ' ui组件 ', 'UI  组件', ' github ', 'GitHub', '表格', '表格', '']),
    ['UI 组件', 'GitHub', '表格'],
  )
})
