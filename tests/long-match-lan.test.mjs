import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Match } from '../src/sim.ts'
import { linkDedicated } from '../src/dedicated.ts'
import { Duel } from '../server/duel.mjs'

// Run the server at 120 Hz, its snapshots at 30 Hz and the WebSocket input
// timer at 50 Hz. Only the client simulation waits for an uneven render frame.
function client(t, frames, delay) {
  const duel = new Duel(0, () => {})
  const host = duel.games[0]
  const local = new Match(0, 1, false, false)
  const inputs = [],
    states = [],
    reloads = []
  let tick = 0,
    frame = 0,
    backlog = 0
  const socket = {
    readyState: 1,
    bufferedAmount: 0,
    close() {},
    send(data) {
      const p = JSON.parse(data)
      if (p.type !== 'input') return
      if (p.reload) reloads.push(p)
      inputs.push({ at: tick + delay, p })
    },
  }
  t.after(linkDedicated(local, { side: 0, dedicated: socket, map: 0, rival: 'dummy' }, () => assert.fail()))
  host.ammo[0] = 0
  socket.onmessage({ data: JSON.stringify(duel.state()) })
  local.player.pitch = 1
  function advance(steps) {
    for (let i = 0; i < steps; i++, tick++) {
      t.mock.timers.tick(Math.floor(((tick + 1) * 1000) / 120) - Math.floor((tick * 1000) / 120))
      while (inputs[0]?.at <= tick) duel.input(0, inputs.shift().p)
      duel.advance()
      if (tick % 4 === 3) states.push({ at: tick + delay, data: JSON.stringify(duel.state()) })
      while (states[0]?.at <= tick) socket.onmessage(states.shift())
      if (++backlog === frames[frame % frames.length]) {
        for (let j = 0; j < backlog; j++) local.tick()
        backlog = 0
        frame++
      }
    }
  }
  return { host, local, advance, reloads, duel, socket }
}

for (const [frames, delay] of [
  [[12], 0],
  [[1, 12, 2, 7, 2, 3], 1],
  [[4], 4],
]) {
  test('Crossline LAN keeps firing after one reload, client frames ' + frames, (t) => {
    t.mock.timers.enable({ apis: ['setInterval'] })
    const { host, local, reloads, advance } = client(t, frames, delay)
    local.action('KeyR')
    local.press()
    advance(480)
    assert.ok(host.shots >= 19, 'held trigger produced ' + host.shots + ' shots')
    assert.equal(host.reload, 0)
    assert.equal(local.reload, 0)
    assert.equal(host.ammo[0], host.spec(0).mag - host.shots)
    assert.equal(host.reserve[0], host.spec(0).reserve - host.spec(0).mag)
    assert.equal(reloads.length, 1)
    local.primary = false
    advance(24)
    local.action('KeyR')
    advance(300)
    assert.equal(reloads.length, 2)
    assert.equal(host.ammo[0], host.spec(0).mag)
    assert.equal(host.reload, 0)
  })
}

test('A legacy held reload flag cannot restart a reload after the first shot of a new magazine', () => {
  const duel = new Duel(0, () => {})
  const host = duel.games[0]
  host.ammo[0] = 0
  for (let tick = 0; tick < 480; tick++) {
    if (tick % 3 === 0)
      duel.input(0, {
        seq: tick + 1,
        round: 1,
        slot: 0,
        keys: [],
        yaw: 0,
        pitch: 1,
        reload: true,
        primary: true,
      })
    duel.advance()
  }
  assert.equal(host.shots, 21)
  assert.equal(host.reload, 0)
})

test('LAN preserves an unsent reload through backpressure and discards it on a swap or new round', (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] })
  const { host, local, advance, reloads, socket } = client(t, [2, 12, 3], 4)
  socket.bufferedAmount = 9000
  local.action('KeyR')
  advance(24)
  assert.ok(local.reload > 0)
  assert.equal(reloads.length, 0)
  socket.bufferedAmount = 0
  advance(36)
  assert.ok(host.reload > 0 && local.reload > 0)
  assert.equal(reloads.length, 1)
  local.switch(1)
  advance(60)
  assert.equal(host.reload, 0)
  local.switch(0)
  advance(60)
  local.action('KeyR')
  assert.ok(local.reload > 0)
  local.switch(1)
  advance(60)
  assert.equal(reloads.length, 1)
  local.switch(0)
  advance(60)
  socket.bufferedAmount = 9000
  local.action('KeyR')
  assert.ok(local.reload > 0)
  host.netHit(true, 110, 0)
  advance(280)
  assert.equal(local.round, 2)
  socket.bufferedAmount = 0
  advance(40)
  assert.equal(reloads.length, 1)
  assert.equal(local.reload, 0)
  assert.equal(host.reload, 0)
})

test('A held trigger empties three LAN magazines and stops cleanly at zero reserve under uneven frames', (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] })
  const { host, local, advance } = client(t, [12, 2, 7, 1, 9], 3)
  local.press()
  advance(2300)
  assert.equal(host.shots, host.spec(0).reserve)
  assert.equal(host.reload, 0)
  assert.equal(host.ammo[0], 0)
  assert.equal(host.reserve[0], 0)
  assert.equal(local.shots, host.shots)
  assert.equal(local.ammo[0], 0)
  assert.equal(local.reload, 0)
})
