const weekday = Date.parse('2026-12-30T16:00:00Z')
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Match, HOP, killTargets } from '../src/sim.ts'
import { makeWallet, payout, profileProgress, levelAZ } from '../src/vault.ts'
function profile(points = 0) {
  return { points, passXP: 0, season: weekday, wallet: makeWallet() }
}

test('Kill target defaults to 100, rejects arbitrary values, and only affects teams', () => {
  assert.deepEqual(killTargets, [25, 50, 75, 100])
  for (const input of [undefined, -10, 0, 1, 24, 26, '25', NaN, Infinity, 101]) {
    const m = new Match(3, 1, true, false, undefined, 0, 1, true, input)
    assert.equal(m.killTarget, 100)
    assert.equal(m.sniper, true)
  }
  for (const mode of [0, 1, 2, HOP])
    assert.equal(new Match(mode, 1, true, false, undefined, 0, 0, false, 50).killTarget, 100)
})

for (const target of killTargets)
  for (const side of [0, 1]) {
    test('Team target stops at ' + target + ' for either winner playing as side ' + side, () => {
      for (const winner of [0, 1]) {
        const m = new Match(3, 1, true, false, undefined, side, side, false, target)
        assert.equal(m.killTarget, target)
        const p = profile()
        const shooter = m.actors.find((a) => a.side === winner && a.id)
        const victim = m.actors.find((a) => a.side !== winner && a.id)
        const friend = m.actors.find((a) => a.side === winner && a.id && a !== shooter)
        friend.kills = target - 2
        victim.kills = target - 1
        m.damage(shooter, victim, false, 100, 0)
        assert.equal(m.total(winner), target - 1)
        assert.equal(m.over, false)
        assert.equal(payout(m, p, weekday).xp, 0)
        assert.equal(p.points, 0)
        victim.spawn({ x: 1, z: 8 })
        victim.shield = 0
        m.damage(shooter, victim, false, 100, 0)
        assert.ok(m.over)
        assert.equal(m.victory, winner === side)
        assert.equal(m.total(winner), target)
        const stoppedAt = m.elapsed
        const shots = m.shots
        m.shoot(m.player)
        for (let i = 0; i < 180; i++) m.tick()
        assert.equal(m.elapsed, stoppedAt)
        assert.equal(m.shots, shots)
        assert.equal(m.total(winner), target)
        assert.equal(m.total(1 - winner), target - 1)
        const receipt = payout(m, p, weekday)
        assert.equal(receipt.xp, 10 + (winner === side ? 5 : 0))
        assert.equal(p.wallet.pins[3], winner === side)
        const saved = structuredClone(p)
        assert.equal(payout(m, p, weekday).xp, 0)
        assert.deepEqual(p, saved)
      }
    })
  }

test('Practice, Highline and aborted team matches never cross XP or pass thresholds', () => {
  for (const mode of [2, HOP, 3]) {
    const m = new Match(mode, 1, true, false, undefined, 0, 0, false, 25)
    m.player.kills = 24
    if (mode !== 3) m.finish()
    const p = profile(29)
    p.passXP = 499
    const original = structuredClone(p)
    const r = payout(m, p, weekday)
    assert.deepEqual(r, { xp: 0, pass: 0, credits: 0, cases: 0, bonus: 0, levelBonus: 0 })
    assert.deepEqual(p, original)
  }
})

test('A long team match can earn multiple levels and pass tiers, each exactly once', () => {
  const m = new Match(3, 1, false, false, undefined, 0, 0, false, 100)
  const p = profile(29)
  p.passXP = 490
  m.player.kills = 99
  m.damage(m.player, m.actors[5], true, 104, 0)
  const receipt = payout(m, p, weekday)
  assert.equal(receipt.xp, 115)
  assert.equal(receipt.pass, 640)
  assert.deepEqual(profileProgress(p.points), { lv: 4, xp: 39 })
  assert.equal(receipt.levelBonus, 3 * levelAZ)
  assert.equal(receipt.cases, 3)
  assert.equal(receipt.credits, 2 * 115 + receipt.bonus + 3 * levelAZ + 5 * 25)
  const settled = structuredClone(p)
  assert.equal(payout(m, p, weekday).levelBonus, 0)
  assert.deepEqual(p, settled)
})

test('High-ground attackers do not see a respawn if a screened fallback exists', () => {
  for (const side of [0, 1]) {
    const m = new Match(3, 1, true, false, undefined, 0, side)
    const high = m.actors[6],
      sign = side ? -1 : 1
    for (let i = 0; i < 60; i++) {
      high.spawn({ x: (i % 2 ? 1 : -1) * (11 + i / 12), z: -18.45 * sign })
      high.y = 2.52
      const point = m.respawnPad(m.player, [high])
      assert.ok(m.field.free(point.x, point.z))
      assert.ok(point.z * sign > 0)
      assert.ok(m.field.cover(high.x, high.view, high.z, point.x - high.x, 1.66 - high.view, point.z - high.z) < 1)
    }
  }
})

test('Respawn shields block incoming fire and drop immediately when attacking', () => {
  for (const weapon of [0, 1, 2]) {
    const m = new Match(2, 1, false, false)
    m.player.spawn({ x: 0, z: 9 })
    m.actors[1].spawn({ x: 0, z: 8 })
    m.switch(weapon)
    m.press()
    for (let i = 0; i < 50; i++) m.tick()
    assert.equal(m.player.shield, 0)
    assert.ok(m.actors[1].shield > 0)
    assert.equal(m.actors[1].hp, 100)
    m.clear()
    for (let i = 0; i < 65; i++) m.tick()
    assert.equal(m.actors[1].shield, 0)
  }
})
