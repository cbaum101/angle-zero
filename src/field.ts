import { obstacles, yard } from './arena.ts'
import { crossCover, hall } from './crossline.ts'

export type Point = { x: number; z: number }
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
export const maps = ['Crossline', 'Relay Yard']
export const teams = ['NOVA', 'ROGUE']
export const primaryNames = ['AR-7', 'C4 Sentinel', 'Kestrel .90', 'Meridian .90']
export const gloves = ['Circuit Ivy', 'Night Orchid', 'Ion Frost']
export const primaryId = (side: number, sniper: boolean) => Number(!side) + (sniper ? 2 : 0)

// Ray vs a box centered relative to the eye. Directions need not be normalized.
export function box(
  x: number,
  y: number,
  z: number,
  dx: number,
  dy: number,
  dz: number,
  w: number,
  h: number,
  d: number,
) {
  const a = x / (dx || 1e-10),
    b = y / (dy || 1e-10),
    c = z / (dz || 1e-10)
  const p = Math.abs(w / (dx || 1e-10)),
    q = Math.abs(h / (dy || 1e-10)),
    r = Math.abs(d / (dz || 1e-10))
  const enter = Math.max(0, a - p, b - q, c - r)
  return enter <= Math.min(a + p, b + q, c + r) ? enter : Infinity
}
export class Field {
  nodes: Point[] = []
  edges: number[][] = []
  pairs: Point[] = []
  pads: Point[] = []
  constructor(
    public w: number,
    public d: number,
    public boxes: typeof obstacles,
  ) {
    // Connect only the eight neighbouring cells, even on large arenas.
    const grid: (number | undefined)[][] = []
    for (let z = -d + 1; z <= d - 1; z += 1.5) {
      const row: (number | undefined)[] = []
      const above = grid.at(-1)
      grid.push(row)
      for (let i = 0, x = -w + 1; x <= w - 1; i++, x += 1.5) {
        if (!this.free(x, z, 0, 0.46)) continue
        const p = { x, z }
        const id = this.nodes.length
        row[i] = id
        this.nodes.push(p)
        this.edges.push([])
        for (const j of [row[i - 1], above?.[i - 1], above?.[i], above?.[i + 1]]) {
          if (j === undefined || !this.clear(p, this.nodes[j])) continue
          this.edges[id].push(j)
          this.edges[j].push(id)
        }
      }
    }
    // Spawn pairs rotate exactly 180 degrees. Reject positions with exposed eye-to-eye or shoulder lines.
    for (let x = 1 - w; x < w; x += 1)
      for (let z = d - 3.75; z <= d - 1.5; z += 0.75) {
        if (!this.free(x, z, 0, 0.86) || !this.free(-x, -z, 0, 0.86)) continue
        this.pads.push({ x, z }, { x: -x, z: -z })
        if ([-0.4, 0, 0.4].every((offset) => this.cover(x + offset, 1.8, z, -2 * x, 0, -2 * z) < 1))
          this.pairs.push({ x, z })
      }
    if (!this.pairs.length) throw Error('No occluded spawn pairs')
  }
  surface(x: number, y: number, z: number) {
    if (y < 0.04) return 'concrete'
    const prop = this.boxes.find(
      (b) =>
        Math.abs(x - b.x) < b.w * 0.5 + 0.045 && Math.abs(z - b.z) < b.d * 0.5 + 0.045 && y < b.h + 0.045,
    )
    if (!prop) return 'concrete'
    if (prop.w === 0.3) return 'metal'
    return prop.h < (this.boxes === crossCover ? 2.3 : 2) ? 'wood' : 'metal'
  }
  free(x: number, z: number, y = 0, r = 0.33) {
    return (
      Math.abs(x) <= this.w - r &&
      Math.abs(z) <= this.d - r &&
      !this.boxes.some(
        (o) => o.h > y + 0.001 && Math.abs(x - o.x) < o.w * 0.5 + r && Math.abs(z - o.z) < o.d * 0.5 + r,
      )
    )
  }
  cover(x: number, y: number, z: number, dx: number, dy: number, dz: number, margin = 0) {
    let t = Math.min(
      dx ? (Math.sign(dx) * this.w - x) / dx : Infinity,
      dz ? (Math.sign(dz) * this.d - z) / dz : Infinity,
      dy < 0 ? -y / dy : Infinity,
    )
    const rx = x + dx * t,
      rz = z + dz * t
    const x0 = Math.min(x, rx) - margin,
      x1 = Math.max(x, rx) + margin
    const z0 = Math.min(z, rz) - margin,
      z1 = Math.max(z, rz) + margin
    for (const o of this.boxes) {
      // Reject entire rows beyond the swept ray before doing slab intersections.
      if (o.z - o.d * 0.5 > z1 || o.z + o.d * 0.5 < z0 || o.x - o.w * 0.5 > x1 || o.x + o.w * 0.5 < x0)
        continue
      if (dy >= 0 && y > o.h) continue
      t = Math.min(
        t,
        box(o.x - x, o.h * 0.5 - y, o.z - z, dx, dy, dz, o.w * 0.5 + margin, o.h * 0.5, o.d * 0.5 + margin),
      )
    }
    return t
  }
  clear(a: Point, b: Point) {
    return this.cover(a.x, 0.5, a.z, b.x - a.x, 0, b.z - a.z, 0.329) >= 1
  }
  route(a: Point, b: Point) {
    if (this.clear(a, b)) return b
    const { nodes, edges } = this
    let first = -1,
      min = Infinity
    nodes.forEach((p, i) => {
      const d = (p.x - a.x) ** 2 + (p.z - a.z) ** 2
      if (d < min && this.clear(a, p)) {
        min = d
        first = i
      }
    })
    if (first < 0) return b
    const queue = [first],
      prev: number[] = []
    prev[first] = -1
    for (let k = 0; k < queue.length; k++) {
      let i = queue[k]
      if (this.clear(nodes[i], b)) {
        while (prev[i] !== -1 && !this.clear(a, nodes[i])) i = prev[i]
        return nodes[i]
      }
      for (const n of edges[i])
        if (prev[n] === undefined) {
          prev[n] = i
          queue.push(n)
        }
    }
    return nodes[first]
  }
  // Find five compatible opposed pairs with no initial cross-team firing lane.
  // Randomized backtracking removes the chance of failing on a poor last choice.
  opening() {
    const pick = (pool: Point[], n: number): Point[] | null => {
      while (pool.length >= n) {
        const i = Math.floor(Math.random() * pool.length),
          a = pool[i]
        pool[i] = pool[pool.length - 1]
        pool.pop()
        if (n === 1) return [a]
        const next = pool.filter(
          (b) =>
            distance(a, b) >= 2 &&
            [-0.32, 0, 0.32].every((o) => this.cover(a.x + o, 1.75, a.z, -a.x - b.x, 0, -a.z - b.z) < 1),
        )
        const tail = pick(next, n - 1)
        if (tail) return [a, ...tail]
      }
      return null
    }
    const layout = pick(this.pairs.slice(), 5)
    if (!layout) throw Error('No safe five-pair opening')
    return layout
  }
  // Deathmatch has no teams. Rank every valid pad by visibility and distance to live actors.
  safest(live: Point[], sign = 0) {
    let best = -Infinity,
      choice = this.pads[0]
    for (const p of this.pads) {
      if (sign && p.z * sign < 0) continue
      if (live.some((b) => distance(p, b) < 1.1)) continue
      const threats = sign ? live.filter((b) => 'side' in b && b.side !== (sign > 0 ? 0 : 1)) : live
      const nearest = Math.min(40, ...threats.map((b) => distance(p, b)))
      let score = nearest + Math.random() * 2.5
      if (nearest < 5) score -= 200
      for (const b of threats) if (this.cover(p.x, 1.61, p.z, b.x - p.x, 0, b.z - p.z) >= 1) score -= 24
      if (score > best) {
        choice = p
        best = score
      }
    }
    return choice
  }
}
export const fields = [new Field(hall.w, hall.d, crossCover), new Field(yard.w, yard.d, obstacles)]
