import { test } from 'node:test'
import assert from 'node:assert/strict'
import { connectHorde } from '../src/coop.ts'
import { guns } from '../src/firearms.ts'
import { Match } from '../src/sim.ts'
import { Horde } from '../src/horde.ts'
import { survivalSites, survivalScenes } from '../src/depot.ts'

function setup(site, coop = false) {
  const m = new Match(3, 2, false, false)
  const h = new Horde(m, coop, false, site)
  h.cash = 20000
  return h
}
function shop(h, id) {
  const m = h.game,
    s = h.shops.find((p) => p.id === id)
  m.player.x = s.x + Math.sin(s.yaw) * 1.25
  m.player.z = s.z + Math.cos(s.yaw) * 1.25
  assert.ok(h.field.free(m.player.x, m.player.z), 'obstructed ' + s.label)
  assert.equal(h.shop?.id, id)
  m.action('KeyE')
}

for (const [site, title] of survivalSites.entries()) {
  test(title + ' · wall buys, stations and crate can be reached', () => {
    const h = setup(site),
      m = h.game
    assert.equal(m.sceneId, survivalScenes[site])
    for (const s of h.shops) {
      shop(h, s.id)
      if (s.id === 'box') {
        const paid = h.cash
        m.elapsed += 2
        assert.equal(h.boxPhase, 1)
        assert.match(h.prompt, /Take /)
        m.action('KeyE')
        assert.equal(h.boxPhase, 0)
        assert.equal(h.cash, paid)
        assert.equal(m.slot, 0)
        assert.equal(m.ammo[0], m.spec(0).mag)
        assert.ok(!h.upgraded)
      }
    }
    assert.equal(h.perks.size, 4)
    assert.equal(m.player.hp, 250)
    assert.equal(h.cash, 20000 - 500 - 1200 - 750 - 1800 - 2000 - 2500 - 3000 - 2000 - 500 - 950)
  })
  test(title + ' · dog waves have correct physical height and speed', () => {
    const h = setup(site)
    for (const wave of [5, 10, 15]) {
      h.wave = wave - 1
      h.start()
      const dog = h.game.actors.find((a) => h.isDog(a.id))
      assert.ok(dog.hp && dog.eye < 1)
      dog.x = 0
      dog.z = 0
      h.game.player.x = 0
      h.game.player.z = 3
      h.chase(dog, 1 / 120)
      assert.ok(dog.vz > 3)
      if (h.endless) {
        for (const a of h.game.actors.slice(1)) a.hp = 0
        h.reserves = 0
        h.tick(1 / 120)
        h.tick(5)
        assert.equal(h.wave, wave + 1)
        assert.ok(!h.game.over)
      }
    }
  })
}
test('Quick Revive · self-revival stops after three purchases', () => {
  const h = setup(1),
    m = h.game
  for (let i = 0; i < 3; i++) {
    shop(h, 'revive')
    m.player.hp = 0
    h.tick(1 / 120)
    assert.equal(m.player.hp, 100)
    assert.ok(m.player.shield)
    assert.ok(!m.over)
  }
  const cash = h.cash
  shop(h, 'revive')
  assert.equal(h.cash, cash)
  m.player.hp = 0
  h.tick(1 / 120)
  assert.ok(m.over)
})
test('Quick Revive · co-op rescue takes half the time', () => {
  const h = setup(2, true),
    m = h.game
  shop(h, 'revive')
  assert.equal(h.cash, 18500)
  const b = h.partner
  b.x = m.player.x + 1
  b.z = m.player.z
  b.hp = 0
  m.keys.add('KeyE')
  h.tick(1)
  assert.equal(b.hp, 0)
  h.tick(0.51)
  assert.equal(b.hp, 100)
})
test('Speed Cola accelerates generator defense rebuild and reload', () => {
  const h = setup(1),
    m = h.game
  shop(h, 'speed')
  m.player.x = 0
  m.player.z = -4
  m.keys.add('KeyE')
  h.tick(2.01)
  assert.equal(h.barricade, 3)
  m.keys.clear()
  m.ammo[1] = 1
  m.action('KeyR')
  for (let i = 0; i < Math.ceil(m.spec(1).reload * 120 * 0.7); i++) m.tick()
  assert.equal(m.ammo[1], m.spec(1).mag)
})
test('Double Tap sends two projectiles per cartridge', () => {
  const h = setup(1),
    m = h.game,
    p = m.player
  shop(h, 'tap')
  p.x = 0
  p.z = 3
  p.yaw = 0
  p.pitch = 0
  const a = m.actors[1]
  a.x = 0
  a.z = 0
  a.hp = 2000
  a.shield = 0
  const ammo = m.ammo[1]
  m.shoot(p)
  assert.equal(m.ammo[1], ammo - 1)
  assert.equal(m.hits, 2)
  assert.ok(p.cool < m.spec(1).interval * 0.76)
})
test('Hound side-on shot tracks head through yaw and bite and clears space above its back', () => {
  const h = setup(1),
    m = h.game,
    p = m.player
  h.wave = 4
  h.start()
  const dog = m.actors.find((a) => h.isDog(a.id))
  for (const a of m.actors.slice(1)) a.hp = 0
  dog.hp = 5000
  dog.x = dog.z = 0
  p.z = 3
  p.yaw = p.pitch = 0
  p.eye = 0.74
  for (const face of [-1, 1]) {
    dog.yaw = (-face * Math.PI) / 2
    dog.cool = 0
    const heads = m.heads
    p.x = 0
    m.traceShot(p, 0, 0, 1, true, m.spec(1))
    assert.equal(m.heads, heads)
    p.x = face * 0.72
    m.traceShot(p, 0, 0, 1, true, m.spec(1))
    assert.equal(m.heads, heads + 1)
    dog.cool = 0.55
    p.x = face * 1.05
    p.eye = 0.67
    m.traceShot(p, 0, 0, 1, true, m.spec(1))
    assert.equal(m.heads, heads + 2)
    p.eye = 0.74
  }
})

for (const site of [1, 2])
  test(survivalSites[site] + ' · two peers sync upgrades, revive and dog waves', (t) => {
    t.mock.timers.enable({ apis: ['setInterval'] })
    const h = setup(site, true),
      host = h.game
    const guest = new Match(3, 2, false, false, undefined, 0, 1)
    const g = new Horde(guest, true, true, site)
    g.cash = 20000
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
        connectHorde(
          m,
          { side: i, map: site, coop: true, rival: 'other', channel: channels[i] },
          'self',
          () => assert.fail(),
        ),
      ),
    )
    flush()
    flush()
    assert.ok(host.netReady && guest.netReady)

    function run(frames) {
      for (let frame = 0; frame < frames; frame++) {
        host.tick()
        guest.tick()
        if (frame % 5 === 0) flush()
      }
      flush()
    }
    for (const mode of [h, g]) {
      shop(mode, 'rif_ak47')
      for (const id of ['jug', 'revive', 'speed', 'tap']) shop(mode, id)
      assert.equal(mode.cash, 20000 - 1200 - 2500 - 1500 - 3000 - 2000)
      assert.equal(mode.game.primaryLabel, 'AK-47')
    }
    run(12)
    for (const m of [host, guest]) {
      assert.equal(m.player.hp, 250)
      assert.equal(m.actors[1].hp, 250)
      assert.equal(m.sceneId, survivalScenes[site])
    }
    // Guest uses Quick Revive to rescue a downed host.
    host.player.hp = 0
    guest.player.x = host.player.x - 1
    guest.keys.add('KeyE')
    run(140)
    assert.equal(host.player.hp, 0)
    run(52)
    guest.keys.clear()
    assert.equal(host.player.hp, 250)
    assert.equal(guest.actors[1].hp, 250)
    shop(g, 'box')
    g.boxPick = guns.filter((gun) => gun.slot === 0).findIndex((gun) => gun.id === 'snip_awp')
    run(202)
    guest.action('KeyE')
    assert.equal(guest.primaryLabel, 'AWP')
    shop(g, 'forge')
    assert.ok(g.upgraded)
    for (let wave = 1; wave <= 5; wave++) {
      assert.equal(h.wave, wave)
      assert.equal(g.wave, wave)
      assert.equal(g.left, h.left)
      if (wave === 5) {
        const a = guest.actors[3]
        assert.equal(a.alias, 'Hell Hound')
        assert.equal(a.eye, 0.84)
        assert.equal(h.boss, 2)
        assert.equal(g.boss, 2)
        const hp = host.actors[2].hp
        assert.equal(host.partnerHit(2, true, 897, 0), false)
        guest.damage(guest.player, guest.actors[2], true, guest.spec(0).damage * 4, 0)
        flush()
        flush()
        assert.equal(host.actors[2].hp, hp - 896)
        assert.equal(guest.actors[2].hp, hp - 896)
      }
      let frames = 0
      while (h.left && frames < 2000) {
        for (const a of host.actors.slice(2)) while (a.hp) host.damage(host.player, a, false, 200, 0)
        if (h.left) run(20)
        frames += 20
      }
      assert.equal(h.left, 0)
      run(608)
    }
    assert.equal(h.wave, 6)
    assert.equal(g.wave, 6)
    assert.ok(!host.over && !guest.over)
    assert.equal(g.left, h.left)
  })
