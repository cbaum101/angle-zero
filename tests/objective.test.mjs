import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Match, step } from '../src/sim.ts'
import { Objective } from '../src/objective.ts'
import { readReport, report, Tape } from '../src/report.ts'
import { payout, makeWallet } from '../src/vault.ts'
function fixture(side = 1, kit = false, map = 0) {
  const m = new Match(3, 2, true, false, undefined, map, side)
  m.objective = new Objective(m, kit)
  // Isolate the human's timings from enemy fire.
  m.ai = () => {}
  return m
}
function tick(m, count) {
  for (let i = 0; i < count; i++) m.tick(step)
}
for (const site of [0, 1])
  for (const map of [0, 1])
    test(
      'Site ' + site + ' arena ' + map + ' requires an uninterrupted plant at ground level, then a live fuse',
      () => {
        const m = fixture(1, false, map)
        const o = m.objective
        assert.equal(o.carrier, m.player)
        assert.ok(m.field.free(o.sites[site].x, o.sites[site].z, 0, 1.95))
        m.keys.add('KeyE')
        tick(m, 400)
        assert.equal(o.progress, 0)
        m.player.spawn(o.sites[site])
        tick(m, 300)
        assert.ok(o.progress > 0.7 && !o.bomb)
        m.keys.clear()
        m.tick()
        assert.equal(o.progress, 0)
        m.keys.add('KeyE')
        tick(m, 383)
        assert.ok(!o.bomb)
        m.tick()
        assert.equal(o.site, site)
        assert.equal(m.clock, 40)
        for (const a of m.actors) if (a.side) a.hp = 0
        tick(m, 4799)
        assert.equal(m.wait, 0)
        m.tick()
        assert.equal(o.reason, 'C4 detonated')
        assert.equal(m.total(1), 1)
      },
    )
for (const kit of [false, true])
  test('Defuse with kit=' + kit + ' takes ' + (kit ? 5 : 10) + ' seconds, stops on release', () => {
    const m = fixture(0, kit)
    const o = m.objective
    o.bomb = o.sites[0]
    o.site = 0
    m.player.spawn(o.bomb)
    m.clock = 40
    m.keys.add('KeyE')
    tick(m, 200)
    assert.ok(o.progress > 0)
    m.keys.clear()
    m.tick()
    assert.equal(o.progress, 0)
    m.keys.add('KeyE')
    tick(m, (kit ? 600 : 1200) - 1)
    assert.equal(m.wait, 0)
    m.tick()
    assert.equal(o.reason, 'C4 defused')
    assert.equal(m.total(0), 1)
  })
test('Unplanted timeout, round reset, no respawns, no team kills target, 3 round win and saved receipt', () => {
  const m = fixture(0, true)
  const o = m.objective
  m.actors[1].hp = 0
  tick(m, 230)
  assert.equal(m.actors[1].hp, 0)
  for (let i = 0; i < 3; i++) {
    m.clock = 0.001
    m.tick()
    assert.equal(o.reason, 'Time expired')
    tick(m, 260)
    assert.equal(m.total(0), i + 1)
    if (i < 2) assert.ok(!m.over && m.actors[1].hp === 100)
  }
  assert.ok(m.over && m.victory)
  const profile = { points: 0, wallet: makeWallet(), season: Date.now(), passXP: 0 }
  const grant = payout(m, profile)
  const r = report(m, new Tape(), 0, profile.points, grant, 1)
  assert.equal(readReport(r), r)
  assert.equal(r.target, 3)
  assert.equal(r.own, 3)
  assert.equal(r.enemy, 0)
})
test('Bots recover a dropped C4, plant and defuse via normal pathing', () => {
  for (const map of [0, 1]) {
    const m = new Match(3, 2, false, false, undefined, map, 1)
    const o = (m.objective = new Objective(m, false))
    const site = o.sites[1]
    for (const a of m.actors) a.hp = 0
    const bot = m.actors[1],
      defender = m.actors[6]
    m.player.spawn({ x: site.x, z: site.z - 3 })
    m.player.hp = 0
    bot.spawn({ x: site.x, z: site.z - 4 })
    defender.spawn({ x: site.x + 3, z: site.z })
    assert.ok(m.field.free(defender.x, defender.z))
    m.shoot = () => {}
    for (let i = 0; i < 4200 && !m.wait; i++) m.tick()
    assert.equal(o.carrier, bot)
    assert.equal(o.reason, 'C4 defused')
  }
})
