import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Match } from '../src/sim.ts'
import { fields, maps } from '../src/field.ts'

const showdown = maps.indexOf('Showdown')
test('Showdown · all mirrored starts clear cover and protect both shoulders', () => {
  assert.notEqual(showdown, -1)
  const field = fields[showdown]
  assert.ok(field.pairs.length > 0)
  for (const p of field.pairs) {
    for (const direction of [-1, 1]) {
      const x = p.x * direction,
        z = p.z * direction
      assert.ok(field.free(x, z, 0, 0.8))
      assert.ok(!field.clear({ x, z }, { x: -x, z: -z }))
      for (const shoulder of [-0.25, 0, 0.25]) {
        assert.ok(field.cover(x, 1.61, z, -2 * x + shoulder, 0, -2 * z) < 1)
      }
    }
  }
})
for (const [rule, weapon] of [
  [1, 'snip_awp'],
  [2, 'pist_deagle'],
]) {
  for (const side of [0, 1])
    test(weapon + ' · duel restricts both teams and survives round reset for side ' + side, () => {
      const m = new Match(0, 1, false, false, undefined, showdown, side)
      m.restrictDuel(rule)
      for (let i = 0; i < 3; i++) {
        const slot = rule - 1
        assert.equal(m.duelRule, rule)
        assert.equal(m.slot, slot)
        assert.equal(m.loadout[slot].id, weapon)
        assert.equal(m.ammo[slot], m.spec(slot).mag)
        assert.equal(m.reserve[slot], m.spec(slot).reserve)
        assert.equal(m.weapon('rif_ak47'), false)
        assert.equal(m.buy(false), false)
        assert.equal(m.sidearm(), false)
        for (const key of ['KeyQ', 'Digit1', 'Digit2', 'Digit3', 'KeyE']) m.action(key)
        assert.equal(m.slot, slot)
        assert.equal(m.loadout[slot].id, weapon)
        const foe = m.actors[1]
        m.shoot(foe, m.player)
        assert.equal(foe.cool, m.spec(slot).interval)
        m.ammo[slot] = 0
        m.applyHit(1, true, 150, slot)
        assert.equal(m.feed.at(-1).label, m.loadout[slot].name)
        assert.ok(m.wait)
        for (let frame = 0; frame < 254; frame++) m.tick()
        assert.equal(m.round, i + 2)
        assert.ok(m.player.hp)
      }
    })
}
test('Side modes and an invalid rule leave equipment unlocked', () => {
  for (const [mode, rule] of [
    [0, 3],
    [1, 2],
    [2, 1],
    [3, 2],
  ]) {
    const m = new Match(mode, 1, false, false)
    m.restrictDuel(rule)
    assert.equal(m.duelRule, 0)
    m.switch(2)
    assert.equal(m.slot, 2)
  }
})
