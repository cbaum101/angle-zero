import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Match, HOP } from '../src/sim.ts'
import { makeWallet, payout } from '../src/vault.ts'
test('Highline is knife only and isolated from scored rewards', () => {
  const m = new Match(HOP, 2, false, false, undefined, 1, 1, true)
  assert.equal(m.sceneId, 2)
  assert.equal(m.buy(false), false)
  for (const code of ['KeyQ', 'Digit1', 'Digit2']) m.action(code)
  assert.equal(m.slot, 2)
  m.action('KeyF')
  m.tick()
  assert.ok(m.inspect > 0)
  m.press()
  m.tick()
  assert.ok(m.swing > 0)
  assert.equal(m.inspect, 0)
  m.clear()
  for (let i = 0; i < 80; i++) m.tick()
  m.rightPress()
  m.tick()
  assert.ok(m.heavy && m.swing > 0)
  assert.equal(m.hop.time, 0)
  m.over = m.victory = true
  const p = { points: 0, passXP: 0, season: Date.now(), wallet: makeWallet() }
  const original = structuredClone(p)
  payout(m, p)
  assert.deepEqual(p, original)
})
test('Right click only zooms a sidearm or scoped primary', () => {
  const m = new Match(2, 1, false, false)
  m.rightPress()
  for (let i = 0; i < 60; i++) m.tick()
  assert.equal(m.aim, 0)
  m.buy(true)
  m.rightPress()
  for (let i = 0; i < 60; i++) m.tick()
  assert.ok(m.scoped)
  m.action('KeyQ')
  m.rightPress()
  for (let i = 0; i < 60; i++) m.tick()
  assert.ok(!m.scoped && m.aim > 0.9)
})
test('Recap counts effective damage only against the killer, clearing after respawn', () => {
  const m = new Match(3, 0, false, false)
  const p = m.player,
    bot = m.actors[7]
  m.damage(p, bot, false, 26, 0)
  m.damage(m.actors[8], p, false, 10, 0)
  m.damage(bot, p, false, 26, 0)
  m.damage(bot, p, true, 104, 0)
  assert.deepEqual(m.recap, { killer: bot.name, weapon: m.feed[0].label, taken: 90, given: 26, head: true })
  for (let i = 0; i < 190; i++) m.tick()
  assert.ok(m.player.hp && !m.recap)
})
import { runRoute } from './route.mjs'
test('Continuous W + Space with steering reaches every pad without braking', () => {
  const m = new Match(HOP, 1, false, false)
  assert.deepEqual(runRoute(m), { jumps: 98, tiles: 90 })
  assert.equal(m.hop.falls, 0)
  assert.ok(m.over && m.victory)
  assert.equal(Math.round(m.hop.time * 1000), 56967)
})
