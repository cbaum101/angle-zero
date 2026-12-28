import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Match } from '../src/sim.ts'
import { maps } from '../src/field.ts'
import { connectMatch } from '../src/transport.ts'

for (const [map, name] of maps.entries()) {
  test(name + ' · 25 mirrored private duel starts shield standing and crouched players', (t) => {
    t.mock.timers.enable({ apis: ['setInterval'] })
    const rooms = [0, 1].map((side) => ({
      side,
      map,
      rival: 'rival',
      channel: { readyState: 'open', bufferedAmount: 0, send() {}, close() {} },
    }))
    const matches = rooms.map((room) => {
      const m = new Match(0, 0, false, false, undefined, map, room.side)
      t.after(connectMatch(m, room, 'local', () => assert.fail('lost room')))
      return m
    })
    const deliver = (i, data) => rooms[i].channel.onmessage({ data: JSON.stringify(data) })
    deliver(0, ['ready',false,1,0,[0,0],1,1])
    deliver(1, ['ready',false,1,0,[0,0],1,1])
    const [host, guest] = matches
    const field = host.field
    const position = ({ x, y, z }) => [x, y, z]
    const lanes = new Set()
    let last
    for (let round = 1; round <= 25; round++) {
      if (round > 1) {
        host.netRound()
        deliver(1, ['round', round])
      }
      const a = host.player,
        b = guest.player
      assert.equal(host.round, round)
      assert.equal(guest.round, round)
      assert.deepEqual(position(a), position(guest.actors[1]))
      assert.deepEqual(position(b), position(host.actors[1]))
      assert.equal(a.x, -b.x)
      assert.equal(a.z, -b.z)
      assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 30)
      if (last !== undefined) assert.ok(Math.abs(a.x - last) >= 3, 'rotate lanes after every round')
      last = a.x
      lanes.add(a.x)
      for (const [p, q] of [
        [a, b],
        [b, a],
      ]) {
        assert.equal(p.y, field.floor(p.x, p.z))
        assert.ok(field.fits(p.x, p.z, p.y, 0.5))
        assert.ok(p.shield > 0)
        const right = [Math.cos(p.yaw), -Math.sin(p.yaw)]
        for (const [sx, sz] of [[1, 0], right]) {
          for (const h of [1.02, 1.61])
            for (const k of [1.02, 1.61, 1.78]) {
              for (const start of [-0.33, 0, 0.33])
                for (const end of [-0.33, 0, 0.33]) {
                  const x = p.x + sx * start,
                    z = p.z + sz * start,
                    y = p.y + h
                  const blocked = field.cover(
                    x,
                    y,
                    z,
                    q.x + sx * end - x,
                    q.y + k - y,
                    q.z + sz * end - z,
                  )
                  assert.ok(blocked < 1, 'exposed shoulder in round ' + round)
                }
            }
        }
      }
    }
    assert.ok(lanes.size >= 7)
  })
}
