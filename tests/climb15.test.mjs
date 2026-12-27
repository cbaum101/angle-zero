import test from 'node:test'
import assert from 'node:assert/strict'
import { Match, step } from '../src/sim.ts'
import { ladders } from '../src/ladder.ts'
import { maps } from '../src/field.ts'

for (const l of ladders)
  for (const reverse of [true, false]) {
    test(
      maps[l.map] + ' ladder at ' + l.x + ', ' + l.z + (reverse ? ' back down' : ' face outward and descend'),
      () => {
        const m = new Match(0, 1, false, false, undefined, l.map),
          a = m.player
        m.actors.length = 1
        const x = l.x - l.d * 0.69
        a.spawn({ x, z: l.z, y: m.field.floor(x, l.z) })
        a.yaw = (-Math.PI / 2) * l.d
        const climb = (key, y) => {
          m.keys.clear()
          m.keys.add(key)
          let active = false
          for (let i = 0; i < 480; i++) {
            m.control(a, step)
            if (a.ladder >= 0) active = true
            assert.ok(m.field.fits(a.x, a.z, a.y), JSON.stringify({ i, x: a.x, z: a.z, y: a.y }))
            if (active && a.ladder === -1) break
          }
          assert.ok(
            active && a.ground && a.ladder === -1 && Math.abs(a.y - y) < 0.01,
            JSON.stringify([a.x, a.y, a.z]),
          )
          assert.ok(Math.abs(m.field.floor(a.x, a.z, a.y + 0.01) - y) < 0.01)
        }
        climb('KeyW', l.high)
        if (!reverse) a.yaw *= -1
        climb(reverse ? 'KeyS' : 'KeyW', l.low)
      },
    )
  }
for (let map = 0; map <= 6; map++)
  test(maps[map] + ' crouch jump adds about 19 cm only at takeoff', () => {
    const m = new Match(0, 1, false, false, undefined, map),
      a = m.player
    const spawn = { x: a.x, z: a.z, y: a.y }
    const jump = (key, late = false) => {
      a.spawn(spawn)
      m.keys.clear()
      m.keys.add('Space')
      let top = 0
      for (let i = 0; i < 115; i++) {
        if (key && i === (late ? 5 : 0)) m.keys.add(key)
        m.control(a, step)
        m.keys.delete('Space')
        top = Math.max(top, a.y - spawn.y)
      }
      assert.ok(a.ground)
      return top
    }
    const normal = jump()
    assert.ok(normal > 1.23 && normal < 1.26)
    for (const key of ['KeyC', 'ControlLeft', 'ControlRight']) {
      assert.equal(jump(key, true), normal)
      const bonus = jump(key) - normal
      assert.ok(bonus > 0.18 && bonus < 0.2)
    }
  })
for (const l of ladders)
  test(maps[l.map] + ' midway hold, reverse and release ' + l.x, () => {
    const m = new Match(0, 1, false, false, undefined, l.map),
      a = m.player
    m.actors.length = 1
    a.spawn({ x: l.x - l.d * 0.6, z: l.z, y: l.low })
    a.yaw = (-Math.PI / 2) * l.d
    function input(key, n) {
      m.keys.clear()
      if (key) m.keys.add(key)
      for (let i = 0; i < n; i++) m.control(a, step)
    }
    input('KeyW', 92)
    const y = a.y
    assert.ok(a.ladder >= 0 && y > l.low + 1)
    input('', 120)
    assert.equal(a.y, y)
    input('KeyS', 25)
    assert.ok(a.y < y - 0.5)
    input('Space', 1)
    assert.equal(a.ladder, -1)
    input('', 130)
    assert.ok(a.ground && a.y < l.low + 0.3)
  })
