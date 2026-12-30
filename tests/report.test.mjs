const weekday = Date.parse('2026-12-30T16:00:00Z')
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Match } from '../src/sim.ts'
import { payout, makeWallet } from '../src/vault.ts'
import { report, readReport, lineup, Tape } from '../src/report.ts'

test('Timed FFA draw with no kills has no invented replay, and repeated settlement grants zero', () => {
  const m = new Match(1, 2, false, false)
  m.clock = 0
  m.tick()
  assert.ok(m.over)
  const p = { points: 0, passXP: 0, season: weekday, wallet: makeWallet() }
  const award = payout(m, p, weekday)
  const r = report(m, new Tape(), 0, p.points, award, 1)
  assert.equal(r.outcome, 'Draw')
  assert.equal(r.clip, undefined)
  assert.equal(award.xp, 10)
  assert.equal(lineup(r).length, 4)
  assert.equal(lineup(r)[2].id, 0)
  const snap = structuredClone(p)
  const again = report(m, new Tape(), p.points, p.points, payout(m, p, weekday), 1)
  assert.equal(again.award.xp, 0)
  assert.deepEqual(p, snap)
  for (const item of [r, again]) {
    const saved = JSON.parse(JSON.stringify(item))
    assert.equal(readReport(saved), saved)
    saved.players[1].name = '<x>'
    assert.equal(readReport(saved), null)
  }
  assert.equal(readReport(), null)
})

test('Tape follows the last elimination and retains a bounded sample even after the kill feed clears', () => {
  const m = new Match(3, 1, false, false)
  const tape = new Tape()
  for (let i = 0; i <= 600; i++) {
    m.elapsed = i / 100
    if (i === 120 || i === 600) m.damage(m.player, m.actors[i === 120 ? 5 : 6], true, 104, 0)
    tape.sample(m)
  }
  const clip = tape.clip
  assert.equal(clip.killer, 0)
  assert.equal(clip.victim, 6)
  assert.ok(clip.head)
  assert.equal(clip.frames.at(-1)[0], 6000)
  assert.ok(clip.frames[0][0] >= 2800 && clip.frames[0][0] < 2900)
  assert.equal(clip.frames.at(-1)[3 + 3 * 6], 0)
  m.elapsed = 20
  m.feed.length = 0
  tape.sample(m)
  assert.equal(tape.clip, clip)
})
test('Damage reports the direction of the attacker', () => {
  const m = new Match(3, 1, true, false)
  const a = m.actors[5]
  a.x = m.player.x + 3
  a.z = m.player.z
  m.damage(a, m.player, false, 19, 0)
  assert.equal(m.incoming, Math.PI / 2)
  assert.ok(m.hurt > 0)
})
