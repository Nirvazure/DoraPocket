import assert from 'node:assert/strict'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { LibraryEditor, toCommand, type LibraryDialog } from './library-editor'
import { PersonalLibrary } from './personal-library'
import { queryKeys } from '@/lib/query/query-keys'
import { defaultFilters } from '@/shared/user/library-view'
import type { LibraryItem } from '@/shared/user/library'

const base: LibraryItem = {
  id: 'item',
  toolId: null,
  owned: true,
  published: false,
  name: 'My tool',
  url: 'https://example.com/path?lang=zh#intro',
  description: 'My description',
  folderId: 'one',
  personalNote: 'for my eyes only',
  personalRating: 4,
  usageStatus: 'using',
  available: true,
  category: 'development',
  resourceType: 'website',
  icon: null,
  tags: [],
  savedAt: 10,
  updatedAt: 20,
  lastUsedAt: null,
  useCount: 0,
}
const published = {
  ...base,
  toolId: 'tool',
  published: true,
  publicInfo: {
    name: 'Shared tool',
    url: 'https://example.com/public',
    description: 'Public description',
    category: 'design',
    resourceType: 'website',
    iconUrl: null,
    icon: null,
    tags: ['web'],
    version: 5,
  },
} satisfies LibraryItem
function render(dialog: LibraryDialog) {
  return renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client: new QueryClient() },
      createElement(LibraryEditor, {
        dialog,
        folders: [{ id: 'one', name: 'Private folder' }],
        pending: false,
        save: () => {},
        close: () => {},
      }),
    ),
  )
}
test('adding a favorite offers one submit and a private switch without personal metadata', () => {
  const html = render({ kind: 'item' })
  assert.match(html, /添加收藏/)
  assert.match(html, /确认收藏/)
  assert.match(html, /新工具会公开到抽屉/)
  assert.match(html, /仅自己可见/)
  assert.match(html, /role="switch"/)
  assert.match(html, /<details[ >]/)
  assert.ok(html.indexOf('资源分类') < html.indexOf('<details'))
  assert.equal(html.match(/name="resourceType"/g)?.length, 1)
  assert.match(html, /name="tags"/)
  assert.doesNotMatch(html, /name="category"|用途分类|资源类型/)
  assert.doesNotMatch(html, /确认公开|使用状态|个人评分|个人备注|置顶|已购|归档|checked=""/)
  const edit = render({ kind: 'item', item: base })
  assert.match(edit, /个人备注/)
  assert.match(edit, /资源分类/)
  assert.match(edit, /name="tags"/)
  assert.doesNotMatch(edit, /name="category"/)
  assert.doesNotMatch(edit, /name="privateOnly"/)
})
test('a private choice or restricted link saves privately even when its disabled switch is omitted', () => {
  const form = new FormData()
  form.set('name', 'site')
  form.set('url', 'https://example.com/')
  function privateOnly() {
    const cmd = toCommand({ kind: 'item' }, form)
    assert.equal(cmd.action, 'create')
    assert.ok(!('usageStatus' in cmd || 'personalNote' in cmd || 'personalRating' in cmd))
    return cmd.privateOnly
  }
  assert.equal(privateOnly(), false)
  form.set('url', 'https://example.com/?token=xyz')
  assert.equal(privateOnly(), true)
  form.set('url', 'https://example.com/')
  form.set('privateOnly', 'on')
  assert.equal(privateOnly(), true)
  form.delete('privateOnly')
  form.set('url', 'http://localhost:3000/')
  assert.equal(privateOnly(), true)
})
test('public form previews the exact URL and excludes personal fields', () => {
  const html = render({ kind: 'publish', item: base })
  assert.ok(html.includes(base.url))
  assert.match(html, /确认公开/)
  assert.doesNotMatch(html, /for my eyes only|Private folder|personalRating|personalNote|folderId/)
  const edit = render({ kind: 'editPublic', item: published })
  assert.match(edit, /Public description/)
  assert.match(edit, /Shared tool/)
  assert.doesNotMatch(edit, /My tool|My description|for my eyes only/)
})
test('published owners must unpublish first, other users can only remove their own copy', () => {
  assert.doesNotMatch(render({ kind: 'item', item: published }), />删除</)
  assert.match(render({ kind: 'unpublish', item: published }), /确认仅自己可见/)
  assert.match(
    render({ kind: 'item', item: { ...published, owned: false, publicInfo: undefined } }),
    /取消收藏/,
  )
})

test('pocket exposes a single floating create action and limits sharing to owned cards', () => {
  const client = new QueryClient()
  const saved = { ...published, id: 'saved', name: 'Other', owned: false, publicInfo: undefined }
  client.setQueryData([...queryKeys.pocket.library('me'), 'page', defaultFilters, 1], {
    userId: 'me',
    items: [
      base,
      { ...base, id: 'local', name: 'Local', url: 'http://localhost/' },
      { ...published, id: 'public', name: 'Mine' },
      saved,
    ],
    folders: [],
    counts: { '': 3 },
    page: 1,
    total: 3,
  })
  const html = renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client },
      createElement(PersonalLibrary, { userId: 'me' }),
    ),
  )
  assert.equal(html.match(/aria-label="添加收藏"/g)?.length, 1)
  assert.match(html, /fixed bottom-6 right-5/)
  assert.match(html, /全部分类/)
  assert.doesNotMatch(html, /全部用途|全部类型/)
  assert.match(html, /aria-label="公开 My tool"/)
  assert.match(html, /aria-label="设为仅自己可见 Mine"/)
  assert.match(html, /aria-label="编辑公开资料 Mine"/)
  assert.doesNotMatch(html, /公开 Local|公开 Other|公开资料 Other|已置顶|已购|已归档|私人/)
  client.clear()
})

test('新增和编辑将分类与标签分开，个人编辑不覆盖公开资料', () => {
  const form = new FormData()
  form.set('name', base.name)
  form.set('url', base.url)
  form.set('resourceType', 'news')
  form.set('tags', '行业动态，开发资讯, 行业动态, 资讯阅读')
  const added = toCommand({ kind: 'item' }, form)
  assert.equal(added.action, 'create')
  assert.equal(added.resourceType, 'news')
  assert.equal(added.category, 'other')
  assert.deepEqual(added.tags, ['行业动态', '开发资讯'])
  const privateEdit = toCommand({ kind: 'item', item: base }, form)
  assert.equal(privateEdit.action, 'update')
  assert.equal(privateEdit.patch.category, base.category)
  assert.deepEqual(privateEdit.patch.tags, added.tags)
  const publicEdit = toCommand({ kind: 'editPublic', item: published }, form)
  assert.equal(publicEdit.action, 'editPublic')
  assert.equal(publicEdit.category, published.publicInfo.category)
  assert.equal(publicEdit.resourceType, 'news')
  assert.deepEqual(publicEdit.tags, added.tags)
  const personalEdit = toCommand(
    { kind: 'item', item: { ...published, owned: false, publicInfo: undefined } },
    form,
  )
  assert.equal(personalEdit.action, 'update')
  assert.ok(
    !(
      'category' in personalEdit.patch ||
      'resourceType' in personalEdit.patch ||
      'tags' in personalEdit.patch
    ),
  )
})
