import test from 'node:test'
import assert from 'node:assert/strict'
import { terrains } from '../src/terrain.ts'
import { Match } from '../src/sim.ts'
import { walk } from './paths15.mjs'

function route(map, height, points) {
  const m = new Match(0, 1, false, false, undefined, map)
  const frames = walk([map, height, points], m)
  assert.ok(frames.every((coords) => coords.every(Number.isFinite)))
  return frames
}

test('City · enter the office from the stairwell and descend at the landing', () => {
  route(2, 5.72, [
    [14.2, -15.1],
    [15.5, -15.1],
    [15.5, -8.35],
    [10, -8.34],
  ])
})

test('Jungle · cross the sagging bridge and return over the stream', () => {
  route(3, -0.17, [
    [-12.8, 4],
    [-12.8, -4],
  ])
})

for (const sign of [-1, 1]) {
  test('Winter · descend and leave the central ramp, side ' + sign, () => {
    const result = route(
      4,
      -1.58,
      [
        [1.18, 4.9],
        [0.2, 8.96],
        [0, 9.6],
        [0.2, 8.96],
        [1.18, 4.9],
      ].map(([x, z]) => [x, z * sign]),
    )
    assert.equal(result.at(-1)[1], 0.02)
  })
  test('Winter · cross every bend and emerge from the opposite ramp, side ' + sign, () => {
    const result = route(
      4,
      -1.58,
      [
        [-12.35, 14.6],
        [-11.35, 10.55],
        [-11.1, 9.85],
        [-8.4, 10.5],
        [-2.8, 8.9],
        [2.8, 10.4],
        [8.4, 9],
        [11, 9.45],
        [11, 10.45],
        [10.32, 14.55],
      ].map(([x, z]) => [x, z * sign]),
    )
    assert.equal(result.at(-1)[1], 0.02)
    const t = terrains[2]
    assert.ok(t.cover(0, -1, sign * 9.6, 0, 0, sign) < 2)
    assert.ok(t.cover(0, -1, sign * 9.6, 0, 0, sign) > 0.6)
    assert.ok(Math.abs(t.cover(0, 1, sign * 9.6, 0, -1, 0) - 2.58) < 0.001)
  })
  test('Paradise · enter through the gate, side ' + sign, () => {
    route(5, 0, [
      [0, 16.2 * sign],
      [0, 11.7 * sign],
    ])
  })
}
test('Paradise · cross the terrace between the two staircases', () => {
  route(5, 5.2, [
    [4, 5.2],
    [-2.5, 5.2],
    [-2.5, -5.2],
    [4, -5.2],
  ])
})

test('Construction · enter both open containers, keep upper and lower walkways separate', () => {
  route(6, 0.2, [
    [-10, 7.5],
    [-10, 15.35],
  ])
  route(6, 0.2, [
    [9.6, -7.5],
    [9.6, -15.35],
  ])
  const t = terrains[4]
  assert.equal(t.floor(-4.35, 2, 0.405, 0.33), 0)
  assert.equal(t.floor(-4.35, 2, 4.405, 0.33), 4)
  assert.equal(t.ceiling(-4.35, 2, 0, 0.33), 3.84)
  assert.ok(t.blocked(-4.35, 2, 2.3, 0.33))
  assert.ok(!t.blocked(-4.35, 2, 0, 0.33))
  assert.ok(!t.blocked(-4.35, 2, 4, 0.33))
  assert.equal(t.cover(-4.35, 5, 2, 0, -1, 0), 1)
})
