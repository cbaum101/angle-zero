import test from 'node:test'
import assert from 'node:assert/strict'
import { Match, HOP } from '../src/sim.ts'
import { linkDedicated } from '../src/dedicated.ts'
import { Duel } from '../server/duel.mjs'

function tap(m, duck) {
  if (duck) m.keys.add(duck)
  m.keys.add('Space')
  m.action('Space')
  m.keys.delete('Space')
  if (duck) m.keys.delete(duck)
}

for (const mode of [2, HOP]) {
  test('Brief Space and crouch taps between frames survive a batch of catch-up ticks in mode ' + mode, () => {
    const m = new Match(mode, 1, false, false)
    for (const duck of [undefined, 'KeyC', 'ControlLeft', 'ControlRight']) {
      m.reset()
      const a = m.player,
        base = a.y
      tap(m, duck)
      let jumps = 0,
        peak = 0
      for (let frame = 0; frame < 40; frame++) {
        for (let i = 0; i < [12, 1, 3, 5][frame % 4]; i++) {
          const wasGround = a.ground
          m.tick()
          if (wasGround && !a.ground) jumps++
          if (!a.ground) tap(m)
          peak = Math.max(peak, a.y - base)
        }
        assert.equal(m.keys.size, 0)
      }
      assert.equal(jumps, 1)
      assert.ok(a.ground)
      const expected = mode === HOP ? (duck ? 1.35 : 0.9) : duck ? 1.43 : 1.24
      assert.ok(Math.abs(peak - expected) < 0.015, 'jump height ' + peak)
    }
  })
  test('A released tap never clears a newer physical hold in mode ' + mode, () => {
    const a = new Match(mode, 1, false, false),
      b = new Match(mode, 1, false, false)
    for (const m of [a, b]) m.player.spawn({ x: b.player.x, y: b.player.y, z: b.player.z })
    tap(a)
    a.keys.add('Space')
    a.action('Space')
    b.keys.add('Space')
    for (let i = 0; i < 240; i++) {
      a.tick()
      b.tick()
      assert.equal(a.player.y, b.player.y)
      assert.equal(a.keys.has('Space'), true)
    }
  })
  test('Pause, menu, death, connection, round and stage resets discard Space taps in mode ' + mode, () => {
    for (const phase of [
      'clear',
      'fresh',
      'reset',
      'dead',
      'waiting',
      'offline',
      'over',
      'respawn',
      ...(mode === HOP ? ['stage'] : []),
    ]) {
      const m = new Match(mode, 1, false, false)
      if (phase === 'dead') m.player.hp = 0
      if (phase === 'waiting') m.wait = 1
      if (phase === 'offline') m.netReady = false
      if (phase === 'over') m.over = true
      tap(m, 'KeyC')
      if (['clear', 'fresh', 'reset'].includes(phase)) m[phase]()
      if (phase === 'stage') m.action('KeyR')
      if (phase === 'respawn') m.player.spawn(m.player)
      m.player.hp = 100
      m.wait = 0
      m.netReady = true
      m.over = false
      m.tick()
      assert.ok(m.player.ground, phase)
      assert.equal(m.keys.size, 0)
    }
  })
}
function lan(t) {
  t.mock.timers.enable({ apis: ['setInterval'] })
  const d = new Duel(0, () => {}),
    m = new Match(0, 1, false, false)
  const socket = {
    send(text) {
      const data = JSON.parse(text)
      if (data.type === 'input') d.input(0, data)
    },
    close() {},
    readyState: 1,
    bufferedAmount: 0,
  }
  t.after(
    linkDedicated(m, { side: 0, map: 0, dedicated: socket, rival: 'rival' }, () => assert.fail('disconnect')),
  )
  const update = () => socket.onmessage({ data: JSON.stringify(d.state()) })
  update()
  return { m, d, update }
}
test('LAN preserves a quick jump between 20 ms packets without replaying or queuing it across pause', (t) => {
  const { m, d } = lan(t)
  tap(m)
  m.clear()
  t.mock.timers.tick(20)
  d.advance()
  assert.ok(d.games[0].player.ground)
  tap(m, 'ControlLeft')
  m.tick()
  t.mock.timers.tick(20)
  d.advance()
  const p = d.games[0].player
  assert.ok(!p.ground && p.vy > 7)
  assert.equal(p.vy, m.player.vy)
  for (let i = 0; i < 130; i++) {
    t.mock.timers.tick(8)
    d.advance()
  }
  assert.ok(p.ground)
})
test('LAN corrects position and remote facing without rewinding local aim, except on a new spawn', (t) => {
  const { m, d, update } = lan(t)
  const p = m.player
  p.yaw = 1.241
  p.pitch = 0.129
  p.x += 2
  m.actors[1].x += 2
  d.games[0].player.pitch = -1.45
  d.games[1].player.pitch = -0.45
  d.tick++
  update()
  assert.equal(p.x, d.games[0].player.x)
  assert.equal(p.pitch, 0.129)
  assert.equal(p.yaw, 1.241)
  assert.equal(m.actors[1].pitch, -0.45)
  d.games[0].round++
  d.tick++
  update()
  assert.equal(p.pitch, -1.45)
  assert.equal(p.yaw, d.games[0].player.yaw)
})
