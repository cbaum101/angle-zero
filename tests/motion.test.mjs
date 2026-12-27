import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Actor, Match, HOP, step } from '../src/sim.ts'
import { locomotion } from '../src/locomotion.ts'

test('A timed counter-strafe regains full accuracy earlier than neutral braking without a velocity snap', () => {
  for (const code of ['KeyD', 'KeyA']) {
    const steps = (reverse) => {
      const m = new Match(2, 1, false, false)
      const a = m.player
      m.keys.add(code)
      for (let i = 0; i < 48; i++) locomotion(a, m.keys, step, 5)
      assert.ok(Math.abs(a.speed - 5) < 1e-6)
      m.keys.clear()
      if (reverse) m.keys.add(code === 'KeyD' ? 'KeyA' : 'KeyD')
      let i = 0
      while (m.movementError && ++i < 100) locomotion(a, m.keys, step, 5)
      assert.equal(m.movementError, 0)
      assert.ok(i > 2)
      return i
    }
    const active = steps(true),
      passive = steps(false)
    console.log({ code, active, passive })
    assert.ok(active < passive / 2)
  }
})
test('Normalized diagonal speed, jump arc, unassisted airborne momentum, consecutive hops', () => {
  const a = new Actor(0)
  const keys = new Set(['KeyW', 'KeyD'])
  for (let i = 0; i < 48; i++) locomotion(a, keys, step, 5)
  assert.ok(Math.abs(a.speed - 5) < 1e-6)
  keys.clear()
  keys.add('Space')
  for (let jump = 0; jump < 4; jump++) {
    let h = 0,
      peak = 0,
      t = 0
    do {
      locomotion(a, keys, step, 5)
      a.vy -= 19 * step
      h += a.vy * step
      peak = Math.max(peak, h)
      a.ground = h <= 0
      assert.ok(Math.abs(a.speed - 5) < 1e-6)
      assert.ok(++t < 100)
    } while (!a.ground)
    assert.ok(peak > 1.2 && peak < 1.26)
    assert.ok(t >= 86 && t <= 89)
  }
})
test('Synchronized air turns increase forward momentum with a bounded projection and speed cap', () => {
  const a = new Actor(0)
  a.ground = false
  a.vz = -5
  const keys = new Set(['KeyD'])
  for (let i = 0; i < 450; i++) {
    a.yaw = Math.atan2(-a.vx, -a.vz) - 0.016
    locomotion(a, keys, step, 5)
    const dot = a.vx * Math.cos(a.yaw) - a.vz * Math.sin(a.yaw)
    assert.ok(dot < 0.761 && a.speed <= 8.20001)
  }
  assert.ok(a.speed >= 8.19)
})
test('Highline sync gain is independent of mouse event batching at 30, 60 and 120 Hz', () => {
  const steer = (spacing) => {
    const m = new Match(HOP, 1, false, false)
    m.keys.add('Space')
    m.keys.add('KeyW')
    m.tick()
    m.keys.delete('KeyW')
    m.keys.add('KeyD')
    for (let t = 0; t < 32; t++) {
      if (t % spacing === 0) m.player.yaw -= spacing * 0.018
      m.tick()
    }
    return m.player.speed
  }
  const expected = steer(1)
  assert.ok(expected > 7.6)
  for (const stepSize of [2, 4]) assert.ok(Math.abs(steer(stepSize) - expected) < 1e-6)
})
