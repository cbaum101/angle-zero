import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Match, step } from '../src/sim.ts'
import { fields, maps } from '../src/field.ts'
import { leaveGun, nearby, retention } from '../src/combat.ts'

// Drive the standard movement controller end-to-end. Stop and turn at
// each landing, without setting actor height or jumping between waypoints.
const trench = [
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
]
for (const [map, label, target, points] of [
  [
    2,
    'outdoor stairs and balcony',
    5.72,
    [
      [15.8, -6.2],
      [6.4, -6.2],
      [6.4, -14],
    ],
  ],
  [
    2,
    'office stairs',
    5.72,
    [
      [14.2, -15.1],
      [15.5, -15.1],
      [15.5, -8.35],
      [10, -8.34],
    ],
  ],
  [
    3,
    'shrine stairs',
    2.4,
    [
      [0, -8.5],
      [0, -1.3],
    ],
  ],
  [
    3,
    'rope bridge',
    -0.17,
    [
      [-12.8, 4],
      [-12.8, -4],
    ],
  ],
  [4, 'south trench and both exits', -1.58, trench],
  [4, 'north trench and both exits', -1.58, trench.map(([x, z]) => [x, -z])],
  [
    5,
    'outpost terrace',
    5.2,
    [
      [4, 5.2],
      [-2.5, 5.2],
      [-2.5, -5.2],
      [4, -5.2],
    ],
  ],
  [
    6,
    'stairs, side walkways and crosswalk',
    4,
    [
      [-2.86, -1],
      [-2.86, -6.36],
      [-4.35, -6.36],
      [-4.35, 0],
      [4.35, 0],
      [4.35, 6.36],
      [2.86, 6.36],
      [2.86, 1],
    ],
  ],
  [
    6,
    'beneath the deck',
    0,
    [
      [-4, -2],
      [-4, 2],
    ],
  ],
]) {
  test(maps[map] + ' · walk both directions through ' + label, () => {
    const m = new Match(0, 1, false, false, undefined, map)
    m.actors.length = 1
    const a = m.player,
      [x, z] = points[0],
      y = m.field.floor(x, z)
    a.spawn({ x, y, z })
    m.keys.add('KeyW')
    let min = Infinity,
      max = -Infinity
    for (const [u, v] of points.slice(1).concat(points.slice(0, -1).reverse())) {
      a.vx = a.vz = 0
      a.yaw = Math.atan2(a.x - u, a.z - v)
      for (let i = 0; i < 700 && Math.hypot(u - a.x, v - a.z) > 0.022; i++) {
        m.control(a, step)
        assert.ok(m.field.fits(a.x, a.z, a.y))
        min = Math.min(min, a.y)
        max = Math.max(max, a.y)
      }
      assert.ok(Math.hypot(u - a.x, v - a.z) < 0.025, JSON.stringify({ u, v, x: a.x, y: a.y, z: a.z }))
    }
    assert.ok(Math.abs((target < 0 ? min : max) - target) < 0.04)
    assert.ok(Math.abs(a.y - y) < 0.04)
  })
}
test('Construction · no shooting, picking up or walking through the upper deck', () => {
  const m = new Match(0, 1, false, false, undefined, 6)
  const [a, b] = m.actors
  a.spawn({ x: -4, z: 0, y: 0 })
  b.spawn({ x: -4, z: 0, y: 4 })
  assert.equal(m.visible(a, b), false)
  assert.equal(m.visible(b, a), false)
  assert.equal(retention(m.field, a, 0, 1, 0, 4, 50), 0)
  leaveGun(m, b, 'weapon', 0)
  assert.equal(m.drops[0].y, 4)
  assert.equal(nearby(m), undefined)
  assert.ok(!m.field.clear(a, b))
  const bridge = { x: 0, y: 4, z: 0 }
  for (const s of [-1, 1]) {
    let p = { x: s * 2.86, z: s, y: 0 }
    const first = m.field.route(p, bridge)
    assert.ok(Math.abs(first.x - p.x) < 0.2 && first.y === 4)
    for (let i = 0; i < 12 && !m.field.clear(p, bridge); i++) {
      const next = m.field.route(p, bridge)
      assert.ok(m.field.clear(p, next))
      p = next
    }
    assert.ok(m.field.clear(p, bridge))
  }
})
test('Construction · jumping under stairs stops at the underside', () => {
  const m = new Match(0, 1, false, false, undefined, 6)
  const a = m.player
  a.spawn({ x: 2.86, z: 4.65 })
  const roof = m.field.terrain.ceiling(a.x, a.z, 0, 0.33)
  assert.ok(roof > 1.78 && roof < 3)
  m.keys.add('Space')
  let max = 0
  for (let i = 0; i < 160; i++) {
    m.control(a, step)
    m.keys.clear()
    max = Math.max(max, a.y)
    assert.ok(a.view + 0.17 <= roof + 1e-5)
  }
  assert.ok(max > 0.1 && a.ground && a.y === 0)
})
for (const map of [2, 3, 4, 5, 6])
  test(maps[map] + ' · jumping, crouching and landing always leave a clear body', () => {
    const m = new Match(0, 1, false, false, undefined, map),
      a = m.player,
      f = fields[map]
    m.actors.length = 1
    let seed = 2971
    const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
    for (let i = 0; i < 50000; i++) {
      if (i % 500 === 0) a.spawn(f.nodes[Math.floor(random() * f.nodes.length)])
      if (i % 90 === 0) {
        a.yaw = random() * 6.28
        m.keys.clear()
        m.keys.add('KeyW')
        if (random() < 0.64) m.keys.add('Space')
        if (random() < 0.24) m.keys.add('KeyC')
      }
      m.control(a, step)
      assert.ok(
        f.fits(a.x, a.z, a.y, 0.33, a.eye + 0.17) && Number.isFinite(a.y) && a.y > -2,
        JSON.stringify([i, a.x, a.y, a.z, a.eye]),
      )
    }
  })
