import test from 'node:test'
import assert from 'node:assert/strict'
import { Match } from '../src/sim.ts'
import { Relay, connectMatch, linkPeer, peers } from '../src/transport.ts'

function channel() {
  return {
    readyState: 'open',
    bufferedAmount: 0,
    messages: [],
    send(msg) {
      this.messages.push(JSON.parse(msg))
    },
    deliver(data) {
      this.onmessage({ data: JSON.stringify(data) })
    },
    close() {
      this.readyState = 'closed'
    },
  }
}
test('unordered movement loss and stale frames cannot roll back a duel or change damage', (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] })
  const control = channel(),
    motion = channel()
  const m = new Match(0, 0, false, false)
  t.after(
    connectMatch(m, { channel: control, motion, side: 0, map: 0, rival: 'red' }, 'blue', () => assert.fail()),
  )
  assert.equal(m.netReady, false)
  control.deliver(['ready'])
  const opponent = m.actors[1]
  const pos = (seq, x) => ['pos', 1, x, 0, 1, 0, 0, 1.61, 0, 0, 0, 0, 0, 0, seq, 58]
  motion.deliver(pos(1, 0))
  motion.deliver(pos(5, 2))
  motion.deliver(pos(2, -6))
  motion.deliver(['shot', 1, true, 120, 0])
  for (let i = 0; i < 40; i++) m.tick()
  assert.ok(Math.abs(opponent.x - 2) < 0.01)
  assert.equal(m.player.hp, 100)
  assert.equal(m.rivalPing, 58)
  t.mock.timers.tick(60)
  assert.equal(motion.messages.length, 3)
  assert.ok(motion.messages.every(([kind]) => kind === 'pos'))
  assert.ok(control.messages.every(([kind]) => kind !== 'pos'))
  const ping = control.messages.find(([kind]) => kind === 'ping')[1]
  control.deliver(['pong', ping + 123])
  assert.equal(m.ping, 0)
  control.deliver(['pong', ping])
  assert.ok(m.ping > 0)
  control.deliver(['shot', 1, true, 110, 0])
  assert.equal(m.player.hp, 0)
  assert.equal(opponent.kills, 1)
  for (let i = 0; i < 350; i++) m.tick()
  assert.equal(m.round, 2)
  control.deliver(['shot', 1, true, 110, 0])
  assert.equal(m.player.hp, 100)
  assert.ok(control.messages.some(([kind]) => kind === 'round'))
})
test('relay retries a lost response, acknowledges each event once and coalesces movement', async (t) => {
  const sent = [],
    received = []
  const relay = new Relay('ABCDEF12', true, async (path, data) => {
    if (path === 'close') return {}
    sent.push(JSON.parse(data.payload))
    if (sent.length === 1) throw Error('lost response')
    return { msg: JSON.stringify([1, [[1, 'shot']], 'pose']) }
  })
  t.after(() => relay.close())
  relay.onmessage = ({ data }) => received.push(data)
  relay.onclose = () => assert.fail('premature disconnect')
  relay.send('["hit"]')
  relay.send('["pos",1]')
  relay.send('["pos",2]')
  for (let i = 0; i < 3; i++) {
    await relay.poll()
    clearTimeout(relay.timer)
  }
  assert.deepEqual(sent[0], sent[1])
  assert.deepEqual(sent[2], [1, [], '["pos",2]'])
  assert.deepEqual(received, ['shot', 'pose'])
})

test('both perspectives agree through a delayed shot, lethal reply and next round', (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] })
  const channels = [channel(), channel()]
  const players = channels.map((ch, side) => {
    ch.send = (msg) => setTimeout(() => channels[1 - side].deliver(JSON.parse(msg)), 35)
    const m = new Match(0, 0, false, false, undefined, 1, side)
    t.after(connectMatch(m, { side, map: 1, channel: ch, rival: 'rival' }, 'player', () => assert.fail()))
    return m
  })
  const advance = (ms) => {
    for (let i = 0; i < ms; i += 10) {
      t.mock.timers.tick(10)
      for (const m of players) m.tick(0.01)
    }
  }
  const [host, guest] = players
  advance(1000)
  assert.ok(players.every((m) => m.netReady))
  guest.netHit(false, 31, 1)
  advance(100)
  assert.equal(host.player.hp, 69)
  assert.equal(guest.actors[1].hp, 69)
  host.netHit(true, 112, 0)
  guest.netHit(true, 112, 0)
  advance(100)
  assert.equal(guest.player.hp, 0)
  assert.equal(host.player.kills, 1)
  assert.equal(guest.actors[1].kills, 1)
  advance(2200)
  for (const m of players) {
    assert.equal(m.round, 2)
    assert.ok(m.actors.every((a) => a.hp === 100))
  }
  assert.equal(host.player.x, guest.actors[1].x)
  assert.equal(host.player.z, guest.actors[1].z)
})

test('co-op strips stale snapshots, reports motion loss and replays unacknowledged events on fallback', (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] })
  const room = {
    channel: channel(),
    motion: channel(),
    coop: true,
    side: 0,
    map: 0,
    rival: 'rival',
    backup: new Relay('ABCDEF12', true, async () => ({})),
  }
  room.backup.poll = async () => {}
  const packets = [],
    m = new Match(0, 0, false, false)
  const link = linkPeer(
    m,
    room,
    () => assert.fail(),
    (packet) => packets.push(packet),
    () => ['pos', 17],
  )
  t.after(link.close)
  room.channel.deliver(['ready'])
  room.motion.deliver(['pos', 123, 1, 70])
  room.motion.deliver(['pos', 456, 51, 110])
  room.motion.deliver(['pos', 222, 50, 20])
  assert.deepEqual(packets, [
    ['pos', 123],
    ['pos', 456],
  ])
  assert.equal(m.rivalPing, 110)
  assert.equal(peers.get(m).loss, 98)
  link.send(['wave', 2])
  link.send(['reward', 3])
  room.channel.deliver(['ack', 1])
  room.channel.onclose()
  assert.equal(m.relay, true)
  assert.deepEqual(
    room.backup.pending.map(([, data]) => JSON.parse(data)).filter(([kind]) => kind === 'event'),
    [['event', 2, ['reward', 3]]],
  )
  for (let i = 0; i < 2; i++) room.backup.onmessage({ data: JSON.stringify(['event', 1, ['heal', 99]]) })
  assert.equal(packets.length, 3)
  assert.deepEqual(packets.at(-1), ['heal', 99])
})

test('delayed rifle elimination uses the firing weapon even after swapping to an AWP', t=>{
 t.mock.timers.enable({apis:['setInterval']})
 const control=channel()
 const m=new Match(0,2,false,false)
 t.after(connectMatch(m,{channel:control,side:1,map:0,rival:'red'},'blue',()=>assert.fail()))
 control.deliver(['ready'])
 m.netHit(true,110,0)
 const shot=control.messages.at(-1)
 assert.equal(shot[5],true)
 assert.ok(m.weapon('snip_awp'))
 control.deliver(['hit',1,0,...shot.slice(2)])
 assert.equal(m.rifleKills,1)
})

for (const map of [2,3,4,5,6]) test('operator handshake on arena '+map,t=>{
  t.mock.timers.enable({apis:['setInterval','setTimeout']})
  const channels=[channel(),channel()]
  const players=channels.map((ch,side)=>{
    ch.send=msg=>setTimeout(()=>channels[1-side].deliver(JSON.parse(msg)),35)
    const m=new Match(0,0,false,false,undefined,map,side)
    t.after(connectMatch(m,{side,map,channel:ch,rival:'rival',swat:side===1},'player',()=>assert.fail()))
    return m
  })
  t.mock.timers.tick(1000)
  assert.ok(players.every(m=>m.netReady&&m.map===map))
  assert.deepEqual(players.map(m=>peers.get(m).swat),[true,false])
})

for(const style of [0,1,2,3]) test('operator style '+style+' reaches peer',t=>{
  t.mock.timers.enable({apis:['setInterval','setTimeout']})
  const ch=channel(), m=new Match(0,0,false,false)
  t.after(connectMatch(m,{side:0,map:0,channel:ch,rival:'rival',style,swat:style===1,uniform:2,trim:4},'player',()=>assert.fail()))
  t.mock.timers.tick(500)
  const hello=ch.messages.find(msg=>msg[0]==='ready')
  assert.equal(hello[3],style)
  ch.deliver(hello)
  assert.equal(peers.get(m).style,style)
  assert.deepEqual([peers.get(m).uniform,peers.get(m).trim],[2,4])
})

test('duel code and edge location are carried over to the report and scoreboard UI', (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] })
  for (const region of ['MIA', '<bad>']) {
    const backup = new Relay('FEEDFACE', true, async () => ({}))
    const m = new Match(0, 0, false, false)
    const room = { channel: channel(), backup, region, side: 0, map: 0, rival: 'red' }
    t.after(connectMatch(m, room, 'blue', () => assert.fail()))
    assert.equal(peers.get(m).duelCode, 'FEEDFACE')
    assert.equal(peers.get(m).rival, 'red')
    assert.equal(peers.get(m).region, region === 'MIA' ? region : '')
  }
})
