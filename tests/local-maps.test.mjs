import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Match, combatScene, HOP } from '../src/sim.ts'
import { fields, maps, distance } from '../src/field.ts'
import { Objective } from '../src/objective.ts'
import { makeWallet, payout } from '../src/vault.ts'
import { readReport, report, Tape } from '../src/report.ts'
import { trainingLane } from '../src/combatLayout.ts'

test('combat scene IDs skip the course, expedition and warehouse', () => {
  assert.equal(maps.length, 9)
  assert.equal(fields.length, maps.length)
  assert.deepEqual(
    maps.map((_, map) => combatScene(map)),
    [0, 1, 5, 6, 7, 8, 9, 10, 11],
  )
  assert.equal(new Match(HOP, 0, false, false, undefined, 6).sceneId, 2)
})
function canReach(field, from, to) {
  let current = from
  const visited = new Set()
  while (!field.clear(current, to)) {
    const next = field.route(current, to)
    if (visited.has(next) || !field.clear(current, next) || distance(current, next) < 0.001) return false
    current = next
    visited.add(next)
  }
  return true
}
for (let map = 2; map < maps.length; map++) {
  test(maps[map] + ' · duel paths, opening cover and FFA spawns', () => {
    const field = fields[map]
    assert.ok(field.pairs.length)
    for (const p of field.pairs) {
      const q = { x: -p.x, z: -p.z }
      for (const start of [p, q]) assert.ok(field.free(start.x, start.z, 0, 0.8))
      assert.ok(field.cover(p.x, 1.66, p.z, -2 * p.x, 0, -2 * p.z) < 1, 'exposed duel')
      assert.ok(canReach(field, p, q), 'duel path from ' + JSON.stringify(p))
    }
    for (const side of [0, 1]) {
      for (const mode of [0, 1, 3]) {
        const m = new Match(mode, 2, true, false, undefined, map, side)
        assert.equal(m.sceneId, map + 3)
        for (const a of m.actors) {
          assert.ok(field.free(a.x, a.z))
          for (const b of m.actors)
            if (a !== b) {
              assert.ok(distance(a, b) > 1.5)
              if (mode !== 1 && a.side !== b.side) assert.ok(!m.visible(a, b), 'exposed spawn')
            }
        }
        for (let frame = 0; frame < 240; frame++) m.tick()
        for (const a of m.actors) assert.ok(Number.isFinite(a.speed) && field.free(a.x, a.z, a.y + 0.001))
        if (mode === 1) {
          m.damage(m.player, m.actors[1], true, 120, 0)
          for (let frame = 0; frame < 20; frame++) m.tick()
          assert.ok(m.actors[1].hp)
        }
      }
    }
  })
  test(maps[map] + ' · both bombsites reachable, planting and defusing', () => {
    for (let n = 0; n < 2; n++) {
      const m = new Match(3, 1, false, false, undefined, map, 1)
      const o = (m.objective = new Objective(m, true))
      const site = o.sites[n]
      assert.ok(m.field.free(site.x, site.z, 0, 1.95), 'occupied site ' + JSON.stringify(site))
      assert.ok(distance(...o.sites) > 5)
      for (const a of m.actors)
        assert.ok(canReach(m.field, a, site), 'site route from ' + JSON.stringify({ x: a.x, z: a.z }))
      m.ai = () => {}
      m.player.spawn(site)
      m.keys.add('KeyE')
      for (let frame = 0; frame < 384; frame++) m.tick()
      assert.equal(o.site, n)
      const defender = m.actors.find((a) => !a.side && a.id % 2)
      defender.spawn({ x: site.x + 1, z: site.z })
      for (let frame = 0; frame < 600; frame++) m.tick()
      assert.equal(o.reason, 'C4 defused')
    }
  })
  test(maps[map] + ' · reaction, moving target and recoil lanes', () => {
    for (const side of [0, 1]) {
      const m = new Match(2, 1, false, false, undefined, map, side)
      const lane = trainingLane(m.field, side)
      for (const target of lane.targets) {
        assert.ok(m.field.free(target.x, target.z))
        assert.ok(m.field.clear(lane.start, target))
      }
      assert.ok(m.visible(...m.actors))
      for (let i = 0; i < 4; i++) {
        m.training.cycle(m)
        for (let frame = 0; frame < 300; frame++) m.tick()
        assert.ok(m.actors.every((a) => m.field.free(a.x, a.z, a.y)))
      }
    }
  })
  test(maps[map] + ' · duel report, map validation and pin isolation', () => {
    const m = new Match(0, 1, false, false, undefined, map)
    const p = { points: 0, passXP: 0, season: Date.now(), wallet: makeWallet() }
    const tape = new Tape()
    for (let round = 0; round < 13; round++) {
      m.damage(m.player, m.actors[1], true, 120, 0)
      tape.sample(m)
      for (let frame = 0; frame < 254; frame++) m.tick()
    }
    assert.ok(m.over)
    const receipt = payout(m, p)
    const r = report(m, tape, 0, p.points, receipt, 1)
    assert.equal(readReport(JSON.parse(JSON.stringify(r))).map, map)
    assert.equal(readReport({ ...r, online: true }).map, map)
    assert.equal(readReport({ ...r, map: maps.length }), null)
    assert.deepEqual(p.wallet.pins, makeWallet().pins)
  })
}
