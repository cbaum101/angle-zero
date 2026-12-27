import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Match } from '../src/sim.ts'

for (const team of [0, 1])
  for (const direction of [-1, 1]) {
    test('Crossline gallery stair ascent and descent, side ' + team + ', direction ' + direction, () => {
      const m = new Match(2, 2, false, false, undefined, 0, team)
      const p = m.player
      p.spawn({ x: 0, z: (team ? -1 : 1) * 18.45 })
      m.keys.add(direction > 0 ? 'KeyD' : 'KeyA')
      const heights = new Set()
      const walk = () => {
        for (let i = 0; i < 350; i++) {
          m.tick()
          heights.add(Math.round(p.y * 100))
          assert.ok(p.ground && m.field.free(p.x, p.z, p.y))
        }
      }
      walk()
      assert.equal(heights.size, 13)
      assert.ok(Math.abs(p.x) > 13 && Math.abs(p.y - 2.52) < 0.001)
      m.keys.clear()
      m.keys.add(direction > 0 ? 'KeyA' : 'KeyD')
      heights.clear()
      walk()
      assert.equal(heights.size, 13)
      assert.ok(Math.abs(p.x) < 2 && p.y === 0)
    })
  }
test('Crossline crate banks block walking but permit a jump onto the first low pallet', () => {
  const m = new Match(2, 2, false, false)
  const p = m.player
  p.spawn({ x: 2.49, z: 13.5 })
  m.keys.add('KeyW')
  for (let i = 0; i < 110; i++) m.tick()
  assert.ok(p.ground && p.y === 0 && p.z > 11)
  m.keys.add('Space')
  m.tick()
  m.keys.delete('Space')
  for (let i = 0; i < 68; i++) m.tick()
  assert.ok(p.ground && Math.abs(p.y - 1.06) < 0.001)
})
test('Crossline stacked centerpiece matches the two cargo units and blocks both upper views', () => {
  const m = new Match(3, 2, false, false)
  assert.equal(m.field.cover(0, 4.13, 18, 0, 0, -1), 16.775)
  assert.ok(m.field.free(3.2, 0))
})
