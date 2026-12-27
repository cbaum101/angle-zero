export const paths = [
  [
    2,
    5.72,
    [
      [15.9, -6.2],
      [6.4, -6.2],
      [6.4, -10],
      [8.2, -10],
    ],
  ],
  [
    3,
    2.4,
    [
      [0, -8.5],
      [0, -1.4],
    ],
  ],
  [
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
    ],
  ],
  [
    5,
    5.2,
    [
      [4, 5.2],
      [-2.5, 5.2],
      [-2.5, 0],
    ],
  ],
  [
    6,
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
    0,
    [
      [-4, -2],
      [-4, 2],
    ],
  ],
]
export function walk([map, height, points], m = window.match(), visit = () => {}) {
  const a = m.player
  const [x, z] = points[0]
  m.ai = () => {}
  m.actors[1].x = 17
  m.actors[1].z = 16
  a.spawn({ x, z, y: m.field.floor(x, z) })
  const out = []
  let min = Infinity,
    max = -Infinity
  for (const [u, v] of points.slice(1).concat(map === 6 || map === 4 ? [] : points.slice(0, -1).reverse())) {
    m.keys.add('KeyW')
    m.keys.add('ShiftLeft')
    let frames = 0
    while (Math.hypot(a.x - u, a.z - v) > 0.1 && frames++ < 750) {
      a.yaw = Math.atan2(a.x - u, a.z - v)
      m.tick()
      min = Math.min(a.y, min)
      max = Math.max(a.y, max)
    }
    m.keys.clear()
    for (let j = 0; j < 38; j++) m.tick()
    visit(out.length)
    out.push([a.x, a.y, a.z].map((n) => +n.toFixed(2)))
    if (frames >= 750) throw Error('blocked ' + JSON.stringify([map, u, v, out]))
  }
  if (Math.abs((height < 0 ? min : max) - height) > 0.08) throw Error(JSON.stringify([map, min, max, out]))
  return out
}
