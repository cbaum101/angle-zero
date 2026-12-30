import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Match, step } from '../src/sim.ts'
import { fields, primaryId } from '../src/field.ts'
const warm = () => new Match(2, 2, false, false)
function run(m, t) {
  for (let i = 0; i < Math.round(t / step); i++) m.tick()
}
test('the two team-symmetric launch arenas, all duel pairs have clearance, cover and reachable opponent', () => {
  for (const [map, field] of fields.slice(0, 2).entries()) {
    assert.ok(field.cover(0, 1.65, field.d - 2, 0, 0, -1) < field.d)
    for (const o of field.boxes)
      assert.ok(field.boxes.some((b) => b.x === (map === 0 ? o.x : -o.x) && b.z === -o.z && b.w === o.w && b.d === o.d && b.h === o.h))
    const m = new Match(0, 2, false, true, undefined, map)
    for (const p of field.pairs) {
      m.reset()
      m.player.spawn(p)
      m.actors[1].spawn({ x: -p.x, z: -p.z })
      assert.ok(!m.visible(...m.actors))
      for (const a of m.actors) assert.ok(field.free(a.x, a.z, 0, 0.8))
      for (let i = 0; i < 1200 && !m.actors[1].seen; i++) m.tick()
      assert.ok(m.actors[1].seen)
    }
  }
})
test('randomized side assignments, symmetric duel and safe FFA separation', () => {
  for (let map = 0; map < 2; map++)
    for (let side = 0; side < 2; side++) {
      const starts = new Set()
      for (let i = 0; i < 100; i++) {
        const m = new Match(0, 2, false, true, undefined, map, side)
        const [a, b] = m.actors
        assert.ok(a.z * (side ? -1 : 1) > 0)
        assert.equal(a.z, -b.z)
        assert.equal(a.x, -b.x)
        starts.add(a.x + ',' + a.z)
        const f = new Match(1, 2, true, true, undefined, map, side)
        for (const p of f.actors) {
          assert.ok(f.field.free(p.x, p.z))
          for (const q of f.actors) if (p !== q) assert.ok(Math.hypot(q.x - p.x, q.z - p.z) > 4.95)
        }
      }
      assert.ok(starts.size > 10)
    }
})
test('100 repeated jumps and strafes never penetrate ground or boundary', () => {
  const m = warm()
  m.keys = new Set(['Space', 'KeyW', 'KeyD'])
  for (let i = 0; i < 10000; i++) {
    m.tick()
    const a = m.player
    assert.ok(a.y >= 0 && m.field.free(a.x, a.z, a.y))
    if (i % 400 === 0) a.yaw += 1.71
  }
})
test('knife movement faster, counter-strafe and crouch settle quickly', () => {
  const a = warm(),
    b = warm()
  b.player.z = b.player.lastZ = a.player.z
  b.switch(2)
  for (const m of [a, b]) {
    m.keys.add('KeyW')
    run(m, 0.7)
  }
  assert.ok(b.player.z < a.player.z)
  b.keys = new Set(['KeyS', 'KeyC'])
  run(b, 0.23)
  assert.ok(b.player.vz > 0 && b.player.eye < 1.06)
})
test('inspect canceled by fire, reload by switching, no free ammo', () => {
  const m = warm()
  run(m, 1.2)
  m.action('KeyF')
  run(m, 0.4)
  assert.ok(m.inspect > 0)
  m.tap = true
  m.tick()
  assert.equal(m.player.kills, 1)
  assert.equal(m.inspect, 0)
  m.action('KeyR')
  run(m, 0.4)
  m.switch(1)
  m.switch(0)
  assert.equal(m.reload, 0)
  assert.equal(m.ammo[0], 29)
  m.action('KeyR')
  run(m, 2.1)
  assert.equal(m.ammo[0], 30)
  assert.equal(m.reserve[0], 89)
})
test('warm-up target respawns without attacking', () => {
  const m = warm()
  run(m, 1)
  m.tap = true
  m.tick()
  assert.equal(m.actors[1].hp, 0)
  run(m, 12)
  assert.equal(m.actors[1].hp, 100)
  assert.equal(m.player.hp, 100)
})
test('duel ends at 13 after result hold, timeout awards no kills', () => {
  const m = new Match(0, 2, false, true)
  m.clock = 0.002
  run(m, 2.3)
  assert.equal(m.round, 2)
  assert.equal(m.player.kills, 0)
  for (let i = 0; i < 13; i++) {
    m.player.spawn({ x: 0, z: 11 })
    const b = m.actors[1]
    b.shield = 0
    b.x = 0
    b.z = 4
    m.tap = true
    m.tick()
    run(m, 2.2)
  }
  assert.equal(m.player.kills, 13)
  assert.ok(m.over && m.victory)
})
test('deathmatch score, respawn and timer', () => {
  const m = new Match(1, 0, true, true)
  const a = m.player
  a.hp = 0
  run(m, 0.1)
  assert.equal(a.hp, 100)
  m.clock = 0.05
  run(m, 0.1)
  assert.ok(m.over)
  const n = new Match(1, 0, false, true)
  n.player.kills = 14
  n.player.spawn({ x: 0, z: 11 })
  n.actors[1].x = 0
  n.actors[1].z = 4
  n.actors[1].shield = 0
  n.tap = true
  n.tick()
  assert.equal(n.player.kills, 15)
  assert.ok(n.over && n.victory)
})
test('trigger snapshots aim even if mouse moves again before the next tick', () => {
  const m = warm()
  run(m, 1.1)
  m.press()
  m.primary = false
  m.player.pitch = 1.49
  m.player.yaw = 0.38
  m.tick()
  assert.equal(m.player.kills, 1)
  assert.equal(m.ammo[0], 29)
})
function blade(heavy, x = 0, z = 2, playerZ = 3.5, map = 0) {
  const m = new Match(2, 2, false, false, undefined, map)
  m.player.spawn({ x: 0, z: playerZ })
  m.actors[1].spawn({ x, z })
  m.switch(2)
  run(m, 1.2)
  if (heavy) m.rightPress()
  else m.press()
  m.primary = m.secondary = false
  run(m, 0.1)
  assert.ok(m.swing > 0)
  assert.equal(m.hits, 0)
  return m
}
test('slice and thrust each land once at their own contact time, across both arenas', () => {
  for (let map = 0; map < 2; map++)
    for (const heavy of [true, false]) {
      const m = blade(heavy, 0, 2, 3.5, map)
      run(m, 0.102)
      assert.equal(m.hits, heavy ? 0 : 1)
      run(m, 0.55)
      assert.equal(m.hits, 1)
      assert.equal(m.actors[1].hp, heavy ? 0 : 45)
      assert.equal(m.shots, 1)
      assert.equal(m.swing, 0)
    }
})
test('knife fan catches a lateral target, thrust misses, switch cancels, neither reaches through cover', () => {
  for (const heavy of [true, false]) {
    const arc = blade(heavy, 0.82)
    run(arc, 0.61)
    assert.equal(arc.hits, heavy ? 0 : 1)
    for (const m of [blade(heavy, 0, 0.8), blade(heavy, 0, 5)]) {
      run(m, 0.62)
      assert.equal(m.hits, 0)
    }
    const interrupt = blade(heavy)
    interrupt.switch(1)
    run(interrupt, 0.5)
    assert.equal(interrupt.hits, 0)
    const wall = blade(heavy, 0, -1.4, 1.4)
    // Use a short artificial blocker so the obstacle matters independently of reach.
    wall.field.boxes.push({ x: 0, z: 2.75, w: 2, d: 0.14, h: 2 })
    try {
      const near = blade(heavy)
      run(near, 0.62)
      assert.equal(near.hits, 0)
    } finally {
      wall.field.boxes.pop()
    }
  }
})
test('both factions can choose matching rifle and sniper stats in every mode with no ammo refill exploit', () => {
  for (let map = 0; map < 2; map++)
    for (let side = 0; side < 2; side++)
      for (let mode = 0; mode < 4; mode++) {
        const m = new Match(mode, 0, false, false, undefined, map, side)
        assert.equal(m.primaryModel, primaryId(side, false))
        m.ammo[0] = 21
        assert.ok(m.buy(true))
        assert.equal(m.ammo[0], 5)
        assert.equal(m.primaryModel, primaryId(side, true))
        m.rightPress()
        run(m, 0.4)
        assert.ok(m.scoped)
        m.press()
        m.tick()
        assert.equal(m.ammo[0], 4)
        m.buy(false)
        assert.equal(m.ammo[0], 21)
        assert.equal(m.scoped, false)
        m.buy(true)
        assert.equal(m.ammo[0], 4)
        assert.ok(m.player.cool > 1)
        m.switch(2)
        m.switch(0)
        assert.equal(m.ammo[0], 4)
      }
})
test('scoped torso shot kills, scope exits on reload, reserve is conserved', () => {
  const m = warm()
  m.buy(true)
  m.rightPress()
  run(m, 1.2)
  m.player.pitch = -0.04
  m.press()
  m.tick()
  assert.equal(m.player.kills, 1)
  m.primary = m.secondary = false
  m.action('KeyR')
  run(m, 0.23)
  assert.ok(!m.scoped)
  run(m, 2.8)
  assert.equal(m.ammo[0], 5)
  assert.equal(m.reserve[0], 19)
})
