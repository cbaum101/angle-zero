import {street} from './showdown.ts'
import {dustCover} from './dust.ts'
import { terrains } from './terrain.ts'
import pvp from './pvp14Cover.json' with { type: 'json' }
import { primaries } from './firearms.ts'
import { obstacles, yard } from './arena.ts'
import { crossCover, hall, gallery, galleryFloor, grade } from './crossline.ts'

export type Point = { x: number; z: number; y?: number }
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
export const maps = ['Crossline', 'Relay Yard', 'City', 'Jungle', 'Winter', 'Paradise', 'Construction','Dust II','Showdown']
export const teams = ['NOVA', 'ROGUE']
export const primaryNames = primaries.map((g) => g.name)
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
// Align the narrow Construction stairs at ±5 cells, their landings at
// ±11 cells and the crosswalk at z=0. A misaligned grid isolates the bridge.
const catwalkGrid = 0.578
export class Field {
  nodes: Point[] = []
  edges: number[][] = []
  pairs: Point[] = []
  pads: Point[] = []
  // Static cover is indexed once. A standard player probe hits one bucket,
  // including any boxes overlapping its radius in neighbouring buckets.
  private cells?: (typeof obstacles)[]
  private stride = 0
  private near(x: number, z: number, r: number) {
    return this.cells && r <= 0.4
      ? (this.cells[Math.floor((z + this.d) / 2) * this.stride + Math.floor((x + this.w) / 2)] ?? this.boxes)
      : this.boxes
  }
  readonly stepHeight: number
  constructor(
    public w: number,
    public d: number,
    public boxes: typeof obstacles,
    readonly gridStep = 1.5,
    readonly terrain?: (typeof terrains)[number],
  ) {
    this.stepHeight = terrain ? 0.405 : 0.225
    if (terrain) {
      this.stride = Math.ceil(w)
      this.cells = []
      for (let z = -d; z < d; z += 2)
        for (let x = -w; x < w; x += 2)
          this.cells.push(
            boxes.filter(
              (o) => Math.abs(x + 1 - o.x) <= 1.4 + o.w / 2 && Math.abs(z + 1 - o.z) <= 1.4 + o.d / 2,
            ),
          )
    }
    // A cell can have both a passage and a catwalk. Keep separate nodes,
    // connecting levels only across slopes or steps the controller can climb.
    let above: number[][] = []
    const start = (extent: number) =>
      terrain && gridStep === catwalkGrid ? -Math.floor((extent - 1) / gridStep) * gridStep : 1 - extent
    for (let z = start(d); z <= d - 1 + 1e-8; z += gridStep) {
      const row: number[][] = []
      for (let i = 0, x = start(w); x <= w - 1 + 1e-8; i++, x += gridStep) {
        const ids: number[] = (row[i] = [])
        let next = 6
        for (;;) {
          const y = terrain ? terrain.floor(x, z, next, 0.33) : 0
          if (!Number.isFinite(y) || y > next + 0.001) break
          next = y - 0.01
          if (this.fits(x, z, y, gridStep < 1 ? 0.33 : 0.46)) {
            const p = terrain ? { x, y, z } : { x, z }
            const id = this.nodes.length
            ids.push(id)
            this.nodes.push(p)
            this.edges.push([])
            for (const adjacent of [row[i - 1], above[i - 1], above[i], above[i + 1]]) {
              if (!adjacent) continue
              for (const j of adjacent) {
                if (!this.clear(p, this.nodes[j])) continue
                this.edges[id].push(j)
                this.edges[j].push(id)
              }
            }
          }
          if (!terrain) break
        }
      }
      above = row
    }
    if (gridStep < 1) {
      // Decorative interiors and narrow gaps can leave isolated grid islands.
      // Keep only the component linking the spawn lanes for bots and objectives.
      const seen = new Uint8Array(this.nodes.length)
      let largest: number[] = []
      for (let start = 0; start < seen.length; start++) {
        if (seen[start]) continue
        const queue = [start]
        seen[start] = 1
        for (const u of queue)
          for (const v of this.edges[u])
            if (!seen[v]) {
              seen[v] = 1
              queue.push(v)
            }
        if (queue.length > largest.length) largest = queue
      }
      const ids = new Map(largest.map((v, i) => [v, i]))
      this.nodes = largest.map((v) => this.nodes[v])
      this.edges = largest.map((v) => this.edges[v].map((u) => ids.get(u)!))
    }
    // Spawn pairs rotate exactly 180 degrees. Reject positions with exposed eye-to-eye or shoulder lines.
    for (let x = 1 - w; x < w; x += 1)
      for (let z = d - 3.75; z <= d - 1.5; z += 0.75) {
        if (!this.free(x, z, 0, 0.86) || !this.free(-x, -z, 0, 0.86)) continue
        const y = this.floor(x, z),
          opposite = this.floor(-x, -z)
        if (Math.abs(y) > 0.2 || Math.abs(opposite) > 0.2) continue
        if (
          terrain &&
          (this.nearestNode({ x, z, y }) < 0 || this.nearestNode({ x: -x, z: -z, y: opposite }) < 0)
        )
          continue
        this.pads.push({ x, z, y }, { x: -x, z: -z, y: opposite })
        if ([-0.4, 0, 0.4].every((offset) => this.cover(x + offset, 1.8, z, -2 * x, 0, -2 * z) < 1))
          this.pairs.push({ x, z })
      }
    if (!this.pairs.length) throw Error('No occluded spawn pairs')
  }
  surface(x: number, y: number, z: number) {
    if (y < 0.04) return 'concrete'
    if (this.boxes === crossCover && y <= galleryFloor(x,z,0.045)+0.045) return 'metal'
    const prop = this.boxes.find(
      (b) =>
        Math.abs(x - b.x) < b.w * 0.5 + 0.045 && Math.abs(z - b.z) < b.d * 0.5 + 0.045 && y < b.h + 0.045,
    )
    if (!prop) return 'concrete'
    if (prop.w === 0.3) return 'metal'
    return prop.h < (this.boxes === crossCover ? 2.3 : 2) ? 'wood' : 'metal'
  }
  floor(x: number, z: number, maxY = 0.405, r = 0.33) {
    let y = this.terrain ? this.terrain.floor(x, z, maxY, r) : 0
    if (this.boxes === crossCover) {
      const deck = galleryFloor(x,z,r)
      if (deck <= maxY+0.001) y = deck
    }
    for (const o of this.near(x, z, r))
      if (o.h <= maxY + 0.001 && Math.abs(x - o.x) < o.w / 2 + r && Math.abs(z - o.z) < o.d / 2 + r)
        y = Math.max(y, o.h)
    return y
  }
  free(x: number, z: number, y = 0, r = 0.33, height = 1.78) {
    if (this.terrain && y === 0) y = Math.max(0, this.terrain.floor(x, z, 0.25, r))
    return this.fits(x, z, y, r, height)
  }
  // Exact feet clearance for physics, including jumps at y=0. Unlike spawn
  // clearance this must never promote the actor onto a nearby step.
  fits(x: number, z: number, y: number, r = 0.33, height = 1.78) {
    return (
      Math.abs(x) <= this.w - r &&
      Math.abs(z) <= this.d - r &&
      (this.boxes !== crossCover || galleryFloor(x,z,r) <= y+0.001) &&
      !this.terrain?.blocked(x, z, y, r, height) &&
      !this.near(x, z, r).some(
        (o) => o.h > y + 0.001 && Math.abs(x - o.x) < o.w * 0.5 + r && Math.abs(z - o.z) < o.d * 0.5 + r,
      )
    )
  }
  galleryHit(x:number,y:number,z:number,dx:number,dy:number,dz:number,margin=0,t=Infinity) {
    if (this.boxes === crossCover) {
      // Clip the ray to the inner wall, top and both inclined faces.
      let enter = 0, exit = t
      const clip = (distance: number, rate: number) => {
        if (rate < 0) enter = Math.max(enter, -distance/rate)
        else if (rate > 0) exit = Math.min(exit, -distance/rate)
        else if (distance > 0) exit = -1
      }
      clip(x-this.w-margin,dx)
      clip(gallery.edge-margin-x,-dx)
      clip(y-gallery.height,dy)
      clip(y+grade*(z-gallery.end),dy+grade*dz)
      clip(y-grade*(z+gallery.end),dy-grade*dz)
      if (enter <= exit) t = enter
    }
    return t
  }
  cover(x: number, y: number, z: number, dx: number, dy: number, dz: number, margin = 0) {
    let t = Math.min(
      dx ? (Math.sign(dx) * this.w - x) / dx : Infinity,
      dz ? (Math.sign(dz) * this.d - z) / dz : Infinity,
      this.terrain ? this.terrain.cover(x, y, z, dx, dy, dz, margin) : dy < 0 ? -y / dy : Infinity,
    )
    t = this.galleryHit(x,y,z,dx,dy,dz,margin,t)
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
    if (this.terrain) {
      const dx = b.x - a.x,
        dz = b.z - a.z
      const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / 0.175))
      let y = a.y ?? this.floor(a.x, a.z)
      const end = b.y ?? this.floor(b.x, b.z)
      if (Math.abs(y - end) > steps * this.stepHeight) return false
      for (let i = 1; i <= steps; i++) {
        const x = a.x + (dx * i) / steps,
          z = a.z + (dz * i) / steps
        const floor = this.terrain.floor(x, z, y + this.stepHeight, 0.33)
        if (!Number.isFinite(floor) || floor < y - this.stepHeight || !this.fits(x, z, floor)) return false
        y = floor
      }
      return Math.abs(y - end) < 0.01
    }
    return this.cover(a.x, this.gridStep < 1 ? 0.25 : 0.5, a.z, b.x - a.x, 0, b.z - a.z, 0.329) >= 1
  }
  private nearestNode(p: Point) {
    if (this.terrain && p.y !== undefined) {
      const y = this.floor(p.x, p.z, p.y + 0.001)
      if (Number.isFinite(y) && y !== p.y) p = { x: p.x, z: p.z, y }
    }
    let min = Infinity,
      best = -1
    for (let i = 0; i < this.nodes.length; i++) {
      const q = this.nodes[i],
        d = (q.x - p.x) ** 2 + (q.z - p.z) ** 2 + ((q.y ?? 0) - (p.y ?? 0)) ** 2
      if (d < min) {
        best = i
        min = d
      }
    }
    if (best >= 0 && this.clear(p, this.nodes[best])) return best
    // A jumping target or a player on a non-navigable prop can lack a direct
    // walking path. Search nearby alternatives only, never the entire arena.
    min = 3 ** 2
    best = -1
    for (let i = 0; i < this.nodes.length; i++) {
      const q = this.nodes[i],
        d = (q.x - p.x) ** 2 + (q.z - p.z) ** 2 + ((q.y ?? 0) - (p.y ?? 0)) ** 2
      if (d < min && this.clear(p, q)) {
        best = i
        min = d
      }
    }
    return best
  }
  // Searches are synchronous. Reuse per-field buffers across bot updates.
  private search?: { queue: Int32Array; prev: Int32Array }
  route(a: Point, b: Point) {
    if (this.clear(a, b)) return b
    const { nodes, edges } = this
    // On dense maps avoid casting thousands of rays per bot per search.
    // Find a nearby visible endpoint first, then smooth only the chosen route.
    if (this.gridStep < 1 || this.boxes === crossCover) {
      const first = this.nearestNode(a),
        last = this.nearestNode(b)
      if (first < 0 || last < 0) return b
      const {queue, prev} = this.search ??= {
        queue: new Int32Array(nodes.length), prev: new Int32Array(nodes.length),
      }
      prev.fill(-1)
      prev[first] = first
      queue[0] = first
      let count = 1
      for (let k = 0; k < count; k++) {
        const u = queue[k]
        if (u === last) break
        for (const v of edges[u])
          if (prev[v] === -1) {
            prev[v] = u
            queue[count++] = v
          }
      }
      let i = last
      if (prev[i] < 0) return b
      while (i !== first && !this.clear(a, nodes[i])) i = prev[i]
      return nodes[i]
    }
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
            [-0.32, 0, 0.32].every(
              (o) =>
                this.cover(a.x + o, 1.75, a.z, -a.x - b.x, 0, -a.z - b.z) < 1 &&
                (this.gridStep >= 1 || this.cover(b.x + o, 1.75, b.z, -b.x - a.x, 0, -b.z - a.z) < 1),
            ),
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
export const fields = [
  new Field(hall.w, hall.d, crossCover),
  new Field(yard.w, yard.d, obstacles),
  ...pvp.map(
    ({ w, d, boxes }, index) =>
      new Field(
        w,
        d,
        boxes.map(([x, z, w, d, h]) => ({ x, z, w, d, h })),
        index === 0 ? 0.55 : index === 4 ? catwalkGrid : 0.625,
        terrains[index],
      ),
  ),
  new Field(22,26,dustCover,0.75),
  new Field(14,20,street,0.75),
]
