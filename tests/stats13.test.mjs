import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Match } from '../src/sim.ts'
import { makeWallet, payout, restore } from '../src/vault.ts'
import { emptyStats } from '../src/stats.ts'

test('career tracks completed combat only, rifle category and headshot eliminations', () => {
  const p = { points: 29, wallet: makeWallet(), season: Date.now(), passXP: 0 }
  const m = new Match(3, 2, false, false)
  m.damage(m.player, m.actors[5], true, 20, 0)
  m.damage(m.player, m.actors[5], false, 100, 0)
  m.damage(m.player, m.actors[6], true, 100, 1)
  assert.ok(m.weapon('snip_awp'))
  m.damage(m.player, m.actors[7], false, 100, 0)
  m.damage(m.actors[8], m.player, false, 100, 0)
  payout(m, p)
  assert.deepEqual(p.wallet.stats, emptyStats())
  m.finish()
  m.victory = true
  payout(m, p)
  payout(m, p)
  const copy = restore(JSON.parse(JSON.stringify(p.wallet)))
  assert.deepEqual(copy.stats, {
    matches: 1,
    wins: 1,
    kills: 3,
    deaths: 1,
    headshots: 1,
    assists: 0,
    bestStreak: 3,
    bestKills: 3,
    bestRifle: 1,
    rifleKills: 1,
    highestLevel: 2,
  })
  const practice = new Match(2, 2, false, false)
  practice.finish()
  payout(practice, p)
  assert.deepEqual(p.wallet.stats, copy.stats)
  const loss = new Match(0, 2, false, false)
  loss.finish()
  payout(loss, p)
  assert.deepEqual(p.wallet.stats, { ...copy.stats, matches: 2 })
})
test('assist requires 25 HP on current opposing life, a team finish and is cleared on respawn', () => {
  const m = new Match(3, 2, false, false)
  const enemy = m.actors[6]
  for (const n of [24, 25, 5]) {
    enemy.spawn({ x: 0, z: -4 })
    m.damage(m.player, enemy, false, n, 0)
    m.damage(m.actors[1], enemy, false, 120, 0)
  }
  assert.equal(m.assists, 1)
  enemy.spawn({ x: 0, z: 10 })
  m.damage(m.player, enemy, false, 30, 0)
  m.reset()
  m.damage(m.actors[1], enemy, false, 120, 0)
  assert.equal(m.assists, 1)
  const dm = new Match(1, 2, false, false)
  dm.damage(dm.player, dm.actors[1], false, 50, 0)
  dm.damage(dm.actors[2], dm.actors[1], false, 50, 0)
  assert.equal(dm.assists, 0)
})
test('old and damaged saves migrate without undefined career fields', () => {
  assert.deepEqual(restore({ credits: 321 }).stats, emptyStats())
  assert.deepEqual(restore({ stats: { kills: -5, wins: 5, matches: 1, highestLevel: 111 } }).stats, {
    ...emptyStats(),
    wins: 1,
    matches: 1,
    highestLevel: 100,
  })
})
