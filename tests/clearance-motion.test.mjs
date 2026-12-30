import test from 'node:test'
import assert from 'node:assert/strict'
import { Actor, Match, step } from '../src/sim.ts'
import { locomotion } from '../src/locomotion.ts'
import { Duel } from '../server/duel.mjs'

test('A right-angle strafe from a run accelerates identically to either side at every heading', () => {
  const forward = new Set(['KeyW'])
  function lateral(yaw, direction) {
    const p = new Actor(0)
    p.yaw = yaw
    for (let i = 0; i < 60; i++) locomotion(p, forward, step, 5)
    locomotion(p, new Set([direction]), step, 5)
    return p.vx * Math.cos(yaw) - p.vz * Math.sin(yaw)
  }
  const expected = lateral(0, 'KeyD')
  assert.ok(expected > 0)
  for (let i = -90; i <= 90; i++) {
    const yaw = i / 10
    for (const direction of ['KeyA', 'KeyD']) {
      const speed = lateral(yaw, direction)
      assert.ok(
        Math.abs(speed - (direction === 'KeyD' ? expected : -expected)) < 1e-9,
        JSON.stringify({ yaw, direction, speed, expected }),
      )
    }
  }
})

for (const sign of [-1, 1]) {
  for (const online of [false, true]) {
    test(
      'Construction stair ' +
        sign +
        ' · releasing crouch still permits a safe exit ' +
        (online ? 'in a server duel' : 'locally'),
      () => {
        const duel = online ? new Duel(6, () => {}) : null
        const m = duel?.games[0] ?? new Match(0, 1, false, false, undefined, 6)
        const a = m.player
        a.spawn({ x: sign * 2.86, z: sign * 5.3, y: 0 })
        const yaw = sign === 1 ? 0 : Math.PI
        const move = (keys, ticks) => {
          a.yaw = yaw
          m.keys = new Set(keys)
          for (let i = 0; i < ticks; i++) {
            if (duel) {
              if (i % 20 === 0)
                duel.input(0, { seq: duel.tick + 1, round: m.round, keys, slot: 0, yaw, pitch: 0 })
              duel.advance()
            } else m.control(a, step)
            const ceiling = m.field.terrain.ceiling(a.x, a.z, a.y, 0.33)
            assert.ok(a.view + 0.17 <= ceiling + 1e-6)
            assert.ok(m.field.fits(a.x, a.z, a.y, 0.33, a.eye + 0.17))
          }
        }
        move(['KeyC', 'KeyW'], 160)
        assert.ok(a.eye < 1.1 && Math.abs(a.z) < 3.6)
        move(['KeyS'], 120)
        assert.ok(sign * a.z > 5, 'stuck backing out from under stairs at ' + a.z)
        assert.ok(a.eye > 1.6 && a.ground && a.y === 0)
      },
    )
  }
}
