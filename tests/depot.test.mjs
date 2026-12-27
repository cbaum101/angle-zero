import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Match } from '../src/sim.ts'
import { Horde, warehouseField } from '../src/horde.ts'
import { shops } from '../src/depot.ts'
import { connectHorde } from '../src/coop.ts'
function game(coop = false, guest = false) {
  const m = new Match(3, 2, false, false, undefined, 0, Number(guest))
  new Horde(m, coop, guest)
  return m
}
test('indoor and outdoor circuit is walkable', () => {
  const points = [
    [-9, 4],
    [-9, 10],
    [-5, 11],
    [-5, 19],
    [8, 19],
    [9, 10],
    [9, 4],
    [14, 4],
    [14, -14],
    [4, -14],
    [4, 4],
    [-4, 4],
    [-4, -14],
    [-14, -14],
    [-14, 4],
    [-9, 4],
  ]
  for (let i = 1; i < points.length; i++) {
    const [x, z] = points[i - 1],
      [u, v] = points[i]
    assert.ok(warehouseField.clear({ x, z }, { x: u, z: v }), String(i))
  }
})
test('four wall buys, refill caps, forge and repairs', () => {
  for (const shop of shops.slice(0, 4)) {
    const m = game(),
      h = m.horde,
      a = m.player
    assert.equal(m.slot, 1)
    m.switch(0)
    assert.equal(m.slot, 1)
    h.cash = 0
    a.x = shop.x + Math.sin(shop.yaw)
    a.z = shop.z + Math.cos(shop.yaw)
    assert.ok(m.field.free(a.x, a.z))
    m.action('KeyE')
    assert.equal(m.slot, 1)
    h.cash = shop.price
    m.action('KeyE')
    assert.equal(h.cash, 0)
    assert.equal(m.primaryLabel, shop.label)
    h.cash = 2450
    m.action('KeyE')
    assert.equal(h.cash, 2450)
    m.ammo[0]--
    m.action('KeyE')
    assert.equal(h.cash, 2250)
    a.x = 0
    a.z = -19
    m.action('KeyE')
    assert.equal(h.cash, 250)
    assert.ok(h.upgraded)
    const enemy = m.actors[1],
      before = enemy.hp
    m.damage(a, enemy, false, 10, 0)
    assert.equal(enemy.hp, before - 20)
    a.z = -4
    h.power = 90
    m.action('KeyE')
    assert.equal(h.power, 100)
    assert.equal(h.cash, 10)
  }
})
test('two players share kills, generator, revival, bosses and outcome', (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] })
  const host = game(true),
    guest = game(true, true),
    h = host.horde,
    g = guest.horde
  const pending = []
  const channels = [0, 1].map((i) => ({
    readyState: 'open',
    bufferedAmount: 0,
    send(data) {
      pending.push(() => channels[1 - i].onmessage({ data }))
    },
    close() {},
  }))
  const flush = () => {
    t.mock.timers.tick(40)
    while (pending.length) pending.shift()()
  }
  ;[host, guest].forEach((m, i) =>
    t.after(
      connectHorde(m, { side: i, map: 0, coop: true, rival: 'other', channel: channels[i] }, 'self', () =>
        assert.fail(),
      ),
    ),
  )
  flush()
  flush()
  assert.ok(host.netReady && guest.netReady)
  h.power = 50
  guest.player.x = 0
  guest.player.z = -4
  flush()
  for (let i = 0; i < 5; i++) host.tick()
  guest.action('KeyE')
  flush()
  flush()
  assert.equal(g.power, 80)
  assert.equal(g.cash, 250)
  guest.damage(guest.player, guest.actors[2], true, 200, 1)
  flush()
  flush()
  assert.equal(guest.player.kills, 1)
  assert.equal(g.cash, 420)
  host.actors[1].hp = 0
  flush()
  assert.equal(guest.player.hp, 0)
  for (let wave = 1; wave <= 5; wave++) {
    assert.equal(h.wave, wave)
    assert.equal(g.wave, wave)
    if (wave >= 2) assert.ok(guest.player.hp)
    if (wave === 3 || wave === 5) assert.equal(g.boss, 2)
    assert.equal(g.left, h.left)
    if (h.boss) assert.equal(guest.actors[h.boss].alias, wave === 5 ? 'Warden' : 'Brute')
    for (let i = 0; i < 1600 && h.left; i++) {
      for (const a of host.actors.slice(2)) while (a.hp) host.damage(host.player, a, false, 200, 0)
      if (h.left) host.tick()
      if (i % 120 === 0) {
        flush()
        assert.equal(g.left, h.left)
      }
    }
    for (let j = 0; j < 610 && !host.over; j++) host.tick()
    flush()
  }
  assert.ok(host.victory && guest.victory && guest.over)
  assert.equal(guest.actors[1].kills, host.player.kills)
})
