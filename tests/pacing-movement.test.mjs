import test from 'node:test'
import assert from 'node:assert/strict'
import { Match, HOP } from '../src/sim.ts'
import { ladders } from '../src/ladder.ts'
import { Duel } from '../server/duel.mjs'

const batches = [12, 1, 4, 6, 2, 9]
function advance(m, ticks) {
  for (let i = 0; i < ticks; i++) m.tick()
}

for (const mode of [2, HOP]) {
  test(
    'Crouch released before the first tick still boosts held Space in ' +
      (mode === HOP ? 'Bunny Hop' : 'Crossline'),
    () => {
      for (const key of ['KeyC', 'ControlLeft', 'ControlRight']) {
        const m = new Match(mode, 0, false, false)
        const base = m.player.y
        m.keys.add(key)
        m.keys.add('Space')
        m.action('Space')
        m.keys.delete(key)
        // Render boundaries vary. Keep Space down through landing for a normal second jump.
        const peaks = [0, 0]
        let index = -1
        for (let frame = 0, tick = 0; tick < 135; frame++) {
          const n = batches[frame % batches.length]
          for (let i = 0; i < n && tick < 135; i++, tick++) {
            const grounded = m.player.ground
            m.tick()
            if (grounded && !m.player.ground) index++
            peaks[index] = Math.max(peaks[index], m.player.y - base)
          }
          assert.deepEqual([...m.keys], ['Space'])
        }
        const expected = mode === HOP ? [1.35, 0.9] : [1.43, 1.24]
        assert.equal(index, 1)
        for (let i = 0; i < 2; i++)
          assert.ok(Math.abs(peaks[i] - expected[i]) < 0.01, key + ' peaks ' + peaks)
      }
    },
  )
}

function mount(m, l) {
  const a = m.player
  a.spawn({ x: l.x - l.d * 0.6, z: l.z, y: l.low })
  a.yaw = (-Math.PI / 2) * l.d
  m.keys.add('KeyW')
  advance(m, 85)
  m.keys.clear()
  assert.ok(a.ladder >= 0 && !a.ground)
}
function tap(m) {
  m.keys.add('Space')
  m.action('Space')
  m.keys.delete('Space')
}

test('Brief Space taps drop from every ladder, never fire across a pause or after leaving the ladder', () => {
  for (const l of ladders) {
    const m = new Match(2, 1, false, false, undefined, l.map)
    const a = m.player
    mount(m, l)
    tap(m)
    m.clear()
    advance(m, 4)
    assert.ok(a.ladder >= 0)
    tap(m)
    advance(m, 12)
    assert.equal(a.ladder, -1)
    assert.ok(a.vy < 0)
    assert.equal(m.keys.size, 0)
    advance(m, 120)
    assert.ok(a.ground)
    mount(m, l)
    tap(m)
    // A same-life position correction can put us back on the floor.
    a.ladder = -1
    a.ground = true
    a.y = l.low
    a.vy = 0
    m.tick()
    assert.ok(a.ground)
  }
})

test('A LAN host only accepts a drop on a ladder and preserves the held jump after crouch release', () => {
  const l = ladders[0]
  const duel = new Duel(l.map, () => {})
  const m = duel.games[0]
  const a = m.player
  const send = (jump, keys = []) => {
    duel.input(0, { seq: duel.tick + 1, round: m.round, slot: 0, yaw: a.yaw, pitch: 0, jump, keys })
    duel.advance()
  }
  send('drop')
  assert.ok(a.ground)
  mount(m, l)
  send('stand')
  assert.ok(a.ladder >= 0)
  send('drop')
  assert.equal(a.ladder, -1)
  assert.ok(a.vy < 0)
  advance(m, 120)
  send('crouch', ['Space'])
  assert.ok(a.vy > 7 && m.keys.has('Space') && !m.keys.has('KeyC'))
})
