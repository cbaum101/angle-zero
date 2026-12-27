import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Match } from '../src/sim.ts'
import { settle, duration, tier } from '../src/progress.ts'
for (const map of [0, 1])
  for (const side of [0, 1]) {
    test('Team opening, return fire, full autonomous 100-point match and settlement ' + map + '/' + side, () => {
      const old = Math.random
      let seed = 13578 + map * 100 + side
      Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
      try {
        const events = [0, 0]
        const m = new Match(
          3,
          2,
          false,
          true,
          (kind, a) => {
            if (a.id && kind === 'fire') events[a.side]++
          },
          map,
          side,
        )
        assert.equal(m.actors.length, 10)
        const positions = new Set()
        for (let i = 0; i < 150; i++) {
          m.reset()
          positions.add(m.player.x + ',' + m.player.z)
          for (const a of m.actors) {
            assert.equal(a.side, a.id < 5 ? side : 1 - side)
            assert.ok(m.field.free(a.x, a.z) && a.z * (a.side ? -1 : 1) > 0)
            for (const b of m.actors)
              if (a !== b) {
                assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= 2)
                if (a.side !== b.side) assert.ok(!m.visible(a, b))
              }
          }
        }
        assert.ok(positions.size > 10)
        const profile = { points: 7, passXP: 0, season: 1000 }
        assert.equal(settle(m, profile, 1001).xp, 0)
        for (let i = 0; i < 120 * 1200 && !m.over; i++) m.tick()
        console.log({
          map,
          side,
          events,
          seconds: m.elapsed,
          score: [m.total(0), m.total(1)],
          deaths: m.player.deaths,
        })
        assert.ok(m.over && m.player.deaths > 0 && events.every((n) => n > 0))
        assert.equal(Math.max(m.total(0), m.total(1)), 100)
        assert.equal(m.victory, m.total(side) === 100)
        const grant = settle(m, profile, 1001)
        assert.ok(grant.xp >= 10 && tier(profile.passXP) >= 1)
        assert.equal(settle(m, profile, 1001).pass, 0)
        assert.equal(profile.points, 7 + grant.xp)
      } finally {
        Math.random = old
      }
    })
  }
test('teammate immunity, no practice XP, no expired pass rewards', () => {
  const m = new Match(3, 2, false, false)
  m.player.spawn({ x: 0, z: 9 })
  const ally = m.actors[1]
  ally.spawn({ x: 0, z: 8 })
  ally.shield = 0
  m.shoot(m.player)
  assert.equal(ally.hp, 100)
  const p = { points: 0, passXP: 0, season: 1 }
  m.finish()
  assert.equal(settle(m, p, duration + 3).pass, 0)
  const practice = new Match(2, 0, false, false)
  practice.finish()
  assert.equal(settle(practice, p, 5).xp, 0)
})
test('ground speed by weapon across both maps and sides', () => {
  for (const map of [0, 1])
    for (const side of [0, 1])
      for (const [slot, sniper, max] of [
        [0, false, 5],
        [0, true, 5.45],
        [1, false, 6],
        [2, false, 6.7],
      ]) {
        const m = new Match(2, 0, false, false, undefined, map, side, sniper)
        m.switch(slot)
        m.keys.add('KeyW')
        for (let i = 0; i < 40; i++) m.tick()
        assert.ok(Math.abs(m.player.speed - max) < 0.001)
      }
})
test('quiet walking, running footfalls, braking accuracy and impact materials', () => {
  const events = []
  const m = new Match(2, 0, false, false, (kind) => events.push(kind))
  m.switch(2)
  m.keys.add('KeyW')
  m.keys.add('ShiftLeft')
  for (let i = 0; i < 110; i++) m.tick()
  assert.ok(!events.includes('step'))
  m.keys.delete('ShiftLeft')
  m.switch(0)
  for (let i = 0; i < 65; i++) m.tick()
  assert.ok(events.includes('step') && m.movementError > 0.95)
  m.keys.clear()
  m.keys.add('KeyS')
  for (let i = 0; i < 8; i++) m.tick()
  assert.equal(m.movementError, 0)
  assert.equal(m.field.surface(0, 0, 9), 'concrete')
  assert.equal(m.field.surface(14.8, 1, 0), 'metal')
  assert.equal(m.field.surface(4.55, 1, 10), 'wood')
})
