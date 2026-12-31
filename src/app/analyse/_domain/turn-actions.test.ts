import assert from 'node:assert/strict'
import test from 'node:test'
import { createTurnActions, candidateUrl } from './turn-actions'
import { createOpenToolHandler } from '@/hooks/use-authenticated-tool-actions'

test('meta 到达后即使详情未加载也可打开，拒绝非法地址和无关候选', (t) => {
  const opened: string[] = []
  const used: string[] = []
  const old = Object.getOwnPropertyDescriptor(globalThis, 'window')
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { open: (url: string) => opened.push(url) },
  })
  t.after(() => {
    if (old) Object.defineProperty(globalThis, 'window', old)
    else Reflect.deleteProperty(globalThis, 'window')
  })
  const click = createOpenToolHandler({
    getTool: () => null,
    markToolUsed: ({ toolId }) => used.push(toolId),
  })
  const candidates = [
    { candidateType: 'tool' as const, toolId: 'a', url: 'https://example.org/path' },
    {
      candidateType: 'external_suggestion' as const,
      toolId: 'b',
      url: 'https://example.org/other',
    },
  ]
  assert.equal(click('a', candidateUrl('a', candidates)), true)
  assert.equal(click('b', candidateUrl('b', candidates)), false)
  for (const url of [
    'javascript:alert(1)',
    'file:///tmp/sample',
    'https://user:pw@example.org',
    'broken',
  ])
    assert.equal(click('a', url), false)
  assert.deepEqual(used, ['a'])
  assert.deepEqual(opened, ['https://example.org/path'])
})

test('提前操作只补记到本轮，重复事件不重放，失败和下一轮隔离', () => {
  const calls: unknown[] = []
  const first = createTurnActions((x) => calls.push(x))
  first.record('a', 'opened')
  first.record('b', 'opened')
  first.record('c', 'saved')
  assert.equal(calls.length, 0)
  first.resolve('s1')
  first.resolve('s1')
  first.resolve(null)
  const failed = createTurnActions((x) => calls.push(x))
  failed.record('d', 'opened')
  failed.resolve(null)
  failed.record('e', 'saved')
  failed.resolve('invalid')
  const second = createTurnActions((x) => calls.push(x))
  second.resolve('s2')
  second.record('z', 'opened')
  first.record('f', 'saved')
  assert.deepEqual(calls, [
    { recommendationSessionId: 's1', toolId: 'b', action: 'opened' },
    { recommendationSessionId: 's1', toolId: 'c', action: 'saved' },
    { recommendationSessionId: 's2', toolId: 'z', action: 'opened' },
    { recommendationSessionId: 's1', toolId: 'f', action: 'saved' },
  ])
})
