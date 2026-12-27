import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Diagnostics } from '../src/diagnostics.ts'
const state = { build: 'test', mode: 'Duel', map: 'Crossline', round: 1, seconds: 0 }
function store() {
  const map = new Map()
  return { getItem: (k) => map.get(k), setItem: (k, v) => map.set(k, v), removeItem: (k) => map.delete(k) }
}
test('tab checkpoint retains recent performance on an unexpected stop only once', () => {
  const disk = store(),
    tab = store()
  const create = () => new Diagnostics(() => state, disk, tab)
  const d = create()
  d.begin(0)
  for (let i = 1; i <= 2000; i++) d.frame(i * 20, 20, 1)
  assert.equal(d.current().samples.length, 30)
  assert.equal(d.current().samples[0].fps, 50)
  state.round = 3
  state.seconds = 40
  d.frame(40120, 120, 3)
  const records = create().history()
  assert.equal(records.length, 1)
  assert.equal(records[0].round, 3)
  assert.equal(records[0].samples.at(-1).stalls, 1)
  assert.equal(records[0].samples.at(-1).worstMs, 120)
  assert.match(records[0].event, /cause unknown/)
  const next = create()
  next.begin(0)
  next.leave()
  assert.equal(create().history().length, 1)
})
test('reports are bounded and never include error text, file paths or query data', () => {
  const disk = store(),
    tab = store()
  const create = () => new Diagnostics(() => state, disk, tab)
  for (let i = 0; i < 12; i++) {
    const d = create()
    d.begin(0)
    d.frame(1100, 1100, 3)
    const error = new TypeError('private')
    error.stack = 'at thrower (file:///private.html?name=private:121:17)'
    d.incident('Fault', error)
  }
  const saved = create()
  assert.equal(saved.history().length, 5)
  assert.match(saved.history()[0].fault, /TypeError at line 121, column 17/)
  assert.doesNotMatch(JSON.stringify(saved.history()), /private/)
  saved.clear()
  assert.equal(create().history().length, 0)
})
test('storage denied does not interrupt simulation or diagnostics', () => {
  const bad = () => {
    throw Error('Quota exceeded')
  }
  const denied = { setItem: bad, getItem: bad, removeItem: bad }
  const d = new Diagnostics(() => state, denied, denied)
  d.begin(100)
  d.frame(5000, 4900, 3)
  d.resume(90000)
  d.frame(91000, 12, 3)
  d.finish('Completed')
  assert.equal(d.history()[0].samples.at(-1).worstMs, 12)
  assert.equal(d.history().length, 1)
  d.clear()
  assert.deepEqual(d.history(), [])
})
