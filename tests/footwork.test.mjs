import test from 'node:test'
import assert from 'node:assert/strict'
import { Match, HOP } from '../src/sim.ts'
import { maps } from '../src/field.ts'

function advance(m, steps) {
  for (let i = 0; i < steps; i++) m.tick()
}

function lane(map = 0, side = 0, key = 'KeyA', length = 22) {
  const m = new Match(2, 0, false, true, undefined, map, side)
  m.action('KeyX')
  const p = m.player,
    target = m.actors[1]
  assert.ok(m.visible(p, target))
  m.keys.add(key)
  advance(m, length)
  m.keys.clear()
  assert.equal(m.training.strafe.phase, 'brake', maps[map])
  return m
}
function brake(m, key = 'KeyD') {
  m.keys.add(key)
  for (let i = 0; i < 15 && m.training.strafe.phase === 'brake'; i++) m.tick()
  assert.equal(m.training.strafe.phase, 'fire')
  assert.equal(m.movementError, 0)
  m.keys.clear()
}
function fire(m, miss = false) {
  const [p, b] = m.actors
  p.yaw = Math.atan2(p.x - b.x, p.z - b.z)
  p.pitch = miss ? 1 : 0
  m.press()
  m.tick()
  m.primary = false
}

test('Both teams have a clear counter-strafe lane for either key across all arenas', () => {
  for (const [map, name] of maps.entries())
    for (const side of [0, 1])
      for (const key of ['KeyA', 'KeyD']) {
        for (const length of [15, 20, 25, 32, 40, 50, 55]) {
          const m = lane(map, side, key, length)
          brake(m, key === 'KeyA' ? 'KeyD' : 'KeyA')
          assert.ok(m.visible(...m.actors), name)
          fire(m)
          const run = m.training.strafe
          assert.deepEqual(
            [run.hits, run.streak, run.best, run.attempts],
            [1, 1, 1, 1],
            name + ' ' + side + ' ' + key,
          )
          assert.ok(m.marker > 0)
          assert.deepEqual([m.player.kills, m.hits, m.actors[1].hp, m.feed.length], [0, 0, 100, 0])
        }
      }
})
test('Coasting, standing still, shooting early, missing and waiting too long never earn credit', () => {
  for (const type of ['coast', 'early', 'miss', 'late']) {
    const m = lane()
    const run = m.training.strafe
    if (type === 'coast') advance(m, 40)
    if (type === 'late' || type === 'miss') brake(m)
    if (type === 'late') advance(m, 31)
    fire(m, type === 'miss')
    assert.equal(
      run.message,
      { coast: 'Tap the opposite key', early: 'Early', miss: 'Miss', late: 'Late' }[type],
    )
    assert.deepEqual([run.hits, run.attempts, run.streak], [0, 1, 0])
    advance(m, 20)
    fire(m)
    assert.equal(run.attempts, 1)
  }
})
test('Counter-strafe does not replace T drills or leak into combat or movement courses', () => {
  for (const mode of [0, 1, 2, 3, HOP]) {
    const m = new Match(mode, 2, false, true)
    if (mode === 2) m.actors.length = 1
    m.action('KeyX')
    assert.equal(m.training.strafe, undefined)
    assert.equal(m.training.mode, 0)
  }
  const m = lane()
  m.action('KeyT')
  assert.equal(m.training.strafe, undefined)
  assert.equal(m.training.mode, 1)
  m.action('KeyX')
  m.action('KeyX')
  assert.equal(m.training.mode, 0)
  assert.equal(m.moving, true)
})
test('New warm-up targets accept hits immediately. Combat spawns keep protection.', () => {
  const m = new Match(2, 1, false, false)
  fire(m)
  assert.equal(m.player.kills, 1)
  assert.equal(m.impactDamage, 100)
  assert.equal(m.impactKind, 'headkill')
  advance(m, 179)
  assert.ok(m.actors[1].hp)
  assert.equal(m.actors[1].shield, 0)
  for (const mode of [0, 1, 3]) assert.ok(new Match(mode, 1, false, false).actors.every((a) => a.shield > 0))
})
test('Hit feedback distinguishes head, body and lethal damage, clears on respawn and waits for confirmation', () => {
  const m = new Match(0, 1, false, false)
  m.netHit = () => {}
  m.damage(m.player, m.actors[1], false, 25, 0)
  assert.equal(m.marker, 0)
  m.applyHit(0, false, 25, 0)
  assert.equal(m.impactKind, 'body')
  assert.equal(m.impactDamage, 25)
  m.applyHit(0, true, 40, 0)
  assert.equal(m.impactKind, 'head')
  m.applyHit(0, false, 90, 0)
  assert.equal(m.impactKind, 'kill')
  assert.equal(m.impactDamage, 35)
  m.reset()
  assert.equal(m.marker, 0)
  assert.equal(m.impactDamage, 0)
})

test('Holding a strafe through a burst scores a single early attempt without a hit marker', () => {
  const m = lane()
  m.keys.add('KeyA')
  m.press()
  advance(m, 36)
  assert.ok(m.shots >= 2)
  assert.equal(m.training.strafe.attempts, 1)
  assert.equal(m.training.strafe.message, 'Early')
  assert.equal(m.marker, 0)
  m.primary = false
  m.keys.clear()
  advance(m, 30)
  m.keys.add('KeyA')
  advance(m, 20)
  assert.equal(m.training.strafe.phase, 'brake')
})
