import { surface, sky } from './finishes.ts'
import levels from '../assets/levels.json'
import * as T from 'three'
import type { Actor, Match } from './sim.ts'

export const locations = ['de_mirage'] as const
export const titles = ['Mirage']
type Info = { rows?: number; count?: number; sp: number[][][]; tp: number[][]; sites: number[][] }
const u = 0.0254
const coord = (v: number[]) => new T.Vector3(v[0] * u, v[2] * u, -v[1] * u)
const palette = [
  0x899498, 0xb28961, 0x72824e, 0x8bc4cf, 0xb57756, 0xd8bd92, 0xe2ad4d, 0x5b8eae, 0xa84635, 0xf0eee3,
  0x45434e, 0x678368,
]
type Face = { t: T.Triangle; n: T.Vector3; kind: number }
const cell = (x: number, z: number) => Math.floor(x / 3) * 4096 + Math.floor(z / 3)
export async function loadLevel(id: number) {
  const [info, encoded] = levels[locations[id]] as [Info, string]
  const bin = Uint8Array.from(atob(encoded), (ch) => ch.charCodeAt(0))
  const raw = await new Response(
    new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip')),
  ).arrayBuffer()
  const n = new Uint32Array(raw, 0, 1)[0],
    v = new Int32Array(raw, 4, n * 3),
    indices = new Uint16Array(raw, 4 + n * 12, info.count ? info.count * 5 : undefined)
  const coords = info.count ? new Uint16Array(raw, 4 + n * 12 + info.count * 10, info.count * 6) : null
  const lightUV: number[] = [],
    mix: number[] = []
  const points = Array.from({ length: n }, (_, i) =>
    coord([v[i * 3], v[i * 3 + 1], v[i * 3 + 2]]).multiplyScalar(1 / 16),
  )
  // The BSP's first visible tread at Ticket is 32 units above CT spawn.
  // Rebuild the missing three 8-unit steps along its diagonal edge. Feed
  // them to rendering, collision and hitscan together, using adjacent light.
  const patch: number[] = []
  const seam = points.length
  for (let step = 0; step <= 3; step++) {
    const shift = (step - 3) * 32
    const y = -256 + step * 8
    points.push(coord([-1374 + shift, -2214, y]), coord([-1452 + shift, -2448, y]))
    if (step === 3) break
    points.push(coord([-1374 + shift + 32, -2214, y]), coord([-1452 + shift + 32, -2448, y]))
    const a = seam + step * 4
    for (const j of [a, a + 2]) patch.push(j, j + 1, j + 2, 4, 135, j + 2, j + 1, j + 3, 4, 135)
  }
  const adjacent = indices.findIndex(
    (id, i) => i % 5 < 3 && id < seam && points[id].distanceToSquared(points[seam + 12]) < 0.0001,
  )
  const edges = new Map<number, number>()
  const grid = new Map<number, Face[]>(),
    big: Face[] = []
  const positions: number[] = [],
    colors: number[] = [],
    uv: number[] = []
  for (let offset = 0; offset < indices.length + patch.length; offset += 5) {
    const patched = offset >= indices.length
    const src = patched ? patch : indices
    const i = patched ? offset - indices.length : offset
    const t = new T.Triangle(points[src[i]], points[src[i + 1]], points[src[i + 2]])
    const normal = t.getNormal(new T.Vector3())
    if (!normal.lengthSq()) continue
    const kind = src[i + 3],
      f = { t, n: normal, kind },
      p = [t.a, t.b, t.c]
    const a = new T.Box3().setFromPoints(p).expandByScalar(0.42)
    if ((a.max.x - a.min.x) * (a.max.z - a.min.z) > 3400) big.push(f)
    else
      for (let x = Math.floor(a.min.x / 3); x <= Math.floor(a.max.x / 3); x++)
        for (let z = Math.floor(a.min.z / 3); z <= Math.floor(a.max.z / 3); z++) {
          const k = x * 4096 + z
          if (!grid.has(k)) grid.set(k, [])
          grid.get(k)!.push(f)
        }
    const flat = Math.abs(normal.y) > 0.65
    const style = kind === 0 ? 2 : kind === 1 ? 3 : kind === 4 || (flat && kind === 12) ? 1 : 0
    const tint =
      kind === 4 || kind === 12 || kind === 5
        ? flat
          ? 0xdfbe95
          : kind === 4
            ? 0xc49973
            : 0xe2b887
        : (palette[kind] ?? 0xdfb78e)
    const c = new T.Color(tint).multiplyScalar(coords ? 1 : 0.48 + src[i + 4] / 230)
    const scale = style === 1 ? 4 : style === 2 ? 2 : 3.3
    let j = (patched ? Math.max(0, Math.floor(adjacent / 5)) : i / 5) * 6
    if (coords && flat && Math.abs(normal.y) > 0.98) {
      for (let k = 0; k < 3; k++) {
        const v = src[i + k],
          w = src[i + ((k + 1) % 3)],
          key = Math.min(v, w) * 65536 + Math.max(v, w)
        edges.set(key, edges.has(key) ? -1 : positions.length / 3 + k)
      }
    }
    for (const q of p) {
      positions.push(q.x, q.y, q.z)
      colors.push(c.r, c.g, c.b)
      for (let k = 0; k < 4; k++) mix.push(+(style === k))
      if (coords) lightUV.push((coords[j++] / 16 + 0.5) / 2048, (coords[j++] / 16 + 0.5) / info.rows!)
      uv.push((Math.abs(normal.x) > 0.65 ? q.z : q.x) / scale, (flat ? q.z : q.y) / scale)
    }
  }
  // Add short render-only lips below exposed floors where Source used trim props.
  for (const start of edges.values()) {
    if (start < 0) continue
    const end = start % 3 === 2 ? start - 2 : start + 1
    const dx = positions[end * 3] - positions[start * 3],
      dz = positions[end * 3 + 2] - positions[start * 3 + 2]
    if (dx * dx + dz * dz < 0.16) continue
    for (const [idx, height] of [
      [start, 0],
      [end, 0],
      [end, 0.48],
      [start, 0],
      [end, 0.48],
      [start, 0.48],
    ]) {
      positions.push(positions[idx * 3], positions[idx * 3 + 1] - height, positions[idx * 3 + 2])
      for (let c = 0; c < 3; c++) colors.push(colors[idx * 3 + c] * 0.63)
      mix.push(1, 0, 0, 0)
      uv.push(uv[idx * 2], uv[idx * 2 + 1] - height * 0.33)
      lightUV.push(lightUV[idx * 2], lightUV[idx * 2 + 1])
    }
  }
  const geometry = new T.BufferGeometry()
  for (const [key, data, size] of [
    ['position', positions, 3],
    ['color', colors, 3],
    ['uv', uv, 2],
  ] as const)
    geometry.setAttribute(key, new T.Float32BufferAttribute(data, size))
  geometry.setAttribute('finish', new T.Float32BufferAttribute(mix, 4))
  let baked: T.DataTexture | undefined
  if (coords) {
    geometry.setAttribute('uv1', new T.Float32BufferAttribute(lightUV, 2))
    baked = new T.DataTexture(
      new Uint8Array(raw, coords.byteOffset + coords.byteLength),
      2048,
      info.rows!,
      T.RedFormat,
    )
    baked.channel = 1
    baked.magFilter = baked.minFilter = T.LinearFilter
    baked.needsUpdate = true
  }
  geometry.computeVertexNormals()
  return new Expedition(id, info, grid, big, geometry, baked)
}
export class Expedition {
  scene?: T.Scene
  start: number[] = []
  checkpoint: number[] = []
  cursor = 0
  falls = 0
  constructor(
    public id: number,
    public info: Info,
    public grid: Map<number, Face[]>,
    public big: Face[],
    public geometry: T.BufferGeometry,
    public baked?: T.DataTexture,
  ) {}
  build() {
    const s = new T.Scene()
    s.background = new T.Color(0x91c7f3)
    s.fog = new T.FogExp2(0xc6d9e5, 0.008)
    const sun = new T.DirectionalLight(0xffebce, 1.85)
    sun.position.set(6, 12, 4)
    const mat = surface(this.baked)
    s.add(sky(), new T.HemisphereLight(0xfffaff, 0xffddbc, 1.68), sun, new T.Mesh(this.geometry, mat))
    this.scene = s
    return s
  }
  dispose() {
    this.geometry.dispose()
    this.scene?.children.forEach((x) => {
      if (x instanceof T.Mesh) {
        x.geometry.dispose()
        x.material.aoMap?.dispose()
        x.material.dispose()
      }
    })
  }
  local(x: number, z: number) {
    return this.grid.get(cell(x, z)) ?? []
  }
  floor(x: number, y: number, z: number) {
    let best = -Infinity
    for (const list of [this.local(x, z), this.big])
      for (const { t, n } of list) {
        if (Math.abs(n.y) < 0.65) continue
        const h = t.a.y - ((x - t.a.x) * n.x + (z - t.a.z) * n.z) / n.y
        if (h <= y + 0.0001 && h > best && t.containsPoint(tmp.set(x, h, z))) best = h
      }
    return best
  }
  wall(x: number, y: number, z: number, height: number, grounded = true) {
    for (const list of [this.local(x, z), this.big])
      for (const { t, n } of list) {
        if (Math.abs(n.y) >= 0.65) continue
        const d = (x - t.a.x) * n.x + (z - t.a.z) * n.z + (y + 0.8 - t.a.y) * n.y
        if (Math.abs(d) > 0.34 + Math.abs(n.y)) continue
        // Leave a full step below the capsule, including its radius. A lower
        // sample collides with 8-unit vertical risers before the foot reaches them.
        for (const offset of [grounded ? 0.455 + 0.29 : 0.48, 0.91, height]) {
          tmp.set(x, y + offset, z)
          if (t.closestPointToPoint(tmp, near).distanceToSquared(tmp) < 0.29 * 0.29) return true
        }
      }
    return false
  }
  place(a: Actor, q: number[]) {
    const p = coord(q),
      floor = this.floor(p.x, p.y + 0.32, p.z)
    if (!Number.isFinite(floor) || floor < p.y - 4 || this.wall(p.x, floor, p.z, 1.42)) return false
    a.spawn(p)
    a.y = a.lastY = floor
    a.yaw = ((q[3] - 90) * Math.PI) / 180
    this.checkpoint = q
    return true
  }
  reset(a: Actor, side: number) {
    const sp = this.info.sp[side].length ? this.info.sp[side] : this.info.sp[1 - side]
    for (let i = 0; i < sp.length; i++) {
      const q = sp[this.cursor++ % sp.length].slice()
      // Aim the first CT spawn at the stairs instead of the post beside them.
      if (side === 0 && q[0] === -1776 && q[1] === -1976) q[3] = 324
      if (this.place(a, q)) {
        this.start = q
        return true
      }
    }
    return false
  }
  move(a: Actor, dt: number, m: Match) {
    a.lastX = a.x
    a.lastY = a.y
    a.lastZ = a.z
    const h = a.eye - 0.11
    const test = (x: number, z: number) => !this.wall(x, a.y, z, h, a.ground)
    if (test(a.x + a.vx * dt, a.z)) a.x += a.vx * dt
    else a.vx = 0
    if (test(a.x, a.z + a.vz * dt)) a.z += a.vz * dt
    else a.vz = 0
    const top = a.y + (a.ground ? 0.455 : 0.015)
    let floor = this.floor(a.x, top, a.z)
    if (floor < a.y - 0.1)
      for (const [x, z] of [
        [0.24, 0],
        [-0.24, 0],
        [0, 0.24],
        [0, -0.24],
      ])
        floor = Math.max(floor, this.floor(a.x + x, top, a.z + z))
    a.vy -= 19 * dt
    a.y += a.vy * dt
    const land = a.y <= floor || (a.ground && floor >= a.y - 0.455)
    m.stairOffset *= Math.exp(-22 * dt)
    if (land) {
      if (a.ground) m.stairOffset += a.lastY - floor
      if (a.vy < -3) {
        m.land = 1
        m.emit('land', a)
      }
      a.y = floor
      a.vy = 0
      a.walk += a.speed * dt
      if (a.walk > 2) {
        a.walk = 0
        m.emit('step', a)
      }
    }
    a.ground = land
    if (a.vy > 0) {
      const roof = this.floor(a.x, a.y + a.eye + 0.15, a.z)
      if (roof > a.y + 0.46) {
        a.vy = 0
        a.y = a.lastY
      }
    }
    if (a.vy < -32) {
      this.falls++
      this.place(a, this.checkpoint)
    }
  }
  bind(m: Match) {
    m.actors.splice(1)
    if (!this.reset(m.player, m.side)) throw Error('No clear start in this conversion')
    m.move = (a, t) => this.move(a, t, m)
    Object.defineProperty(m, 'sceneId', { value: 3 })
    const normal = new T.Vector3(),
      contact = new T.Vector3()
    let impactKind = -1
    function material(kind: number) {
      return kind === 0 ? 'metal' : kind === 1 ? 'wood' : 'concrete'
    }
    const surface = (x: number, y: number, z: number) => {
      tmp.set(x, y, z)
      if (impactKind >= 0 && contact.distanceToSquared(tmp) < 0.001) return material(impactKind)
      for (const list of [this.local(x, z), this.big])
        for (const { t, kind } of list) {
          if (t.closestPointToPoint(tmp, near).distanceToSquared(tmp) < 0.0009) return material(kind)
        }
      return 'concrete'
    }
    Object.defineProperty(m, 'field', {
      value: {
        w: 500,
        d: 500,
        boxes: [],
        surface,
        impactNormal: normal,
        cover: (x: number, y: number, z: number, dx: number, dy: number, dz: number) => {
          ray.set(tmp.set(x, y, z), near.set(dx, dy, dz).normalize())
          let best = Infinity
          impactKind = -1
          for (let i = 0; i < 75 && i < best; i += 1.5)
            for (const list of [this.local(x + i * dx, z + i * dz), this.big])
              for (const { t, n, kind } of list) {
                if (!ray.intersectTriangle(t.a, t.b, t.c, false, hit)) continue
                const dist = hit.distanceTo(ray.origin)
                if (dist >= best) continue
                best = dist
                contact.copy(hit)
                impactKind = kind
                normal.copy(n)
                if (normal.dot(ray.direction) > 0) normal.negate()
              }
          return best
        },
      },
    })
  }
}
const tmp = new T.Vector3(),
  near = new T.Vector3(),
  ray = new T.Ray(),
  hit = new T.Vector3()
