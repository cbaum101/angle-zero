import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Match } from '../src/sim.ts'
import { maps } from '../src/field.ts'
import { Expedition } from '../src/expedition.ts'

// Keep W down during the entire flight including the return. The collider
// still follows individual treads, the camera should move continuously.
for (const [map, x, z, X, Z, top] of [
  [0, 5, 18.45, 12, 18.45, 2.52],
  [2, 15.8, -6.2, 6.4, -6.2, 5.72],
  [2, 15.5, -15.1, 15.5, -8.35, 5.72],
  [3, 0, -8.5, 0, -1.3, 2.4],
  [3, 0, 8.5, 0, 1.3, 2.4],
  [4, -12.35, 14.6, -11.35, 10.55, -1.58],
  [4, -12.35, -14.6, -11.35, -10.55, -1.58],
  [5, 4, 5.2, -2.5, 5.2, 5.2],
  [5, 4, -5.2, -2.5, -5.2, 5.2],
  [6, -2.86, -1, -2.86, -6.36, 4],
  [6, 2.86, 1, 2.86, 6.36, 4],
]) {
  test(maps[map] + ' · smooth W-only climb and descent from ' + x + ', ' + z, () => {
    const m = new Match(0, 2, false, false, undefined, map),
      p = m.player
    m.actors.length = 1
    const y = m.field.floor(x, z, 0.5)
    p.spawn({ x, z, y })
    m.keys.add('KeyW')
    for (const [u, v, expected] of [
      [X, Z, top],
      [x, z, y],
    ]) {
      p.vx = p.vz = 0
      p.yaw = Math.atan2(p.x - u, p.z - v)
      let prev = p.y + m.stairOffset
      let changing = 0
      for (let i = 0; i < 320 && Math.hypot(p.x - u, p.z - v) > 0.023; i++) {
        m.tick()
        assert.ok(p.ground)
        const current = p.y + m.stairOffset
        assert.ok(Math.abs(prev - current) < 0.065)
        assert.ok(Math.abs(prev - (p.lastY + m.lastStairOffset)) < 1e-7)
        if (Math.abs(current - prev) > 0.01) changing++
        prev = current
      }
      assert.ok(Math.hypot(p.x - u, p.z - v) < 0.025)
      assert.ok(Math.abs(expected - p.y) < 0.001)
      assert.ok(changing > Math.abs(top - y) * 17)
    }
    m.fresh()
    assert.equal(m.stairOffset, 0)
    assert.equal(m.lastStairOffset, 0)
  })
}
test('Expedition · stepped floor without a baked flight uses smooth fallback', () => {
  const m = new Match(0, 2, false, false),
    a = m.player
  const level = new Expedition(0, {}, new Map(), [], null)
  level.wall = () => false
  level.floor = (_x, limit, z) => {
    const h = Math.min(8, Math.max(0, Math.floor((-z - 1) / 0.4))) * 0.2
    return h <= limit ? h : -Infinity
  }
  a.spawn({ x: 0, z: 0 })
  m.keys.add('KeyW')
  m.move = (actor, t) => level.move(actor, t, m)
  m.actors.length = 1
  let prev = 0
  for (let i = 0; i < 180; i++) {
    m.tick()
    assert.ok(a.ground && Math.abs(prev - a.y - m.stairOffset) < 0.06)
    assert.ok(Math.abs(prev - (a.lastY + m.lastStairOffset)) < 1e-7)
    prev = a.y + m.stairOffset
  }
  assert.ok(Math.abs(prev - 1.6) < 0.001)
})
