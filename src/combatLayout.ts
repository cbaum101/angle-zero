import {dustSites} from './dust.ts'
import { distance, type Field, type Point } from './field.ts'

// Field retains the largest connected component for the imported arenas.
const bombs = new WeakMap<Field, Point[]>()
export function sitesFor(field: Field, map: number) {
  if(map===7)return dustSites
  const original = [
    { x: -8, z: 4 },
    { x: 8, z: 4 },
  ]
  if (map < 2) return original
  const cached = bombs.get(field)
  if (cached) return cached
  const nodes = field.nodes.filter(p=>Math.abs(p.y??0)<=0.15)
  const sites = [-1, 1].map((sign) => {
    const ideal = { x: sign * field.w * 0.5, z: field.d * 0.23 }
    // Prefer a full plant circle. A tighter site remains playable if
    // the mesh grows in future map revisions.
    const candidates = nodes
      .filter((p) => sign * p.x > 3)
      .sort((a, b) => distance(ideal, a) - distance(ideal, b))
    for (const clearance of [2, 1.95, 1.5, 0.5]) {
      const point = candidates.find((p) => field.free(p.x, p.z, 0, clearance))
      if (point) return point
    }
    return candidates[0] ?? nodes[0]
  })
  bombs.set(field, sites)
  return sites
}

type Lane = { start: Point; targets: Point[] }
const lanes = new WeakMap<Field, Map<number, Lane>>()
export function trainingLane(field: Field, side: number) {
  const existing = lanes.get(field) ?? new Map<number, Lane>()
  const cached = existing.get(side)
  if (cached) return cached
  const sign = side ? -1 : 1
  const nodes = field.nodes.filter(p=>Math.abs(p.y??0)<=0.15)
  const preferred = { x: 0, z: sign * 9 }
  const startList = [...nodes].sort((a, b) => distance(a, preferred) - distance(b, preferred))
  for (const start of startList) {
    const targets = nodes.filter(
      (q) =>
        sign * (start.z - q.z) >= 5 &&
        sign * (start.z - q.z) <= 10 &&
        Math.abs(start.x - q.x) < 5 &&
        field.clear(start, q),
    )
    if (targets.length < 4) continue
    targets.sort((a, b) => Math.abs(start.x - a.x) - Math.abs(start.x - b.x))
    const lane = { start, targets }
    existing.set(side, lane)
    lanes.set(field, existing)
    return lane
  }
  throw Error('No clear training lane')
}

export function practiceTarget(field: Field, side: number, p: Point, minimum: number) {
  const targets = trainingLane(field, side).targets
  const valid = targets.filter((t) => distance(t, p) > minimum)
  const visible = valid.filter((t) => field.clear(p, t))
  const pool = visible.length ? visible : valid
  return pool.length
    ? pool[Math.floor(Math.random() * pool.length)]
    : targets.reduce((a, b) => (distance(a, p) > distance(b, p) ? a : b))
}
