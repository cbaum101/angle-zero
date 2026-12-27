import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Match } from '../src/sim.ts'
import { nearby, leaveGun, markCover } from '../src/combat.ts'
function setup() {
  const m = new Match(2, 2, false, false)
  const [a, b] = m.actors
  a.spawn({ x: 0, z: 9 })
  b.spawn({ x: 0, z: 4 })
  a.shield = b.shield = 0
  a.pitch = -0.11
  return m
}
test('A hit behind thin timber loses less damage than behind thin steel. A full container blocks.', () => {
  function damage(h, d) {
    const m = setup()
    if (h) m.field.boxes.push({ x: 0, z: 7, w: 1.5, d, h })
    try {
      m.shoot(m.player)
      if (h) assert.equal(m.marks.length, 1)
      return 100 - m.actors[1].hp
    } finally {
      if (h) m.field.boxes.pop()
    }
  }
  const wood = damage(2, 0.3),
    steel = damage(2.6, 0.3)
  assert.equal(damage(0, 0), 26)
  assert.ok(wood < 26 && wood > steel && steel > 0)
  assert.equal(damage(2.6, 1.9), 0)
  assert.ok(damage(2, 1.9) < wood)
})
test('E trades the nearby primary and current ammo. Cannot reach through a wall or recover expired drops.', () => {
  const m = setup()
  const [a, b] = m.actors
  m.weapon('snip_awp')
  m.ammo[0] = 2
  m.reserve[0] = 8
  m.damage(a, b, false, 100, 0)
  assert.equal(nearby(m), undefined)
  a.z = 5.5
  m.field.boxes.push({ x: 0, z: 5, w: 1.5, d: 0.2, h: 2.1 })
  try {
    assert.equal(nearby(m), undefined)
  } finally {
    m.field.boxes.pop()
  }
  assert.equal(nearby(m).label, 'AR-7')
  m.keys.add('KeyW')
  m.action('KeyE')
  assert.equal(m.primaryLabel, 'AR-7')
  assert.equal(m.ammo[0], 20)
  assert.equal(m.drops.length, 1)
  assert.equal(m.drops[0].label, 'AWP')
  assert.ok(m.keys.has('KeyW'))
  m.action('KeyE')
  assert.equal(m.primaryLabel, 'AWP')
  assert.equal(m.ammo[0], 2)
  assert.equal(m.reserve[0], 8)
  m.elapsed = 20
  assert.equal(nearby(m), undefined)
  m.tick()
  assert.equal(m.drops.length, 0)
})
test('Headshot chime, rapid eliminations, streak and body-zone recap reflect actual damage', () => {
  const events = []
  const m = new Match(3, 2, false, false, (k) => events.push(k))
  const a = m.player,
    b = m.actors[5]
  m.damage(a, b, true, 104, 0)
  m.damage(a, m.actors[6], false, 100, 0)
  assert.equal(m.medal, 'Double kill')
  m.damage(a, m.actors[7], false, 100, 0)
  assert.match(m.medal, /Triple kill.*3 kill streak/)
  assert.deepEqual(
    events.filter((x) => x === 'streak' || x === 'head'),
    ['head', 'streak', 'streak'],
  )
  m.damage(m.actors[8], a, false, 19, 0, 0.22)
  m.damage(m.actors[8], a, false, 19, 0, 1.11)
  m.damage(m.actors[8], a, true, 100, 0)
  assert.equal(m.received.summary(8), 'Head 62 · Torso 19 · Legs 19')
  assert.equal(m.inflicted.summary(5), 'Head 100')
  assert.equal(m.recap.taken, 100)
})
test('Pool limits on impacts and dropped firearms', () => {
  const m = setup()
  for (let i = 0; i < 180; i++) {
    leaveGun(m, m.player, 'C4 Sentinel', 1)
    markCover(m, m.player, 1.61, 0, -1, 0)
  }
  assert.equal(m.drops.length, 16)
  assert.equal(m.marks.length, 80)
})
test('Shotgun range affects damage', () => {
  const m = setup()
  m.weapon('shot_nova')
  const [a, b] = m.actors
  a.z = 18
  a.pitch = -0.035
  m.shoot(a)
  assert.ok(b.hp > 0 && b.hp < 100)
  a.z = 8
  a.pitch = -0.14
  m.recoil = 0
  m.shoot(a)
  assert.equal(b.hp, 0)
})
test('Warm-up cycles moving, timed reaction, angular recoil and back to free practice with no scoring changes in reaction', () => {
  const m = setup()
  m.action('KeyT')
  assert.equal(m.training.mode, 1)
  const b = m.actors[1]
  for (let i = 0; i < 90; i++) m.tick()
  assert.ok(b.speed > 0)
  m.action('KeyT')
  assert.equal(m.training.mode, 2)
  assert.equal(b.hp, 0)
  m.press()
  m.tick()
  m.primary = false
  assert.equal(m.training.attempts, 1)
  assert.equal(m.training.feedback, 'Early shot')
  for (let i = 0; i < 320 && !m.training.active; i++) m.tick()
  assert.ok(m.training.active)
  for (let i = 0; i < 24; i++) m.tick()
  m.player.yaw = Math.atan2(m.player.x - b.x, m.player.z - b.z)
  m.press()
  m.tick()
  m.primary = false
  assert.equal(m.training.hits, 1)
  assert.ok(m.training.last >= 200 && m.training.last < 215)
  assert.equal(m.player.kills, 0)
  assert.equal(b.hp, 0)
  m.action('KeyT')
  m.press()
  for (let i = 0; i < 48; i++) m.tick()
  assert.equal(m.training.mode, 3)
  assert.ok(m.training.plot.length >= 4)
  assert.ok(m.training.plot.at(-1)[1] > 0)
  m.primary = false
  for (let i = 0; i < 120; i++) m.tick()
  m.press()
  m.tick()
  assert.equal(m.training.plot.length, 1)
  m.action('KeyT')
  assert.equal(m.training.mode, 0)
  assert.equal(m.moving, false)
  assert.equal(b.hp, 100)
})
test('Training is disabled in solo imports and other combat modes', () => {
  for (const mode of [0, 1, 2, 3, 4]) {
    const m = new Match(mode, 1, true, true)
    if (mode === 2) m.actors.length = 1
    m.action('KeyT')
    assert.equal(m.training.mode, 0)
  }
})
