import test from 'node:test'
import assert from 'node:assert/strict'
import { Match, step } from '../src/sim.ts'

test('Jungle duel bots cross the top stair instead of falling off and repeating the climb', () => {
  const game = new Match(0, 3, true, false, undefined, 3)
  const [player, bot] = game.actors
  player.spawn({ x: -9.35, z: 16.35 })
  bot.spawn({ x: 9.35, z: -16.35 })
  let peak = 0
  for (let frame = 0; frame < 15 / step && !bot.seen; frame++) {
    game.tick()
    peak = Math.max(peak, bot.y)
    assert.ok(Math.abs(bot.y - bot.lastY) <= game.field.stepHeight + 0.001)
  }
  assert.ok(peak >= 2.4)
  assert.ok(bot.seen > 0)
})

test('Winter bots step around the angled trench tip without clipping or teleporting', () => {
  const game = new Match(0, 3, true, false, undefined, 4)
  const [player, bot] = game.actors
  player.spawn({ x: 8.55, y: 0.02, z: 15.7 })
  bot.spawn({ x: 8.405257171, y: -1.58, z: -9.69943835 })
  for (let frame = 0; frame < 3 / step; frame++) {
    game.tick()
    assert.ok(game.field.fits(bot.x, bot.z, bot.y))
    assert.ok(Math.hypot(bot.x - bot.lastX, bot.z - bot.lastZ) <= 4.1 * step + 0.0001)
  }
  assert.ok(bot.x > 9)
  assert.ok(bot.y > -1)
})

test('Only one path search per opening tick in 5v5, with all nine bots moving within 80 ms', (t) => {
  t.mock.method(Math, 'random', () => 0.48)
  const game = new Match(3, 2, true, false, undefined, 3)
  const route = t.mock.method(game.field, 'route')
  for (let frame = 0; frame < 9; frame++) {
    const prior = route.mock.callCount()
    game.tick()
    assert.ok(route.mock.callCount() - prior <= 1)
  }
  assert.ok(game.actors.slice(1).every((a) => a.target >= 0 && a.speed > 0))
})

test('A visible enemy needs no search, but a new smoke screen causes immediate replanning', (t) => {
  const game = new Match(0, 1, true, false)
  const [player, bot] = game.actors
  player.spawn({ x: 0, z: 9 })
  bot.spawn({ x: 0, z: 3 })
  const route = t.mock.method(game.field, 'route')
  for (let frame = 0; frame < 40; frame++) game.tick()
  assert.ok(bot.seen > 0)
  assert.equal(route.mock.callCount(), 0)
  game.utility.clouds.push({ x: 0, y: 1.5, z: 6, birth: game.elapsed, cuts: [] })
  game.tick()
  assert.equal(bot.seen, 0)
  assert.equal(route.mock.callCount(), 1)
})
