import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Match } from '../src/sim.ts'
import { Horde } from '../src/horde.ts'
for (const map of [0, 1])
  for (const side of [0, 1]) {
    function setup() {
      const m = new Match(3, 2, false, false, undefined, map, side)
      m.horde = new Horde(m)
      return m
    }
    test('five waves ' + map + ' ' + side, () => {
      const m = setup()
      for (let wave = 1; wave <= 5; wave++) {
        assert.equal(m.horde.wave, wave)
        assert.equal(m.horde.left, wave * 3 + 2)
        for (let i = 0; i < 1600 && m.horde.left; i++) {
          for (const a of m.actors.slice(1)) while (a.hp) m.damage(m.player, a, true, 200, 0)
          if (m.horde.left) m.tick()
        }
        assert.equal(m.horde.left, 0)
        for (let j = 0; j < 610 && !m.over; j++) m.tick()
      }
      assert.ok(m.over && m.victory)
      assert.equal(m.player.kills, 55)
      assert.equal(m.drops.length, 0)
    })
    test('idle survivors lose ' + map + ' ' + side, () => {
      const m = setup()
      for (let j = 0; j < 120 * 90 && !m.over; j++) m.tick()
      assert.ok(m.over && !m.victory)
    })
  }
for (const wave of [3, 5])
  test('telegraphed boss attack wave ' + wave, () => {
    const m = new Match(3, 2, false, false)
    const h = new Horde(m)
    h.wave = wave - 1
    h.start()
    const a = m.actors[h.boss]
    a.spawn({ x: 0, z: 3 })
    m.player.spawn({ x: wave === 3 ? 5 : 2, z: 3 })
    m.player.shield = 0
    h.cooldown = 0
    h.chase(a, 1 / 120)
    assert.match(h.warning, wave === 3 ? /Sidestep/ : /Back away/)
    assert.equal(m.player.hp, 100)
    for (let i = 0; i < 150; i++) h.chase(a, 1 / 120)
    if (wave === 3) assert.ok(a.x > 3)
    else assert.ok(Math.abs(a.x) < 0.2)
    assert.equal(m.player.hp, wave === 3 ? 70 : 68)
  })

test('new rigs share meshes, expose distinct silhouettes and lift both arms to telegraph attacks', async () => {
  const { Infected } = await import('../src/infected.ts')
  const m = new Match(3, 2, false, false)
  const h = new Horde(m)
  const z = new Infected()
  const shapes = new Set()
  for (const id of [1, 2, 3]) {
    const a = m.actors[id]
    z.update(a, 1, false)
    shapes.add(z.root.getObjectByName('spine').children.find((c) => c.isMesh).geometry)
  }
  for (const wave of [3, 5]) {
    h.wave = wave - 1
    h.start()
    const boss = m.actors[h.boss]
    z.update(boss, 1, true, 0, 1, 0.4)
    const expected = wave === 3 ? -1.45 : -2.8
    for (const sign of [-1, 1]) assert.equal(z.root.getObjectByName('arm' + sign).rotation.x, expected)
    const mesh = z.root.getObjectByName('spine').children.find((c) => c.isMesh)
    shapes.add(mesh.geometry)
    const copy = new Infected()
    copy.update(boss, 1, true)
    assert.equal(copy.root.getObjectByName('spine').children.find((c) => c.isMesh).geometry, mesh.geometry)
  }
  assert.equal(shapes.size, 5)
})
