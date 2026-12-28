import type { Field, Point } from './field.ts'

const lanes = [0, -0.62, 0.62, -0.32, 0.32, -0.85, 0.85]
const heights = [1.02, 1.61, 1.8]
const offsets = [-0.4, 0, 0.4]
const verified = new WeakMap<Field, Map<Point, boolean>>()

// Score both ends using actual ground height. Probe independent shoulder
// offsets along the arena width and perpendicular to the initial aim.
function protectedPair(field: Field, { x, z }: Point) {
  const range = Math.sqrt(x * x + z * z)
  if (range < 0.7 * field.d) return false
  const y = field.floor(x, z),
    opposite = field.floor(-x, -z)
  if (!field.fits(x, z, y, 0.5) || !field.fits(-x, -z, opposite, 0.5)) return false
  for (const [sx, sz] of [
    [1, 0],
    [z / range, -x / range],
  ]) {
    for (const a of offsets)
      for (const b of offsets) {
        const dx = -2 * x + (b - a) * sx,
          dz = -2 * z + (b - a) * sz
        for (const eye of heights)
          for (const target of heights) {
            const dy = opposite + target - y - eye
            if (
              !(field.cover(x + a * sx, y + eye, z + a * sz, dx, dy, dz) < 0.99) ||
              !(field.cover(-x + b * sx, opposite + target, -z + b * sz, -dx, -dy, -dz) < 0.99)
            )
              return false
          }
      }
  }
  return true
}

// Both peers have the same static geometry and round number, even after
// a relay handover. Do not depend on the local player or a random seed.
export function duelSpawn(field: Field, round: number): Point {
  const index = round - 1
  const width = field.pairs.reduce((w, p) => Math.max(w, Math.abs(p.x)), 0)
  const target = lanes[index % lanes.length] * width
  const depth = field.d - 1.5 - (index % 4) * 0.75
  const score = (p: Point) => Math.abs(p.x - target) + 0.3 * Math.abs(p.z - depth)
  let cache = verified.get(field)
  if (!cache) verified.set(field, (cache = new Map()))
  // Check nearest candidates first, and cache only the tested points.
  const options = field.pairs.slice().sort((a, b) => score(a) - score(b))
  for (const p of options) {
    if (!cache.has(p)) cache.set(p, protectedPair(field, p))
    if (cache.get(p)) return p
  }
  // A custom field without a fully screened pad can still use its original
  // occluded Field pair rather than spawning at invalid coordinates.
  return options[0]
}
