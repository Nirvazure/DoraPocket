import assert from 'node:assert/strict'
import { mock, test } from 'node:test'
import { createElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

mock.module('@/components/common/app-nav', {
  namedExports: { AppNav: () => null },
})
mock.module('@/components/common/page-shell', {
  namedExports: { PageShell: ({ children }: { children: ReactNode }) => children },
})
mock.module('@/components/common/unified-top-bar', {
  namedExports: { UnifiedTopBar: () => null },
})

mock.module('./_components/profile-library', {
  namedExports: { ProfileLibrary: () => createElement('h1', null, '我的口袋') },
})
const { default: ProfileRoutePage, metadata } = await import('./page')

test('profile renders the personal library in the account center', () => {
  const html = renderToStaticMarkup(createElement(ProfileRoutePage))
  assert.match(html, /我的口袋/)
  assert.doesNotMatch(html, /敬请期待/)
  assert.equal(metadata.title, '我的口袋 · 个人中心 | DoraPocket')
})
