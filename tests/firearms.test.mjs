import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Match } from '../src/sim.ts'
import { guns, primaries, pistols } from '../src/firearms.ts'
import { primaryId } from '../src/field.ts'

for (const side of [0, 1]) {
  test('Quick picks and wheel share labels and ammunition, side ' + side, () => {
    const m = new Match(2, 1, false, false, undefined, 0, side)
    for (const sniper of [false, true]) {
      m.buy(sniper)
      const g = primaries[primaryId(side, sniper)]
      assert.equal(m.primaryLabel, g.name)
      m.ammo[0] = 2
      m.weapon(g.id)
      assert.equal(m.ammo[0], 2)
      m.weapon('mach_m249')
      m.buy(sniper)
      assert.equal(m.ammo[0], 2)
    }
    m.ammo[1] = 3
    m.weapon('pist_revolver')
    m.sidearm()
    assert.equal(m.pistolLabel, pistols[side].name)
    assert.equal(m.ammo[1], 3)
  })
}
test('All 34 wheel picks fire, stop on release and reload the correct magazine', () => {
  assert.equal(new Set(guns.map((g) => g.id)).size, 34)
  for (const gun of guns) {
    const m = new Match(2, 1, false, false)
    assert.ok(m.weapon(gun.id))
    const advance = (n) => {
      for (let i = 0; i < n; i++) m.tick()
    }
    assert.equal(m.slot, gun.slot)
    assert.equal(m.slot ? m.pistolLabel : m.primaryLabel, gun.name)
    assert.equal(m.spec(m.slot), gun)
    m.player.pitch = 0.6
    m.press()
    advance(76)
    m.clear()
    const spent = gun.mag - m.ammo[m.slot]
    assert.ok(gun.automatic ? spent > 1 : spent === 1, gun.name)
    advance(30)
    assert.equal(m.ammo[m.slot], gun.mag - spent)
    m.action('KeyR')
    advance(Math.ceil(120 * gun.reload) + 3)
    assert.equal(m.ammo[m.slot], gun.mag)
    assert.equal(m.reserve[m.slot], gun.reserve - spent)
  }
})
