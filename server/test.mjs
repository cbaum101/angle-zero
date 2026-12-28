import test from 'node:test'
import { trainingLane } from '../src/combatLayout.ts'
import { maps } from '../src/field.ts'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { WebSocket } from 'ws'
import { start } from './start.mjs'
import { Duel } from './duel.mjs'
import { Match } from '../src/sim.ts'
import { linkDedicated } from '../src/dedicated.ts'

for (const map of maps.keys())
  test('server resolves real fire and a 13-round match on map ' + map, () => {
    const events = []
    const d = new Duel(map, (p) => events.push(p))
    const [a, b] = d.games
    const side = map % 2
    const lane = map < 2 ? { start: { x: 0, z: 9 }, targets: [{ x: 0, z: 3 }] } : trainingLane(a.field, 0)
    const shooter = d.games[side].player,
      target = d.games[1 - side].player
    for (let i = 1; i <= 13; i++) {
      assert.equal(a.round, i)
      assert.equal(b.round, i)
      for (let j = 0; j < 120; j++) d.advance()
      a.player.spawn(lane.start)
      b.player.spawn(lane.targets[0])
      a.player.shield = b.player.shield = 0
      const dx = shooter.x - target.x,
        dz = shooter.z - target.z
      d.input(side, {
        round: i,
        seq: i,
        keys: [],
        yaw: Math.atan2(dx, dz),
        pitch: Math.atan2(target.view - shooter.view + 0.045, Math.hypot(dx, dz)),
        slot: 0,
        tap: true,
      })
      for (let j = 0; j < 254; j++) d.advance()
      assert.equal(d.games[side].player.kills, i)
      assert.equal(d.games[1 - side].player.deaths, i)
      assert.equal(events.at(-1).type, 'hit')
      assert.equal(events.at(-1).side, side)
    }
    assert.ok(a.over && b.over)
    assert.ok(d.games[side].victory)
  })
const until = async (fn) => {
  for (let i = 0; i < 175; i++) {
    if (fn()) return
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
  assert.fail('Timeout waiting for ' + fn)
}
test('two real sockets, room capacity, server-owned movement, stale packets, hit, scoreboard and teardown', async () => {
  const svc = start(0)
  await once(svc.website, 'listening')
  const url = '127.0.0.1:' + svc.website.address().port
  const sockets = []
  const open = async () => {
    const ws = new WebSocket('ws://' + url + '/duel')
    sockets.push(ws)
    ws.log = []
    ws.on('message', (data) => ws.log.push(JSON.parse(data)))
    await once(ws, 'open')
    return ws
  }
  const cleanup = []
  try {
    assert.equal((await fetch('http://' + url + '/src/main.ts')).status, 404)
    const a = await open(),
      b = await open()
    a.send(JSON.stringify({ type: 'host', map: 1, name: 'Nova' }))
    await until(() => a.log.length)
    const { code } = a.log[0]
    const join = JSON.stringify({ type: 'join', name: 'Rogue', code })
    b.send(join)
    await until(() => b.log.length >= 2 && a.log.length >= 2)
    const c = await open()
    c.send(join)
    await until(() => c.log.length)
    assert.equal(c.log[0].type, 'error')
    const games = [a, b].map((socket, side) => {
      const m = new Match(0, 2, false, false, undefined, 1, side)
      cleanup.push(linkDedicated(m, { side, rival: 'Other', map: 1, dedicated: socket }, () => {}))
      return m
    })
    await until(() => games.every((m) => m.netReady))
    const room = svc.rooms.get(code)
    const p = room.game.games[0].player
    const x = p.x,
      z = p.z
    a.send(JSON.stringify({ type: 'hit', side: 0, amount: 999 }))
    a.send(
      JSON.stringify({ type: 'input', seq: 0, round: 1, keys: [], slot: 0, yaw: 0, pitch: 0, x: 999, hp: 0 }),
    )
    games[0].keys.add('KeyW')
    await until(() => Math.hypot(x - p.x, z - p.z) > 0.3)
    games[0].keys.clear()
    assert.equal(p.hp, 100)
    assert.equal(room.game.games[1].player.hp, 100)
    await until(() => games[0].ping > 0)
    for (const g of [games[0], room.game.games[0]]) g.player.spawn({ x: 0, z: 9 })
    for (const g of [games[1], room.game.games[1]]) g.player.spawn({ x: 0, z: 3 })
    for (const g of room.game.games) g.player.shield = 0
    games[0].press()
    await until(() => games[0].player.kills === 1 && games[1].player.deaths === 1)
    assert.equal(games[1].player.hp, 0)
    cleanup[0]()
    await until(() => svc.rooms.size === 0)
  } finally {
    for (const fn of cleanup) fn()
    for (const ws of sockets) ws.terminate()
    svc.close()
  }
})

test('bounded host rewind resolves a delayed shot without moving the live opponent',()=>{
  for(const latency of [0,100,2000]){
    const d=new Duel(0,()=>{})
    const [m,r]=d.games
    m.player.spawn({x:0,z:9})
    r.player.spawn({x:0,z:3})
    m.player.shield=r.player.shield=0
    for(let n=0;n<12;n++)d.advance()
    r.player.x=1
    for(let n=0;n<4;n++)d.advance()
    d.ping[0]=latency
    d.input(0,{round:1,seq:1,slot:0,keys:[],tap:true,yaw:0,pitch:0})
    d.advance()
    assert.equal(r.player.x,1)
    assert.equal(r.player.hp===0,latency===100)
    assert.ok(d.poses.every(h=>h.length<=19))
    d.sync()
    assert.equal(m.rewindTarget(),undefined)
  }
})
