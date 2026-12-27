import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Match } from '../src/sim.ts'
import { Objective } from '../src/objective.ts'
import { Tape, report, readReport } from '../src/report.ts'
import { makeWallet, payout } from '../src/vault.ts'

function advance(m, seconds, tape) {
  for (let i = 0; i < seconds * 120 && !m.over; i++) {
    m.tick()
    tape?.sample(m)
  }
}

test('movement held across the second round and respawns remains responsive, attacks do not carry over', () => {
  for (const mode of [0, 1, 3]) {
    const m = new Match(mode, 2, false, false)
    m.keys.add('KeyW')
    for (let n = 1; n <= 3; n++) {
      m.press()
      m.damage(m.actors.at(-1), m.player, true, 110, 0)
      advance(m, mode === 0 ? 2.2 : 1.6)
      assert.equal(m.player.hp, 100)
      assert.equal(m.player.deaths, n)
      assert.equal(m.shots, 0)
      assert.ok(m.player.speed > 0, 'held forward input lost after death ' + n + ', mode ' + mode)
    }
    m.clear()
    assert.equal(m.keys.size, 0)
  }
})

for (const map of [0, 1])
  for (const side of [0, 1]) {
    test('complete 25 local duel rounds, then five C4 rounds, map ' + map + ' side ' + side, () => {
      const profile = { points: 0, passXP: 0, season: Date.now(), wallet: makeWallet() }
      for (const mode of [0, 3]) {
        const m = new Match(mode, 2, false, false, undefined, map, side)
        if (mode === 3) m.objective = new Objective(m, true)
        const tape = new Tape()
        const target = mode === 3 ? 3 : 13
        const before = profile.points
        for (let round = 1; round <= 2 * target - 1; round++) {
          assert.equal(m.round, round)
          assert.equal(m.over, false)
          assert.equal(m.wait, 0)
          assert.ok(m.actors.every((a) => a.hp === 100 && m.field.free(a.x, a.z)))
          assert.equal(m.recap, undefined)
          assert.equal(m.drops.length, 0)
          advance(m, 1, tape)
          const winner = round % 2 ? side : 1 - side
          const shooter = m.actors.find((a) => a.side === winner)
          for (const a of m.actors) if (a.hp && a.side !== winner) m.damage(shooter, a, true, 110, 0)
          advance(m, 2.15, tape)
        }
        assert.ok(m.over && m.victory)
        const receipt = payout(m, profile)
        const r = report(m, tape, before, profile.points, receipt, 1)
        assert.equal(r.own, target)
        assert.equal(r.enemy, target - 1)
        assert.equal(readReport(JSON.parse(JSON.stringify(r))).outcome, 'Victory')
        assert.equal(payout(m, profile).xp, 0)
      }
    })
  }
