import assert from 'node:assert/strict'
import test from 'node:test'
import { getMarketToolsQueryOptions, keepMarketDataForViewer } from './market'
import { queryKeys } from './query-keys'

test('search keeps previous results for the same viewer and clears them on account changes', () => {
  const previous: [] = []
  const previousQuery = { queryKey: queryKeys.marketTools.search('image', 'account-a') }
  assert.equal(keepMarketDataForViewer(previous, previousQuery, 'account-a'), previous)
  assert.equal(keepMarketDataForViewer(previous, previousQuery, 'account-b'), undefined)
  assert.equal(keepMarketDataForViewer(previous, previousQuery), undefined)
  assert.equal(keepMarketDataForViewer(previous, undefined, 'account-a'), undefined)
  assert.equal(
    keepMarketDataForViewer(previous, { queryKey: queryKeys.marketTools.search('image') }),
    previous,
  )
})

test('inspiration never reuses the regular search cache or a different account', () => {
  const a = getMarketToolsQueryOptions('图标', 'a', 'inspiration'),
    b = getMarketToolsQueryOptions('图标', 'a')
  assert.notDeepEqual(a.queryKey, b.queryKey)
  const tools: [] = []
  assert.equal(keepMarketDataForViewer(tools, a, 'a', 'inspiration'), tools)
  assert.equal(keepMarketDataForViewer(tools, a, 'a'), undefined)
  assert.equal(keepMarketDataForViewer(tools, b, 'a', 'inspiration'), undefined)
  assert.equal(keepMarketDataForViewer(tools, a, 'b', 'inspiration'), undefined)
})

test('drawer uses an independent cache and sends a single all-scope search', async (t) => {
  const drawer = getMarketToolsQueryOptions('图标', 'a', 'all')
  const requests: string[] = []
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    requests.push(url)
    return Response.json([])
  })
  await drawer.queryFn({ signal: new AbortController().signal })
  assert.equal(requests.length, 1)
  const params = new URL(requests[0], 'https://example.com').searchParams
  assert.equal(params.get('placement'), 'all')
  assert.equal(params.get('q'), '图标')
  assert.equal(keepMarketDataForViewer([], drawer, 'a'), undefined)
  assert.equal(keepMarketDataForViewer([], drawer, 'a', 'inspiration'), undefined)
  assert.equal(keepMarketDataForViewer([], drawer, 'b', 'all'), undefined)
})
