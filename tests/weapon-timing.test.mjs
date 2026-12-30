import test from 'node:test'
import assert from 'node:assert/strict'
import { Match, step } from '../src/sim.ts'
import { guns } from '../src/firearms.ts'

function advance(m, ticks) {
  for (let i = 0; i < ticks; i++) m.tick()
}

function practice(id) {
  const m = new Match(2, 0, false, false)
  m.player.pitch = 0.9
  m.weapon(id)
  advance(m, 120)
  return m
}

for (const reload of [false, true]) {
  test(
    'Automatic guns fire on the first legal tick of every shot ' + (reload ? 'after reload' : 'from rest'),
    () => {
      for (const gun of guns.filter((g) => g.automatic)) {
        const m = practice(gun.id)
        if (reload) m.ammo[gun.slot] = 0
        m.press()
        let first
        const ticks = []
        const count = Math.min(gun.mag, 20)
        for (let tick = 0; ticks.length < count && tick < 1200; tick++) {
          const shots = m.shots
          m.tick()
          if (m.shots === shots) continue
          assert.equal(m.shots, shots + 1)
          first ??= tick
          ticks.push(tick - first)
        }
        const times = Array.from(
          { length: count },
          (_, i) => Math.ceil((i * gun.interval) / step - 1e-8) || 0,
        )
        assert.deepEqual(ticks, times, gun.name)
        m.primary = false
        advance(m, 80)
        assert.equal(m.shots, count)
      }
    },
  )
}

test('A pistol queued behind a bolt or pump fires once at draw time. The original weapon stays locked.', () => {
  for (const id of ['snip_awp', 'shot_nova']) {
    const m = practice(id)
    m.press()
    m.tick()
    m.primary = false
    const firstShot = m.elapsed
    const ready = firstShot + m.spec(0).interval
    m.switch(1)
    m.press()
    advance(m, 22)
    assert.equal(m.shots, 1)
    m.tick()
    assert.equal(m.shots, 2, id)
    advance(m, 12)
    m.primary = false
    m.switch(0)
    assert.ok(Math.abs(m.player.cool - (ready - m.elapsed)) < 1e-8)
    while (m.elapsed + 4 * step < ready) m.tick()
    m.press()
    while (m.elapsed + step < ready) {
      m.tick()
      assert.equal(m.shots, 2)
    }
    m.tick()
    assert.equal(m.shots, 3)
  }
})

test('A buffered tap released one tick before ready is canceled. A complete quick click still fires.', () => {
  const m = practice('pist_glock18')
  m.player.cool = step * 1.5
  m.press()
  m.tick()
  m.primary = false
  m.tick()
  assert.equal(m.shots, 0)
  m.press()
  m.primary = false
  m.tick()
  assert.equal(m.shots, 1)
})

test('A knife can draw after a sniper shot and a new life clears holstered cooldowns', () => {
  const m = practice('snip_awp')
  m.press()
  m.tick()
  m.primary = false
  m.switch(2)
  advance(m, 23)
  m.press()
  m.tick()
  assert.ok(m.swing)
  m.reset()
  m.switch(0)
  assert.equal(m.player.cool, 0.19)
})

test('Dedicated duel input and local controls agree on a quick sidearm swap', async () => {
  const { Duel } = await import('../server/duel.mjs')
  const duel = new Duel(0, () => {})
  const local = new Match(2, 0, false, false)
  local.player.pitch = 0.9
  const command = (seq, slot, tap) =>
    duel.input(0, {
      seq,
      round: 1,
      keys: [],
      yaw: 0,
      pitch: 0.9,
      slot,
      weapon: local.loadout[slot].id,
      tap,
      primary: tap,
    })
  function check(ticks) {
    for (let i = 0; i < ticks; i++) {
      local.tick()
      duel.advance()
      const host = duel.games[0]
      assert.equal(host.shots, local.shots)
      assert.equal(host.player.cool, local.player.cool)
      assert.deepEqual(host.ammo, local.ammo)
    }
  }
  local.weapon('snip_awp')
  command(1, 0, false)
  check(24)
  local.press()
  command(2, 0, true)
  check(1)
  local.switch(1)
  local.press()
  command(3, 1, true)
  check(25)
  assert.equal(local.shots, 2)
  local.primary = false
  local.switch(0)
  command(4, 0, false)
  check(48)
  assert.ok(local.player.cool > 0.6)
})

test('Dedicated input drops stale attacks on pause and swap but keeps a fresh click until its packet', async (t) => {
  const { Duel } = await import('../server/duel.mjs')
  const { linkDedicated } = await import('../src/dedicated.ts')
  t.mock.timers.enable({ apis: ['setInterval'] })
  const d = new Duel(0, () => {})
  const m = new Match(0, 1, false, false)
  const commands = []
  const socket = {
    readyState: 1,
    bufferedAmount: 0,
    close() {},
    send(text) {
      const packet = JSON.parse(text)
      if (packet.type !== 'input') return
      commands.push(packet)
      d.input(0, packet)
    },
  }
  t.after(linkDedicated(m, { side: 0, map: 0, dedicated: socket, rival: 'rival' }, () => assert.fail()))
  socket.onmessage({ data: JSON.stringify(d.state()) })
  const send = () => {
    t.mock.timers.tick(20)
    d.advance()
    return commands.at(-1)
  }
  m.player.pitch = 1
  m.press()
  m.clear()
  assert.equal(send().tap, false)
  assert.equal(d.games[0].shots, 0)
  m.switch(2)
  m.rightPress()
  m.clear()
  assert.equal(send().altTap, false)
  m.press()
  m.primary = false
  m.switch(0)
  assert.equal(send().tap, false)
  for (let i = 0; i < 24; i++) {
    m.tick()
    d.advance()
  }
  m.press()
  m.primary = false
  m.tick()
  assert.equal(m.shots, 1)
  assert.equal(send().tap, true)
  assert.equal(send().tap, false)
  assert.equal(d.games[0].shots, 1)
})
