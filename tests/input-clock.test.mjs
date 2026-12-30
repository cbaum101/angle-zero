import test from 'node:test'
import assert from 'node:assert/strict'
import { Match } from '../src/sim.ts'
import { InputClock } from '../src/inputClock.ts'

// Same browser event sequence at 120, 60, 30, 10 and uneven FPS.
// Shots face the ceiling and the bot is stationary to isolate the timing.
function replay(intervals) {
  const m = new Match(0, 2, false, false)
  m.ai = () => {}
  m.player.spawn({ x: 0, z: 8 })
  m.player.pitch = 0.95
  const clock = new InputClock()
  const shots = []
  let ticks = 0
  const tick = () => {
    const before = m.shots
    m.tick()
    ticks++
    if (m.shots !== before) shots.push(ticks)
    return !m.over
  }
  const events = [
    [12, 'KeyD'],
    [47, '-KeyD'],
    [88, 'press'],
    [192, 'release'],
    [201, 'KeyA'],
    [202, '-KeyA'],
    [250, 'KeyW'],
    [289, 'KeyC'],
    [292, 'Space'],
    [293, '-KeyC'],
    [297, '-Space'],
    [321, '-KeyW'],
    [409, 'KeyA'],
    [504, '-KeyA'],
    [531, 'press'],
    [741, 'release'],
  ]
  let frame = 0
  for (let now = 0; now < 1000; ) {
    now = Math.min(1000, now + intervals[frame++ % intervals.length])
    while (events.length && events[0][0] <= now) {
      const [at, input] = events.shift()
      clock.advance(at, m.keys, tick)
      if (input === 'press') m.press()
      else if (input === 'release') m.primary = false
      else if (input.startsWith('-')) clock.up(m.keys, input.slice(1))
      else {
        clock.down(input)
        m.keys.add(input)
        m.action(input)
      }
    }
    clock.advance(now, m.keys, tick, true)
    assert.ok(clock.alpha >= 0 && clock.alpha < 1)
  }
  assert.equal(ticks, 120)
  assert.deepEqual(shots, [11, 23, 64, 76, 88])
  assert.equal(m.keys.size, 0)
  const { x, y, z, vx, vy, vz } = m.player
  return [x, y, z, vx, vy, vz, m.ammo[0]]
}

test('Timestamped Crossline movement and trigger edges give identical shots and positions across frame rates', () => {
  const expected = replay([1000 / 120])
  for (const intervals of [[1000 / 60], [1000 / 30], [100], [2, 74, 11, 95, 5, 31, 18, 60]])
    assert.deepEqual(replay(intervals), expected)
})

test('A sub-tick direction tap lasts one step, never cancels a newer hold and clears on resume', () => {
  const clock = new InputClock()
  const keys = new Set()
  const inputs = []
  function tick() {
    inputs.push([...keys])
    return true
  }
  function down(key) {
    clock.down(key)
    keys.add(key)
  }
  down('KeyD')
  clock.up(keys, 'KeyD')
  down('KeyW')
  clock.up(keys, 'KeyW')
  down('KeyW')
  clock.advance(20, keys, tick, true)
  assert.deepEqual(inputs, [['KeyD', 'KeyW'], ['KeyW']])
  down('KeyA')
  clock.up(keys, 'KeyA')
  keys.clear()
  clock.reset(1200)
  down('KeyA')
  clock.advance(1220, keys, tick, true)
  assert.deepEqual(inputs.slice(2), [['KeyA'], ['KeyA']])
})

test('Stale RAF timestamps, event storms and long stalls never run extra simulation ticks', () => {
  const clock = new InputClock()
  const keys = new Set()
  let n = 0
  const tick = () => {
    n++
    return true
  }
  clock.reset(500)
  clock.advance(520, keys, tick)
  clock.advance(516, keys, tick, true)
  clock.advance(525, keys, tick, true)
  assert.equal(n, 3)
  for (let at = 525; at < 1525; at++) clock.advance(at, keys, tick)
  clock.advance(1525, keys, tick, true)
  assert.equal(n, 15)
  clock.advance(1550, keys, tick, true)
  assert.equal(n, 18)
  clock.advance(
    1650,
    keys,
    () => {
      n++
      return false
    },
    true,
  )
  assert.equal(n, 19)
  assert.equal(clock.alpha, 0)
})
