import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Match } from '../src/sim.ts'
const advance = (m, count) => {
  for (let i = 0; i < count; i++) m.tick()
}
for (const team of [0, 1]) {
  test('4 torso hits or one headshot on a fresh target, team ' + team, () => {
    const m = new Match(2, 2, false, false, undefined, 0, team)
    advance(m, 125)
    const [p, b] = m.actors
    const impacts = []
    m.blood = (a, v, h, y) => impacts.push([a.id, v.id, h, y])
    p.pitch = Math.atan2(-0.56, Math.abs(p.z - b.z))
    for (const hp of [74, 48, 22, 0]) {
      m.tap = true
      m.tick()
      assert.equal(b.hp, hp)
      advance(m, 14)
    }
    assert.equal(m.feed.length, 1)
    assert.equal(m.feed[0].head, false)
    assert.equal(m.feed[0].label, m.primaryLabel)
    assert.equal(impacts.length, 4)
    m.reset()
    advance(m, 125)
    m.tap = true
    m.tick()
    assert.equal(b.hp, 0)
    assert.equal(m.feed[1].head, true)
    assert.ok(m.xp > 0)
    advance(m, 490)
    assert.equal(m.feed.length, 1)
    advance(m, 150)
    assert.equal(m.feed.length, 0)
  })
  test('Q interrupts inspection, swap preserves ammo, team ' + team, () => {
    const m = new Match(2, 2, false, false, undefined, 1, team)
    m.action('KeyF')
    m.action('KeyQ')
    assert.equal(m.slot, 1)
    assert.equal(m.inspect, 0)
    m.ammo[1] = 7
    m.action('Digit3')
    m.action('KeyQ')
    assert.equal(m.slot, 1)
    m.action('KeyQ')
    assert.equal(m.slot, 1)
    assert.equal(m.ammo[1], 7)
    assert.equal(m.pistolLabel, team ? 'S-9 Compact' : 'S-9 Silent')
  })
}
test('kill feed retains latest five independent events', () => {
  const m = new Match(2, 2, false, false)
  for (let i = 0; i < 7; i++) {
    m.reset()
    m.actors[1].shield = 0
    m.tap = true
    m.tick()
  }
  assert.equal(m.player.kills, 7)
  assert.equal(m.feed.length, 5)
  assert.equal(m.feed[0].killer, m.player)
  assert.ok(m.feed[4].until > m.feed[0].until)
})
