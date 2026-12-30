import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Match, HOP, ladderGuns } from '../src/sim.ts'
import { Horde } from '../src/horde.ts'
import { runRoute } from './route.mjs'
test('Gun Run advances through fifteen distinct guns, locks swaps and retains movement', () => {
  const m = new Match(1, 1, true, false)
  m.setDeathRule(1)
  m.keys.add('KeyW')
  assert.equal(new Set(ladderGuns).size, 15)
  for (const id of ladderGuns) {
    m.action('Digit3')
    assert.equal(m.buy(true), false)
    assert.equal(m.utility.enabled(m), false)
    assert.equal(m.loadout[m.slot].id, id)
    assert.ok(m.keys.has('KeyW'))
    const b = m.actors[1]
    b.hp = 100
    m.damage(m.player, b, true, 100, m.slot)
  }
  assert.ok(m.over && m.victory)
})
test('Headshots only applies to bots and players. Other modes stay unchanged', () => {
  const m = new Match(1, 1, true, false)
  m.setDeathRule(2)
  for (const [a, b] of [
    [m.player, m.actors[1]],
    [m.actors[1], m.player],
  ]) {
    m.damage(a, b, false, 100, 0)
    assert.equal(b.hp, 100)
    m.damage(a, b, true, 45, 0)
    assert.equal(b.hp, 55)
  }
  for (const mode of [0, 2, 3, HOP]) {
    const match = new Match(mode, 1, true, false)
    match.setDeathRule(2)
    assert.equal(match.deathRule, 0)
  }
})
test('All twenty practice checkpoints reset safely. First gate ends practice', () => {
  for (const night of [true, false])
    for (let i = 0; i < 10; i++) {
      const m = new Match(HOP, 1, false, false, undefined, 0, 0, false, 100, false, night)
      m.hop.train(m.player, i)
      m.action('KeyR')
      m.tick()
      assert.equal(m.hop.level, i)
      assert.ok(m.player.ground)
      if (!night && !i) {
        runRoute(m)
        assert.ok(m.over)
        assert.equal(m.hop.splits.length, 1)
      }
    }
})
test('Solo supplies grant timed buffs, refill reserves and heal without affecting co-op', () => {
  const m = new Match(3, 1, true, false),
    h = new Horde(m)
  const eight = () => {
    for (let i = 0; i < 8; i++) h.reward(false, true, false)
  }
  eight()
  const before = h.cash
  h.reward(false, false, false)
  assert.equal(h.cash - before, 20)
  m.elapsed = 21
  m.reserve[1] = 0
  eight()
  assert.equal(m.reserve[1], m.spec(1).reserve)
  eight()
  const b = m.actors[1]
  b.hp = 100
  m.damage(m.player, b, false, 10, 1)
  assert.equal(b.hp, 80)
  m.elapsed += 16
  m.damage(m.player, b, false, 10, 1)
  assert.equal(b.hp, 70)
  m.player.hp = 15
  h.power = 88
  eight()
  assert.equal(m.player.hp, 100)
  assert.equal(h.power, 100)
  const coop = new Horde(new Match(3, 1, true, false), true)
  for (let i = 0; i < 10; i++) coop.reward(false, true, false)
  assert.equal(coop.supplyKills, 0)
})
