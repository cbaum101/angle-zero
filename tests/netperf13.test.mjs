import test from 'node:test'
import assert from 'node:assert/strict'
import { connectMatch } from '../src/transport.ts'
import { Match } from '../src/sim.ts'
test('duel snapshot size and precision under movement and backpressure', (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] })
  const frames = []
  const channel = { readyState: 'open', bufferedAmount: 0, send() {}, close() {} }
  const motion = {
    ...channel,
    send(data) {
      frames.push(data)
    },
  }
  const m = new Match(0, 0, false, false)
  t.after(connectMatch(m, { channel, motion, side: 0, map: 0, rival: 'red' }, 'blue', () => assert.fail()))
  channel.onmessage({ data: '["ready"]' })
  const p = m.player
  for (let i = 1; i <= 500; i++) {
    Object.assign(p, {
      x: Math.sin(i / 32) * 7.4,
      z: Math.cos(i / 32) * 5.8,
      yaw: i / 31,
      pitch: Math.cos(i / 15),
      vx: Math.cos(i / 32) * 3.9,
      vz: -Math.sin(i / 32) * 3.7,
    })
    m.clock = 60 - i / 50
    t.mock.timers.tick(20)
    const frame = JSON.parse(frames.at(-1))
    assert.ok(Math.abs(frame[2] - p.x) <= 0.00051 && Math.abs(frame[4] - p.z) <= 0.00051)
    assert.ok(Math.abs(frame[5] - p.yaw) <= 0.0000051 && Math.abs(frame[6] - p.pitch) <= 0.0000051)
    assert.equal(frame[14], i)
  }
  console.log(
    frames.reduce((n, f) => n + f.length, 0),
    'bytes for 500 position packets',
  )
  motion.bufferedAmount = 1024
  t.mock.timers.tick(120)
  console.log(frames.length - 500, 'extra stale snapshots queued')
  assert.equal(frames.length, 500)
  motion.bufferedAmount = 0
  t.mock.timers.tick(20)
  assert.equal(JSON.parse(frames.at(-1))[14], 501)
})
