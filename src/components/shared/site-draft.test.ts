import assert from 'node:assert/strict'
import test from 'node:test'
import { fillSiteDraft, previewUrl } from './site-draft'

const draft = { url: 'https://example.org/path', name: 'example.org', description: '' }
const metadata = { title: '网站标题', description: '网站简介', icons: ['first', 'second'] }

test('识别只提交 HTTP(S) 网址，忽略片段、拒绝携带身份信息的链接', () => {
  assert.equal(previewUrl(' https://example.org/path?token=secret#private '), draft.url)
  assert.equal(previewUrl('https://user:secret@example.org'), '')
  assert.equal(previewUrl('file:///tmp/test'), '')
  assert.equal(previewUrl('https://'), '')
})

test('自动填充名称、描述和首选图标，切换网址时立即移除旧识别结果', () => {
  const filled = fillSiteDraft(draft, new Set(), metadata)
  assert.equal(filled.name, '网站标题')
  assert.equal(filled.iconDataUrl, 'first')
  assert.equal(filled.description, '网站简介')
  const next = fillSiteDraft({ ...filled, url: 'https://github.com/app/repo' }, new Set())
  assert.equal(next.name, 'github.com')
  assert.equal(next.resourceType, 'github')
  assert.equal(next.description, '')
  assert.equal(next.iconDataUrl, undefined)
})

test('迟到的识别结果不覆盖手动选择、手动清空和已填写字段', () => {
  const edited = {
    ...draft,
    name: '我的名称',
    resourceType: 'software' as const,
    iconDataUrl: 'custom',
  }
  assert.deepEqual(
    fillSiteDraft(
      edited,
      new Set(['name', 'description', 'resourceType', 'iconDataUrl']),
      metadata,
    ),
    edited,
  )
})

test('网页标题可以补充分类，手动选择优先', () => {
  const info = { ...metadata, title: '示例平台 · 官方文档' }
  assert.equal(fillSiteDraft(draft, new Set(), info).resourceType, 'documentation')
  assert.equal(
    fillSiteDraft({ ...draft, resourceType: 'official' }, new Set(['resourceType']), info)
      .resourceType,
    'official',
  )
})
