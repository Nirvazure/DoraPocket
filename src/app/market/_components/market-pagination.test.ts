import { test } from 'node:test'
import assert from 'node:assert/strict'
import { gridCapacity, marketPage } from './market-pagination'

test('market page capacity uses whole rows and includes gaps', () => {
  assert.equal(gridCapacity(620, 4, 16, 196).size, 12)
  assert.equal(gridCapacity(619, 4, 16, 196).size, 8)
  assert.deepEqual(gridCapacity(398, 3, 16, 180), { size: 6, rowHeight: 191 })
  assert.deepEqual(gridCapacity(636, 4, 16, 180), { size: 12, rowHeight: 201 })
  assert.deepEqual(gridCapacity(140, 2, 16, 196), { size: 2, rowHeight: 196 })
})
test('resizing keeps the first visible tool on screen, including the final page', () => {
  const p = marketPage(137, 12, 132)
  assert.deepEqual([p.start, p.end, p.current, p.pages], [132, 137, 12, 12])
  const resized = marketPage(137, 8, p.start)
  assert.ok(resized.start <= p.start && resized.end > p.start)
  assert.equal(marketPage(12, 12, 132).current, 1)
  assert.deepEqual(marketPage(137, 12, 60).numbers, [1, 5, 6, 7, 12])
})
