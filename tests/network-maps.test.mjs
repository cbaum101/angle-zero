import { trainingLane } from '../src/combatLayout.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { maps } from '../src/field.ts'
import { Match } from '../src/sim.ts'
import { connectMatch, peers, Relay } from '../src/transport.ts'
import { linkDedicated } from '../src/dedicated.ts'
import { Duel } from '../server/duel.mjs'

// Reorder every seventh motion update and drop every fifth. Control traffic
// takes 70 ms each way and remains ordered like the reliable RTC channel.
function pair(t, map) {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] })
  function endpoint() {
    return {
      readyState: 'open',
      bufferedAmount: 0,
      close() {
        this.readyState = 'closed'
      },
    }
  }
  const rooms = [0, 1].map((side) => ({
    side,
    map,
    rival: 'player' + (1 - side),
    channel: endpoint(),
    motion: endpoint(),
  }))
  for (const { channel, motion, side } of rooms) {
    const other = rooms[1 - side]
    let n = 0
    channel.send = (data) => setTimeout(() => other.channel.onmessage({ data }), 70)
    motion.send = (data) => {
      if (++n % 5) setTimeout(() => other.motion.onmessage({ data }), n % 7 ? 35 : 125)
    }
  }
  const games = rooms.map((room) => {
    const game = new Match(0, 2, false, false, undefined, map, room.side)
    t.after(connectMatch(game, room, 'player' + room.side, () => assert.fail('disconnected')))
    return game
  })
  function advance(ms) {
    for (let i = 0; i < ms; i += 10) {
      t.mock.timers.tick(10)
      for (const game of games) game.tick(0.01)
    }
  }
  advance(250)
  return { games, advance }
}
for (let map = 2; map < maps.length; map++) {
  test(maps[map] + ' · 25 rounds over delayed control and unreliable motion', (t) => {
    const { games, advance } = pair(t, map)
    for (let round = 1; round <= 25; round++) {
      for (const [side, m] of games.entries()) {
        const rival = games[1 - side].player
        assert.equal(m.round, round)
        assert.equal(m.wait, 0)
        assert.ok(m.netReady && m.player.hp === 100 && m.actors[1].hp === 100)
        assert.ok(m.field.free(m.player.x, m.player.z, m.player.y))
        assert.ok(Math.hypot(m.actors[1].x - rival.x, m.actors[1].z - rival.z) < 0.002)
        m.keys.add('Space')
      }
      advance(260)
      for (const m of games) {
        m.keys.clear()
        assert.ok(m.actors[1].y > 0.5)
        assert.ok(!m.actors[1].ground && m.actors[1].vy > 0)
      }
      advance(980)
      for (const m of games) {
        assert.ok(m.actors[1].ground && m.actors[1].vy === 0)
        assert.ok(Math.abs(m.actors[1].y - games[1 - m.side].player.y) < 0.002)
      }
      const winner = (round - 1) % 2
      games[winner].netHit(true, 130, 0)
      advance(200)
      assert.equal(games[winner].player.kills, Math.ceil(round / 2))
      assert.equal(games[1 - winner].actors[1].kills, Math.ceil(round / 2))
      assert.equal(games[1 - winner].player.hp, 0)
      if (round === 1) assert.ok(peers.get(games[0]).loss >= 15)
      advance(2450)
    }
    assert.ok(games.every((m) => m.over))
    assert.ok(games[0].victory && !games[1].victory)
  })
  test(maps[map] + ' · LAN corrects stationary vertical drift and remote landing', (t) => {
    const d = new Duel(map, () => {})
    const socket = { send() {}, close() {}, readyState: 1, bufferedAmount: 0 }
    const m = new Match(0, 2, false, false, undefined, map, 0)
    t.after(linkDedicated(m, { map, side: 0, dedicated: socket, rival: 'guest' }, () => assert.fail()))
    const update = () => socket.onmessage({ data: JSON.stringify(d.state()) })
    update()
    m.player.y += 1.6
    m.player.ground = false
    m.player.vy = -6
    for (let i = 0; i < 18; i++) {
      d.advance()
      update()
      m.tick()
    }
    assert.equal(m.player.ground, true)
    assert.ok(Math.abs(m.player.y - d.games[0].player.y) < 0.002)
    assert.equal(m.actors[1].ground, true)
  })
}

for (let map = 2; map < maps.length; map++) {
  test(maps[map] + ' · relay plays both firing directions and retries lost responses', async (t) => {
    t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] })
    const mailbox = ['', ''],
      calls = [0, 0]
    const relay = [0, 1].map(
      (side) =>
        new Relay('11223344', !side, (path, body) => {
          if (path === 'close') return Promise.resolve({})
          return new Promise((resolve, reject) =>
            setTimeout(() => {
              mailbox[side] = body.payload
              if (++calls[side] % 11 === 0) reject(Error('lost return packet'))
              else resolve({ msg: mailbox[1 - side] })
            }, 40),
          )
        }),
    )
    const games = relay.map((channel, side) => {
      const m = new Match(0, 2, false, false, undefined, map, side)
      t.after(
        connectMatch(m, { side, map, channel, rival: 'opponent' }, 'player', () =>
          assert.fail('disconnected'),
        ),
      )
      void channel.poll()
      return m
    })
    async function advance(ms) {
      for (let i = 0; i < ms; i += 10) {
        t.mock.timers.tick(10)
        await Promise.resolve()
        for (const m of games) m.tick(0.01)
      }
    }
    await advance(500)
    const lane = trainingLane(games[0].field, 0)
    for (let i = 0; i < 4; i++) {
      for (const [side, m] of games.entries()) {
        assert.ok(m.relay && m.netReady)
        assert.equal(m.round, i + 1)
        m.player.spawn(side ? lane.targets[0] : lane.start)
      }
      await advance(1600)
      const winner = i % 2
      const m = games[winner],
        a = m.player,
        b = m.actors[1]
      assert.equal(b.shield, 0)
      a.yaw = Math.atan2(a.x - b.x, a.z - b.z)
      a.pitch = Math.atan2(b.view - a.view + 0.045, Math.hypot(a.x - b.x, a.z - b.z))
      m.shoot(a)
      await advance(1050)
      assert.equal(m.hits, Math.floor(i / 2) + 1)
      assert.equal(m.headKills, m.hits)
      assert.equal(games[1 - winner].player.hp, 0)
      assert.equal(games[1 - winner].actors[1].kills, m.headKills)
      await advance(2150)
    }
    assert.ok(games.every((m) => m.round === 5 && m.player.kills === 2 && m.player.deaths === 2))
  })
}

// Distinct elevations include a balcony over a sidewalk, two depressions,
// an upper storey and a narrow bridge. No client may derive Y from X/Z alone.
for (const [map, x, z, y] of [
  [2, 6, -14, 5.72],
  [3, -8, 0, -0.32],
  [4, -14.5, -9.5, -1.58],
  [5, 0, 0, 5.2],
  [6, 0, 0, 4],
]) {
  test(maps[map] + ' · remote feet agree after jumping on a raised or sunken surface', (t) => {
    const { games, advance } = pair(t, map)
    const [host, guest] = games
    const local = host.player,
      remote = guest.actors[1]
    assert.ok(host.field.free(x, z, y))
    local.spawn({ x, z, y })
    advance(500)
    assert.ok(Math.abs(local.y - y) < 0.002)
    assert.ok(Math.abs(remote.y - local.y) < 0.002)
    host.keys.add('Space')
    advance(280)
    host.keys.clear()
    assert.ok(remote.y > y + 0.5)
    advance(1000)
    assert.ok(local.ground && remote.ground)
    assert.ok(Math.abs(remote.y - local.y) < 0.002)
    if (map === 2) {
      local.spawn({ x, z, y: 0.12 })
      advance(500)
      assert.ok(Math.abs(remote.y - 0.12) < 0.002)
    }
  })
}

test('two players agree on a stopped ladder climb, descent and exit', (t) => {
  const { games, advance } = pair(t, 2)
  const [host, guest] = games,
    a = host.player,
    b = guest.actors[1]
  a.spawn({ x: 4.6, y: 0.12, z: -14.6 })
  a.yaw = -Math.PI / 2
  host.keys.add('KeyW')
  advance(850)
  host.keys.clear()
  advance(500)
  assert.ok(a.y > 2 && a.ladder >= 0)
  assert.ok(Math.abs(a.y - b.y) < 0.002)
  host.keys.add('KeyS')
  advance(900)
  host.keys.clear()
  advance(500)
  assert.ok(a.ground && b.ground && a.ladder === -1)
  assert.ok(Math.abs(a.y - b.y) < 0.002)
})
