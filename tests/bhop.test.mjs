import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Actor, HOP, Match, step } from '../src/sim.ts'
import { HopRun } from '../src/bhop.ts'
import { pads } from '../src/course.ts'

function setup(match) {
  const p = match ? match.player : new Actor(0)
  const run = match ? match.hop : new HopRun(p)
  const keys = match ? match.keys : new Set()
  function input(count, ...controls) {
    keys.clear()
    for (const code of controls) keys.add(code)
    for (let i = 0; i < count; i++) {
      if (match) match.tick()
      else run.tick(p, keys, step)
    }
  }
  return { p, run, input }
}

test('Full route can be completed with keyboard and yaw inputs, visiting every platform', () => {
  const match = new Match(HOP, 2, false, false)
  const { p, run, input } = setup(match)
  assert.equal(match.actors.length, 1)
  assert.equal(match.slot, 2)
  // Approach and brake before choosing each launch point. Never teleport or set velocity.
  for (let i = 1; i < pads.length; i++) {
    const target = pads[i]
    input(30)
    const point = Math.atan2(p.x - target.x, p.z - target.z)
    const delta = Math.atan2(Math.sin(point - p.yaw), Math.cos(point - p.yaw))
    for (let tick = 0; tick < 24; tick++) {
      p.yaw += delta / 24
      input(1)
    }
    const high = target.h > p.y
    const distance = target.start ? target.d / 2 + 2 : high ? 3.45 : p.y > target.h ? 4.8 : 3.76
    let approach = 0
    while (Math.hypot(p.x - target.x, p.z - target.z) > distance && approach++ < 180) input(1, 'KeyW', 'ShiftLeft')
    assert.ok(approach < 180, 'approach ' + i)
    const ctrl = high ? ['KeyC'] : []
    for (let t = 0; t < 120; t++) {
      input(1, 'KeyW', 'Space', ...ctrl, ...(t > 49 && !high ? ['ShiftLeft'] : []))
      if (run.landed || run.falls) break
    }
    assert.equal(run.standing, i, 'Expected tile ' + i + ' at ' + [p.x, p.y, p.z])
    assert.equal(run.falls, 0)
    assert.equal(run.level, target.level)
  }
  assert.ok(run.finished && match.over && match.victory)
  assert.equal(run.level, 10)
  assert.equal(run.splits.length, 10)
  assert.ok(run.splits.every((time, i) => time > (run.splits[i - 1] ?? 0)))
  assert.equal(run.splits.at(-1), run.time)
  const elapsed = run.time
  input(120, 'KeyW', 'Space')
  assert.equal(run.time, elapsed)
})

test('Timer waits for input. Holding Space repeats without drifting or timing out on a start', () => {
  const { p, run, input } = setup()
  input(260)
  assert.equal(run.started, false)
  assert.equal(run.time, 0)
  for (let i = 0; i < 9; i++) {
    input(35, 'Space')
    assert.ok(Math.abs(p.y - 0.9) < 1e-6)
    input(35, 'Space')
    assert.ok(p.ground && run.landed)
  }
  assert.equal(run.falls, 0)
  assert.equal(run.dwell, 0)
  assert.equal(p.speed, 0)
  assert.ok(Math.abs(run.time - 9 * 70 * step) < 1e-6)
})

test('W and Space clear the first stage. Falling and restarting keep checkpoint and time', () => {
  const { p, run, input } = setup()
  input(490, 'Space', 'KeyW')
  assert.equal(run.level, 1)
  assert.equal(run.standing, 7)
  const elapsed = run.time,
    splits = run.splits.slice()
  input(102, 'KeyW')
  input(120)
  assert.equal(run.falls, 1)
  assert.equal(run.resetReason, 'fall')
  assert.equal(run.level, 1)
  assert.equal(p.speed, 0)
  assert.equal(p.lastX, p.x)
  assert.equal(p.lastZ, p.z)
  assert.ok(p.ground)
  input(14, 'Space', 'KeyD')
  run.reset(p)
  assert.equal(run.resetReason, 'restart')
  assert.equal(run.falls, 1)
  assert.equal(run.level, 1)
  assert.deepEqual(run.splits, splits)
  assert.ok(run.time > elapsed)
})

for (const jump of [false, true])
  test('Three second timeout when ' + (jump ? 'bouncing repeatedly' : 'waiting') + ' on one tile', () => {
    const { p, run, input } = setup()
    input(70, 'Space', 'KeyW')
    assert.equal(run.standing, 1)
    input(30) // Brake before turning the jump back on.
    const controls = jump ? ['Space'] : []
    input(330, ...controls)
    assert.equal(run.falls, 0)
    input(1, ...controls)
    assert.equal(run.falls, 1)
    assert.equal(run.resetReason, 'timeout')
    assert.equal(run.standing, 0)
    assert.equal(p.x, 0)
    assert.equal(p.z, 0)
    assert.equal(p.speed, 0)
  })

test('Only crouching reaches raised platforms, with both C and Control bindings', () => {
  for (const ctrl of [null, 'ControlLeft', 'ControlRight', 'KeyC']) {
    const { p, run, input } = setup()
    const wall = pads.findIndex((tile) => tile.h > 1)
    const prev = pads[wall - 1]
    // Separate contact fixture for each crouch key.
    run.level = prev.level
    run.standing = wall - 1
    p.x = prev.x
    p.z = prev.z
    input(55, 'Space', 'KeyW', ...(ctrl ? [ctrl] : []))
    assert.equal(run.standing === wall, !!ctrl)
    if (!ctrl) assert.ok(p.z >= pads[wall].z + pads[wall].d / 2)
  }
})

test('Synchronized strafe gains speed. Coasting preserves it. Side walls stop lateral travel', () => {
  const { p, input } = setup()
  input(3, 'Space', 'KeyW')
  for (let n = 0; n < 36; n++) {
    p.yaw -= 0.018
    input(1, 'KeyD', 'Space')
  }
  assert.ok(p.speed > 7.5 && p.speed <= 12)
  const speed = p.speed
  input(5)
  assert.ok(Math.abs(p.speed - speed) < 1e-6)
  input(130, 'KeyD')
  assert.ok(Math.abs(p.x) < 5)
})

import {hopLevel,startXP} from '../src/rank.ts'
test('Highline awards full levels without losing partial progress or exceeding 100',()=>{
 const profile={points:startXP(98)+12,wallet:{credits:0}}
 assert.equal(hopLevel(profile),true)
 assert.equal(profile.points,startXP(99)+12)
 assert.equal(hopLevel(profile),true)
 assert.equal(hopLevel(profile),false)
 assert.equal(profile.points,startXP(100)+12)
 assert.equal(profile.wallet.credits,100)
})
