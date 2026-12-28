// NOVA and ROGUE operators. The sculpt is generated once in millimeters and shared
// by all actors. Each rigid joint packs its parts into a single indexed mesh.
import {Gait} from './gait'
import {segment} from './segment'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

type Point = [number, number, number]
type Row = [number, number, number, number?, number?, number?]
const ink = 0x141820,
  rubber = 0x232630,
  cloth = 0x414957,
  nylon = 0x2a303e,
  trim = 0x586374,
  plate = 0x363d49,
  alloy = 0x717b85,
  copper = 0xbb421b,
  orange = 0xf4601c,
  gold = 0xffaa49,
  white = 0xdcd8bc
const vec = (p: Point) => new T.Vector3(...p)
// Procedural ballistic nylon weave and mottled urban camo. The texture is
// generated in linear space, with a neutral upper band for trim and plates.
function makeSurface() {
  const n = 512,
    data = new Uint8Array(n * n * 4)
  let seed = 7481
  const rand = () => ((seed = (Math.imul(1664525, seed) + 1013904223) | 0) >>> 0) / 4294967296
  const grid = Float32Array.from({ length: 32 * 32 }, rand)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = 4 * (y * n + x),
        u = (x >> 3) * 0.5,
        v = (y >> 3) * 0.5
      const noise =
        grid[Math.floor(u) + 32 * Math.floor(v)] * 0.4 +
        grid[Math.floor(u * 0.52) + 32 * Math.floor(v * 0.54)] * 0.6
      const weave = (x + y) % 4 === 0 ? -29 : 0
      // Reserve a narrow, neutral-border strip between the camouflage and
      // hard-surface UV islands for ROGUE’s alternating bias weave.
      const bias = x + (y % 12 < 6 ? y : 12 - (y % 12))
      const pattern =
        y < 250
          ? noise < 0.35
            ? -76
            : noise < 0.47
              ? -39
              : noise > 0.65
                ? 45
                : 2
          : y > 254 && y < 283
            ? (bias & 15) < 4
              ? -62
              : (bias & 7) < 2
                ? -30
                : 16
            : 14
      const value = Math.min(255, Math.max(30, 192 + pattern + weave + rand() * 58 - 34))
      data[i] = value
      data[i + 1] = value
      data[i + 2] = value
      data[i + 3] = 255
    }
  const tex = new T.DataTexture(data, n, n)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.generateMipmaps = true
  tex.magFilter = T.LinearFilter
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.needsUpdate = true
  return tex
}
const weave = makeSurface()
const matte = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.73, metalness: 0.09, map: weave })
const lens = new T.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.19,
  metalness: 0.36,
  emissive: 0x290600,
})
const steel = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.48, metalness: 0.49, map: weave })

class Batch {
  private readonly far: boolean
  constructor(far: boolean) {
    this.far = far
  }
  uv: number[] = []
  p: number[] = []
  n: number[] = []
  c: number[] = []
  i: number[] = []
  add(g: T.BufferGeometry, col: number, center: Point, rot: Point = [0, 0, 0]) {
    g.applyQuaternion(new T.Quaternion().setFromEuler(new T.Euler(...rot)))
    g.translate(...center)
    const v = g.getAttribute('position'),
      normal = g.getAttribute('normal'),
      base = this.p.length / 3
    const color = new T.Color(col)
    for (let j = 0; j < v.count; j++) {
      this.uv.push(
        (v.getX(j) + v.getZ(j) * 0.73) / 400,
        0.76 + (v.getY(j) - center[1] + (v.getZ(j) - center[2]) * 0.17) / 940,
      )
      this.p.push(v.getX(j), v.getY(j), v.getZ(j))
      this.n.push(normal.getX(j), normal.getY(j), normal.getZ(j))
      this.c.push(color.r, color.g, color.b)
    }
    for (let j = 0; j < (g.index?.count ?? v.count); j++) this.i.push(base + (g.index ? g.index.getX(j) : j))
    g.dispose()
  }
  box(col: number, center: Point, dims: Point, r = 0, rot?: Point) {
    if (this.far) {
      // Drop thin strap details and box bevels on distant actors.
      if (Math.min(...dims) < 13 && Math.max(...dims) < 90) return
      r = 0
    }
    this.add(r ? new RoundedBoxGeometry(...dims, 1, r) : new T.BoxGeometry(...dims), col, center, rot)
  }
  beam(col: number, a: Point, b: Point, r: number, end = r, k = 8) {
    if (this.far) {
      if (
        Math.max(r, end) < 10 ||
        (vec(b).distanceToSquared(vec(a)) < 121 && col !== 0x812a12 && col !== ink)
      )
        return
      k = Math.min(k, 7)
    }
    const d = vec(b).sub(vec(a))
    const g = new T.CylinderGeometry(end, r, d.length(), k)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()))
    this.add(g, col, vec(a).lerp(vec(b), 0.5).toArray())
  }
  // Curved wraparound ballistic shield with a faceted copper gradient.
  shield(side: number, rim = false) {
    const count = this.far ? 6 : 14,
      base = this.p.length / 3
    const bands = [0, 0.04, 0.12, 0.27, 0.43, 0.58, 0.79, 0.95, 1]
    const colors = [0x451015, 0x79211a, 0xa3280c, 0xcf390a, 0xff570c, 0xff8a16, 0xffc648, 0xff8722, 0x611309]
    for (let k = 0; k < bands.length; k++) {
      for (let j = 0; j <= count; j++) {
        const t = j / count,
          b = bands[k],
          a = t * 1.06
        const edge = Math.max(0, t - 0.72) * 58,
          bridge = Math.max(0, 0.32 - t) * 81
        const x = Math.sin(a) * (rim ? 132 : 123) + 1
        const y = (rim ? 1636 : 1645) + edge + bridge + b * ((rim ? 90 : 70) - edge * 1.35 - bridge) - t * 6
        const z = 139 + Math.cos(a) * (rim ? 124 : 133) + b * 6
        this.p.push(x * side, y, z)
        this.n.push(Math.sin(a) * side, -0.09, Math.cos(a))
        const c = new T.Color(rim ? ink : colors[k]).multiplyScalar(1.15 - t * 0.8)
        this.c.push(c.r, c.g, c.b)
        this.uv.push(0.34 + t * 0.33, 0.7 + b * 0.18)
        if (j && k) {
          const m = base + k * (count + 1) + j,
            n = m - count - 1
          if (side === 1) this.i.push(n - 1, n, m, m, m - 1, n - 1)
          else this.i.push(n - 1, m, n, m, n - 1, m - 1)
        }
      }
    }
  }
  // Ordered horizontal profiles with independent centers and optional slant.
  loft(col: number, rows: Row[], fold = 0, segments = 16, woven = false) {
    if (this.far) {
      segments = 10
      if (rows.length > 6) rows = rows.filter((_, i) => i === 0 || i === rows.length - 1 || i % 2 === 1)
    }
    const start = this.p.length / 3,
      c = new T.Color(col)
    const pos: number[] = [],
      idx: number[] = [],
      up = new T.Vector3(),
      along = new T.Vector3()
    rows.forEach(([y, w, d, x = 0, z = 0, slope = 0], r) => {
      for (let j = 0; j < segments; j++) {
        const a = (2 * Math.PI * j) / segments,
          u = Math.cos(a),
          v = Math.sin(a)
        const seam = Math.sin(3 * a + r * 1.64) + 0.45 * Math.cos(5 * a - r * 0.75)
        const f = 1 + fold * seam
        const isCamo = col === cloth || col === nylon
        this.uv.push(
          woven ? (j / segments + 0.25) % 1 : j / segments,
          woven
            ? (256 + (24 * r) / (rows.length - 1)) / 512
            : (isCamo ? 0.25 : 0.76) + (y - (rows[0][0] + rows[rows.length - 1][0]) / 2) / 1320,
        )
        pos.push(x + w * u * f, y + slope * v + fold * 100 * Math.sin(2 * a + r), z + d * v * f)
        const shade = (0.93 + 0.065 * Math.cos(3 * a + r) + 0.08 * seam) * (r === 0 ? 0.69 : 1)
        this.c.push(c.r * shade, c.g * shade, c.b * shade)
        if (r) {
          const m = (r - 1) * segments + j,
            n = (r - 1) * segments + ((j + 1) % segments)
          idx.push(m, m + segments, n, n, m + segments, n + segments)
        }
      }
    })
    for (let j = 1; j < segments - 1; j++) {
      const last = (rows.length - 1) * segments
      idx.push(0, j, j + 1, last, last + j + 1, last + j)
    }
    for (let j = 0; j < pos.length / 3; j++) {
      const k = j % segments,
        r = j - k
      up.fromArray(pos, 3 * Math.min(j + segments, j + (rows.length - 1) * segments - r))
      up.sub(new T.Vector3().fromArray(pos, 3 * Math.max(k, j - segments)))
      along
        .fromArray(pos, 3 * (r + ((k + 1) % segments)))
        .sub(new T.Vector3().fromArray(pos, 3 * (r + ((k + segments - 1) % segments))))
      this.n.push(...up.cross(along).normalize().toArray())
    }
    this.p.push(...pos)
    this.i.push(...idx.map((i) => i + start))
  }
  mesh(parent: T.Group, pivot: Point = [0, 0, 0], mat = matte) {
    const g = new T.BufferGeometry()
    for (const [name, data] of [
      ['position', this.p],
      ['color', this.c],
      ['normal', this.n],
    ] as const)
      g.setAttribute(name, new T.Float32BufferAttribute(data, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2))
    g.setIndex(this.i)
    g.translate(-pivot[0], -pivot[1], -pivot[2])
    const m = new T.Mesh(g, mat)
    m.castShadow = true
    m.receiveShadow = true
    m.position.set(...pivot)
    parent.add(m)
    return m
  }
}
function makeOperator(far: boolean) {
  const body = new T.Group()
  body.scale.setScalar(0.001)
  const jacket = new Batch(far)
  jacket.loft(
    cloth,
    [
      [875, 134, 101],
      [922, 165, 120],
      [969, 154, 112],
      [1000, 160, 111],
      [1040, 147, 105],
      [1070, 167, 118],
      [1093, 151, 113],
      [1140, 165, 109],
      [1260, 179, 125, 0, 14],
      [1360, 199, 124, 0, 28],
      [1428, 213, 103, 0, 44],
      [1471, 182, 82, 0, 49],
      [1495, 91, 75, 0, 51],
    ],
    0.05,
  )
  // Armor, weatherproof chest rig, compression straps and utility belt.
  jacket.loft(nylon, [
    [1095, 173, 120],
    [1110, 184, 134],
    [1310, 211, 152, 0, 31],
    [1413, 176, 133, 0, 44],
    [1466, 143, 97, 0, 47],
  ])
  jacket.box(rubber, [0, 1281, 151], [309, 306, 75], 25, [0.08, 0, 0])
  jacket.box(copper, [0, 1290, 174], [296, 287, 54], 24, [0.08, 0, 0])
  jacket.box(orange, [0, 1320, 187], [268, 194, 43], 13, [0.08, 0, 0])
  jacket.box(ink, [0, 1352, 213], [204, 64, 12], 4)
  jacket.box(trim, [0, 1353, 219], [191, 51, 5])
  jacket.box(nylon, [0, 1353, 222], [182, 45, 3])
  // Split-chevron badge.
  for (let s of [-1, 1]) {
    jacket.box(white, [s * 13, 1353, 225], [10, 31, 2], 0, [0, 0, -0.64 * s])
    jacket.box(orange, [s * 28, 1353, 225], [7, 31, 2], 0, [0, 0, -0.64 * s])
    jacket.box(rubber, [s * 131, 1398, 147], [59, 167, 58], 12, [-0.52, 0, s * 0.07])
    jacket.box(trim, [s * 129, 1416, 166], [45, 140, 34], 7, [-0.52, 0, s * 0.07])
    jacket.box(ink, [s * 131, 1382, 197], [62, 41, 26], 4, [-0.52, 0, 0])
    jacket.box(plate, [s * 131, 1382, 211], [43, 31, 12], 3, [-0.52, 0, 0])
    jacket.box(nylon, [s * 171, 1185, 46], [83, 151, 152], 14)
    for (let j = 0; j < 3; j++) jacket.box(trim, [s * 210, 1140 + j * 42, 49], [9, 23, 135], 2)
    jacket.box(nylon, [s * 170, 1022, 28], [91, 121, 128], 13)
    jacket.box(plate, [s * 178, 1050, 31], [91, 61, 132], 9)
    jacket.box(ink, [s * 219, 1034, 31], [15, 88, 30], 3)
  }
  for (let i = -1; i <= 1; i++) {
    const x = 99 * i
    jacket.box(ink, [x, 1206, 213], [78, 170, 46], 7)
    jacket.box(plate, [x, 1193, 228], [94, 142, 76], 10)
    jacket.box(nylon, [x, 1238, 244], [89, 70, 57], 6)
    jacket.box(rubber, [x, 1206, 275], [27, 94, 8], 2)
    jacket.box(trim, [x, 1192, 282], [34, 22, 6], 2)
    jacket.box(ink, [x, 1192, 285], [23, 12, 4])
    for (let j = 0; j < 2; j++) jacket.box(trim, [x, 1146 + j * 23, 267], [82, 13, 4])
  }
  jacket.loft(ink, [
    [989, 172, 131],
    [1054, 169, 129],
  ])
  jacket.box(trim, [0, 1020, 138], [95, 54, 16], 5)
  jacket.box(rubber, [0, 1020, 150], [75, 37, 10], 3)
  jacket.box(orange, [0, 1020, 156], [37, 7, 3])
  jacket.box(nylon, [0, 1291, -135], [290, 324, 142], 32)
  jacket.box(plate, [0, 1289, -193], [242, 269, 67], 16)
  jacket.box(orange, [0, 1376, -227], [203, 64, 8])
  for (let i = 0; i < 4; i++) jacket.box(rubber, [0, 1193 + i * 39, -230], [196, 21, 8])
  jacket.beam(ink, [-157, 1370, -104], [-195, 1646, -126], 6, 4)
  jacket.beam(rubber, [-157, 1370, -104], [-169, 1457, -111], 13, 10)
  jacket.loft(
    rubber,
    [
      [1430, 94, 91, 0, 68],
      [1520, 97, 90, 0, 63],
      [1594, 81, 72, 0, 82],
    ],
    0.03,
  )
  jacket.loft(
    copper,
    [
      [1432, 86, 90, 0, 60, -40],
      [1465, 136, 118, 0, 58, -28],
      [1488, 123, 100, 0, 53, -16],
      [1505, 131, 115, 0, 52, -8],
      [1523, 111, 97, 0, 62],
    ],
    0.055,
  )
  for (const s of [-1, 1]) {
    jacket.beam(ink, [s * 142, 1388, 198], [s * 145, 1411, 201], 6)
    jacket.beam(trim, [s * 142, 1388, 198], [s * 139, 1354, 212], 3)
    jacket.beam(orange, [s * 139, 1354, 212], [s * 139, 1345, 215], 6)
    packPocket(s)
  }
  function packPocket(side: number) {
    jacket.box(ink, [side * 144, 1253, -123], [35, 135, 116], 10)
    jacket.box(plate, [side * 161, 1253, -123], [14, 119, 110], 5)
    jacket.box(copper, [side * 170, 1279, -128], [7, 39, 74], 2)
    for (let i = -1; i <= 1; i++) jacket.box(rubber, [side * 170, 1227 + i * 15, -124], [6, 8, 79])
  }
  jacket.mesh(body).name = 'torso'
  // Helmet shell, balaclava, ballistic goggles and comms.
  const head = new Batch(far),
    visor = new Batch(far)
  head.loft(
    rubber,
    [
      [1517, 52, 62, 0, 110],
      [1542, 78, 89, 0, 111],
      [1580, 93, 110, 0, 111],
      [1617, 99, 122, 0, 106],
      [1664, 102, 117, 0, 97],
      [1715, 101, 111, 0, 90],
      [1752, 93, 113, 0, 92],
      [1792, 66, 67, 0, 91],
    ],
    0.015,
    22,
  )
  head.loft(
    plate,
    [
      [1528, 49, 51, 0, 153],
      [1557, 76, 73, 0, 151],
      [1607, 95, 95, 0, 149, -7],
      [1640, 82, 90, 0, 159, 18],
    ],
    0.02,
  )
  for (let j = 0; j < 4; j++)
    head.box(ink, [0, 1561 + 14 * j, 225 + 6 * j], [57 + 7 * j, 7, 8], 2, [0.41, 0, 0])
  head.loft(ink, [
    [1673, 109, 135, 0, 92, 39],
    [1700, 128, 153, 0, 96, 42],
    [1747, 124, 144, 0, 96, 20],
  ])
  head.loft(
    plate,
    [
      [1693, 127, 152, 0, 96, 44],
      [1722, 128, 153, 0, 96, 36],
      [1786, 114, 137, 0, 98, 10],
      [1828, 86, 103, 0, 95],
      [1847, 49, 65, 0, 95],
      [1852, 21, 35, 0, 95],
    ],
    0.008,
    24,
  )
  head.box(ink, [0, 1782, 234], [73, 78, 22], 6, [-0.42, 0, 0])
  head.box(trim, [0, 1780, 247], [58, 56, 22], 4, [-0.42, 0, 0])
  head.box(rubber, [0, 1780, 262], [41, 35, 21], 4, [-0.42, 0, 0])
  head.box(alloy, [0, 1780, 273], [20, 9, 5])
  for (const s of [-1, 1]) {
    head.box(ink, [s * 111, 1653, 77], [55, 131, 111], 21)
    head.box(trim, [s * 131, 1648, 80], [48, 112, 92], 18)
    head.box(rubber, [s * 148, 1648, 80], [23, 91, 76], 11)
    head.box(orange, [s * 161, 1651, 84], [5, 48, 60], 2)
    head.box(ink, [s * 164, 1651, 88], [4, 29, 31])
    head.box(ink, [s * 121, 1745, 90], [22, 45, 147], 6, [-0.22, 0, 0])
    for (let j = 0; j < 5; j++)
      head.box(trim, [s * 133, 1733 + j * 6, 35 + 27 * j], [5, 26, 13], 0, [-0.22, 0, 0])
    head.beam(orange, [s * 48, 1800, 213], [s * 47, 1833, 177], 9)
    head.beam(orange, [s * 47, 1833, 177], [s * 44, 1847, 108], 9)
    head.beam(orange, [s * 44, 1847, 108], [s * 41, 1836, 40], 9)
    head.box(ink, [s * 79, 1597, 202], [32, 48, 36], 7, [0, 0.66 * s, 0])
    head.box(trim, [s * 85, 1597, 211], [23, 33, 26], 5, [0, 0.66 * s, 0])
    head.box(orange, [s * 94, 1597, 222], [15, 21, 6], 2, [0, 0.66 * s, 0])
    head.box(ink, [s * 49, 1681, 218], [128, 76, 55], 20, [0, s * 0.36, 0])
    head.shield(s, true)
    visor.shield(s)

    head.beam(trim, [s * 30, 1639, 248], [s * 73, 1624, 213], 4)
    head.beam(rubber, [s * 27, 1635, 247], [s * 58, 1564, 216], 6)
    head.box(ink, [s * 45, 1800, 219], [16, 32, 24], 3, [-0.45, s * 0.25, 0])
    head.beam(alloy, [s * 45, 1799, 227], [s * 45, 1799, 234], 5)
    head.beam(ink, [s * 30, 1734, 248], [s * 82, 1725, 219], 8)
    head.beam(ink, [s * 82, 1725, 219], [s * 115, 1716, 160], 8)
    head.box(rubber, [s * 109, 1683, 168], [24, 59, 72], 8, [0, s * 0.19, 0])
  }
  head.box(ink, [0, 1651, 255], [33, 45, 23], 6, [0.36, 0, 0])
  head.box(trim, [0, 1654, 266], [17, 27, 9], 4, [0.36, 0, 0])
  head.beam(ink, [151, 1625, 112], [135, 1573, 220], 5)
  head.beam(ink, [135, 1573, 220], [77, 1567, 260], 5)
  head.box(ink, [63, 1567, 264], [49, 22, 21], 8)
  const neck: Point = [0, 1537, 87]
  head.mesh(body, neck).name = 'head'
  visor.mesh(body, neck, lens).name = 'visor'
  // Cross-body carry. Fingers wrap over the handguard and around the grip.
  const arms = new Batch(far),
    gun = new Batch(far)
  for (const s of [-1, 1]) {
    const fore = s === -1
    const ex = fore ? -262 : 343,
      ez = fore ? 267 : 60,
      ey = fore ? 1171 : 1145
    const hand: Point = fore ? [49, 1341, 557] : [121, 1306, 332]
    const wrist: Point = fore ? [-44, 1298, 508] : [200, 1267, 270]
    arms.loft(
      cloth,
      [
        [ey - 58, 58, 62, ex, ez],
        [ey - 18, 83, 83, ex, ez],
        [ey + 26, 88, 81, ex, ez - 5, 13],
        [ey + 55, 83, 87, ex * 0.95, ez * 0.85, 2],
        [ey + 79, 90, 90, ex * 0.92, ez * 0.75, -13],
        [ey + 109, 84, 82, ex * 0.88, ez * 0.66],
        [1363, 87, 96, s * 242, fore ? 129 : 52, -9],
        [1410, 97, 100, s * 220, fore ? 101 : 44],
        [1459, 81, 89, s * 213, fore ? 88 : 49],
        [1483, 54, 64, s * 208, fore ? 82 : 44],
        [1493, 24, 37, s * 203, 60],
      ],
      0.069,
    )
    const angle = fore ? -0.64 : -0.05
    arms.box(rubber, [s * 310, 1377, fore ? 112 : 43], [32, 128, 124], 13, [angle, 0, s * 0.27])
    arms.box(copper, [s * 327, 1380, fore ? 113 : 43], [9, 112, 109], 4, [angle, 0, s * 0.27])
    arms.box(orange, [s * 332, 1381, fore ? 113 : 43], [6, 98, 95], 2, [angle, 0, s * 0.27])
    for (let j = 0; j < 3; j++)
      arms.box(ink, [s * 337, 1384 + j * 2, (fore ? 113 : 43) - 27 + j * 26], [4, 58, 11], 1, [
        angle - 0.31,
        0,
        s * 0.27,
      ])
    arms.beam(nylon, [ex, ey, ez], wrist, 81, 55, 13)
    const point = (lerp: number): Point => vec([ex, ey, ez]).lerp(vec(wrist), lerp).toArray()
    arms.beam(plate, point(0.21), point(0.66), 83, 68, 12)
    arms.beam(cloth, point(0.34), point(0.52), 82, 74, 12)
    arms.beam(rubber, point(0.69), point(0.89), 68, 65, 12)
    arms.beam(trim, point(0.69), point(0.72), 69, 68, 12)
    arms.beam(ink, point(0.86), point(1.03), 63, 61, 12)
    arms.beam(rubber, wrist, hand, 55, 45, 12)
    if (fore) {
      arms.box(nylon, [33, 1345, 559], [122, 92, 115], 24, [0, -0.28, 0])
      arms.box(ink, [-10, 1369, 549], [61, 76, 103], 19, [0, -0.28, 0])
      arms.box(plate, [-39, 1372, 539], [18, 51, 85], 8, [0, -0.28, 0])
      arms.beam(ink, [-3, 1354, 516], [33, 1424, 522], 19, 17)
      for (let i = 0; i < 4; i++) {
        const z = 522 + i * 23,
          x = 108 - i * 6
        arms.box(ink, [x, 1351, z], [33, 76, 22], 9, [0, -0.28, 0.22])
        arms.box(trim, [x + 12, 1356, z], [11, 24, 17], 3, [0, -0.28, 0.22])
      }
    } else {
      arms.box(ink, [139, 1307, 324], [90, 108, 105], 19, [0, -0.28, 0])
      arms.box(plate, [181, 1314, 338], [23, 67, 71], 9, [0, -0.28, 0])
      for (let i = 0; i < 4; i++)
        arms.box(nylon, [123, 1270 + i * 23, 369 + i * 4], [81, 21, i === 3 ? 70 : 32], 8, [0, -0.28, 0])
      arms.beam(rubber, [156, 1328, 314], [92, 1333, 321], 20)
    }
  }
  const shoulder: Point = [177, 1424, 110]
  arms.mesh(body, shoulder).name = 'arms'
  // Weapon details in a local frame centered at the butt of the stock.
  gun.box(ink, [0, -20, 17], [62, 131, 38], 8)
  gun.box(nylon, [0, 2, 114], [59, 70, 186], 8)
  gun.box(plate, [0, -27, 91], [44, 54, 162], 6, [-0.26, 0, 0])
  gun.box(rubber, [0, -23, 299], [67, 96, 222], 7)
  gun.box(plate, [0, 18, 294], [78, 62, 238], 10)
  gun.box(ink, [0, -91, 226], [38, 126, 44], 5, [0.25, 0, 0])
  gun.box(ink, [0, -137, 350], [49, 176, 79], 7, [-0.18, 0, 0])
  gun.box(nylon, [0, -208, 364], [57, 22, 86], 4, [-0.18, 0, 0])
  gun.box(copper, [0, -177, 358], [51, 29, 83], 1, [-0.18, 0, 0])
  gun.box(ink, [0, 0, 493], [67, 88, 196], 8)
  gun.box(trim, [0, 7, 500], [69, 57, 180], 4)
  gun.box(ink, [0, 53, 380], [49, 16, 394])
  for (let j = 0; j < 24; j++) gun.box(plate, [0, 64, 193 + 16 * j], [52, 8, 8])
  gun.box(ink, [0, 96, 280], [59, 68, 85], 8)
  gun.beam(rubber, [0, 120, 218], [0, 120, 349], 44, 44, 16)
  for (let j = 0; j < 4; j++) {
    gun.beam(plate, [0, 120, 232 + j * 6], [0, 120, 235 + j * 6], 46, 46, 16)
    gun.beam(plate, [0, 120, 307 + j * 6], [0, 120, 310 + j * 6], 46, 46, 16)
  }
  gun.beam(trim, [0, 120, 278], [51, 120, 278], 17, 17, 12)
  gun.beam(ink, [48, 120, 278], [57, 120, 278], 13, 13, 12)
  gun.beam(alloy, [0, 120, 338], [0, 120, 351], 39, 40, 16)
  gun.beam(ink, [0, 120, 345], [0, 120, 354], 35, 36, 16)
  gun.beam(0x812a12, [0, 120, 350], [0, 120, 356], 28, 28, 16)
  gun.beam(rubber, [0, 120, 278], [0, 177, 278], 18)
  for (let s of [-1, 1]) {
    for (let j = 0; j < 9; j++) gun.box(trim, [s * 24, -10, 59 + j * 10], [12, 35, 5], 0, [-0.41, 0, 0])
    for (let j = 0; j < 3; j++) gun.box(orange, [s * 34, -27, 296 + j * 11], [3, 15, 6], 0, [-0.32, 0, 0])
    gun.box(ink, [s * 35, -23, 255], [6, 38, 44], 2)
    gun.beam(trim, [s * 34, -23, 255], [s * 41, -23, 255], 11)
    gun.beam(ink, [s * 39, -23, 255], [s * 43, -23, 255], 6)
    gun.box(ink, [s * 40, 19, 271], [8, 26, 96], 3)
    gun.box(alloy, [s * 45, 16, 265], [5, 11, 64])
    gun.box(copper, [s * 40, 19, 373], [6, 35, 49])
    gun.box(orange, [s * 44, 19, 360], [4, 35, 7])
    for (let j = 0; j < 6; j++) gun.box(ink, [s * 35, 10, 426 + j * 28], [4, 27, 17], 2, [0.2, 0, 0])
    for (let j = 0; j < 3; j++) gun.box(plate, [s * 25, -114, 330 + j * 22], [4, 81, 11], 1, [-0.18, 0, 0])
    gun.beam(trim, [s * 38, -30, 224], [s * 46, -30, 224], 9)
  }
  gun.beam(ink, [0, 0, 551], [0, 0, 817], 18, 18, 12)
  gun.beam(trim, [0, 0, 616], [0, 0, 687], 24, 24, 12)
  gun.beam(ink, [0, 0, 664], [0, 0, 829], 34, 34, 16)
  gun.beam(plate, [0, 0, 702], [0, 0, 811], 36, 36, 16)
  for (let j = 0; j < 7; j++) gun.beam(rubber, [0, 0, 704 + j * 10], [0, 0, 708 + j * 10], 38, 38, 16)
  gun.beam(copper, [0, 0, 789], [0, 0, 797], 37, 37, 16)
  gun.beam(alloy, [0, 0, 819], [0, 0, 831], 33, 33, 16)
  gun.beam(ink, [0, 0, 830], [0, 0, 834], 27, 27, 16)
  gun.beam(0x050608, [0, 0, 833], [0, 0, 835], 17, 17, 16)
  const rifle = gun.mesh(body, [0, 0, 0], steel)
  rifle.position.set(...shoulder)
  rifle.rotation.y = -0.277
  rifle.name = 'rifle'
  for (let s of [-1, 1]) {
    const thigh = new Batch(far),
      shin = new Batch(far),
      boot = new Batch(far)
    const x = s * 155,
      z = s === -1 ? 105 : -22
    thigh.loft(
      nylon,
      [
        [463, 71, 89, x, z],
        [495, 92, 100, x, z],
        [551, 95, 109, x, z * 0.9],
        [593, 91, 106, x, z * 0.75, 19],
        [629, 105, 127, x * 0.92, z * 0.58, -17],
        [725, 112, 131, x * 0.82, z * 0.46],
        [825, 115, 139, x * 0.72, z * 0.25],
        [896, 110, 121, x * 0.68, 0],
        [950, 97, 115, x * 0.62, 0],
      ],
      0.056,
    )
    thigh.loft(rubber, [
      [640, 112, 135, x * 0.92, z * 0.58],
      [686, 119, 139, x * 0.86, z * 0.53],
    ])
    thigh.box(plate, [s * 224, 742, z * 0.45], [73, 180, 151], 15, [0, 0, s * 0.16])
    thigh.box(rubber, [s * 247, 788, z * 0.45], [53, 68, 158], 9, [0, 0, s * 0.16])
    thigh.box(trim, [s * 279, 753, z * 0.45], [12, 47, 30], 3, [0, 0, s * 0.16])
    thigh.box(ink, [x, 513, z + 86], [148, 153, 92], 21)
    thigh.box(plate, [x, 520, z + 123], [128, 125, 48], 18)
    thigh.box(trim, [x, 521, z + 143], [96, 92, 22], 10)
    for (let j = -1; j <= 1; j++) thigh.box(rubber, [x, 512 + j * 22, z + 155], [62, 10, 4])
    const ankle = s * 191,
      back = z - 83
    shin.loft(
      cloth,
      [
        [162, 76, 79, ankle, back],
        [205, 88, 91, ankle, back],
        [229, 81, 90, ankle, back, -15],
        [263, 79, 89, ankle * 0.98, back, 9],
        [296, 94, 99, ankle * 0.96, back + 14],
        [398, 87, 99, x * 1.13, z - 43],
        [431, 85, 90, x * 1.055, z - 18],
        [495, 83, 91, x, z],
        [540, 68, 86, x, z],
      ],
      0.07,
    )
    shin.loft(rubber, [
      [399, 94, 112, x * 1.11, z - 43],
      [442, 92, 103, x * 1.04, z - 15],
    ])
    boot.box(ink, [ankle, 31, back + 51], [163, 58, 297], 16, [0, s * 0.12, 0])
    boot.box(rubber, [ankle, 83, back + 48], [157, 96, 288], 32, [0, s * 0.12, 0])
    boot.loft(rubber, [
      [82, 75, 90, ankle, back + 26],
      [127, 78, 94, ankle, back + 15],
      [201, 79, 88, ankle, back],
      [222, 88, 92, ankle, back],
    ])
    boot.box(plate, [ankle, 103, back + 131], [146, 58, 112], 17, [0.17, s * 0.12, 0])
    for (let j = 0; j < 4; j++)
      boot.box(trim, [ankle, 129 + j * 19, back + 108 - j * 7], [77, 7, 8], 0, [0, 0, 0.1 * (j % 2 ? 1 : -1)])
    boot.mesh(body, [ankle, 110, back]).name = 'boot' + s
    thigh.mesh(body, [s * 102, 913, 0]).name = 'thigh' + s
    shin.mesh(body, [x, 504, z]).name = 'shin' + s
  }
  return body
}

// ROGUE's rounded knit cap, smoked amber eyepieces and layered face wrap
// attach at the same neck pivot and keep the helmet's gameplay envelope.
function raiderHead(far: boolean) {
  const parent = new T.Group(),
    face = new Batch(far),
    eyes = new Batch(far)
  const wool = 0x442f2c,
    seam = 0x241d22,
    paprika = 0xad4025
  face.loft(
    seam,
    [
      [1504, 83, 80, 0, 84],
      [1568, 98, 113, 0, 105],
      [1632, 111, 126, 0, 107],
      [1708, 112, 128, 0, 99],
      [1770, 100, 108, 0, 96],
      [1800, 51, 62, 0, 96],
    ],
    0.02,
    24,
  )
  // Ribbed, slouched crown and turn-up with a bright woven hem.
  face.loft(
    wool,
    [
      [1675, 115, 128, 0, 96, 33],
      [1727, 125, 145, 0, 92, 18],
      [1769, 122, 141, -2, 89, 8],
      [1795, 116, 131, -6, 85],
      [1823, 95, 104, -13, 79],
      [1842, 65, 76, -22, 68],
      [1849, 30, 43, -28, 62],
      [1851, 6, 9, -31, 58],
    ],
    0.018,
    32,
  )
  face.loft(
    0x352428,
    [
      [1689, 120, 146, 0, 94, 44],
      [1700, 128, 151, 0, 92, 40],
      [1745, 131, 155, -2, 89, 27],
      [1752, 124, 149, -2, 85, 24],
    ],
    0.008,
    32,
  )
  face.loft(
    paprika,
    [
      [1700, 129, 153, 0, 92, 40],
      [1708, 130, 154, 0, 92, 37],
    ],
    0,
    32,
  )
  if (!far)
    for (let k = 0; k < 40; k++) {
      const a = (k * Math.PI) / 20,
        u = Math.cos(a),
        v = Math.sin(a)
      face.beam(
        0x473333,
        [u * 129, 1712 + v * 39, 92 + v * 152],
        [u * 131 - 2, 1743 + v * 27, 89 + v * 154],
        1.8,
        1.9,
        4,
      )
    }
  face.box(ink, [-35, 1751, 237], [61, 46, 12], 5, [0, -0.22, 0])
  for (let i = 0; i < 3; i++)
    face.box(i === 2 ? gold : orange, [-49 + i * 13, 1752, 242 + i * 3], [7, 25, 5], 1, [0, -0.22, -0.39])

  // Fabric wraps around the lower face, with alternating bias and rolled hems.
  face.loft(
    0x973619,
    [
      [1455, 104, 88, 0, 87, -18],
      [1492, 135, 122, 0, 92, -14],
      [1532, 115, 128, 0, 101, -18],
      [1577, 109, 126, 0, 111, 1],
      [1602, 107, 123, 0, 121, 9],
      [1626, 103, 111, 0, 117, 15],
    ],
    0.038,
    24,
  )
  for (let i = 0; i < 4; i++) {
    const y = 1493 + i * 39,
      w = 132 - i * 7,
      z = 92 + i * 10,
      drop = -43 + i * 18
    face.loft(
      [0x852b1d, 0xc5451f, 0x993723, 0xd65622][i],
      [
        [y - 27, w - 14, 112, 0, z, drop - 12],
        [y - 12, w + 3, 134, 0, z, drop - 5],
        [y + 2, w + 4, 136, 0, z, drop],
        [y + 18, w, 130, 0, z, drop + 3],
        [y + 34, w - 7, 123, 0, z, drop + 9],
      ],
      0.038,
      28,
      true,
    )
  }
  // A dark, close-fitting strap joins both wraparound eyepieces.
  face.loft(
    ink,
    [
      [1654, 117, 135, 0, 101],
      [1692, 119, 135, 0, 101],
    ],
    0,
    24,
  )
  for (const s of [-1, 1]) {
    face.box(rubber, [s * 111, 1676, 143], [19, 46, 66], 7, [0, 0.27 * s, 0])
    face.box(copper, [s * 120, 1676, 144], [6, 26, 38], 2, [0, 0.27 * s, 0])
    face.box(gold, [s * 123, 1676, 142], [5, 10, 21], 2, [0, 0.27 * s, 0])
    // Elliptical eyepieces inset in a wide graphite frame with brass rims.
    const count = far ? 12 : 22
    function lensPart(target: Batch, color: number, x: number, y: number, d: number, z: number) {
      const g = new T.SphereGeometry(1, count, far ? 5 : 8)
      g.scale(x, y * 0.88, d)
      target.add(g, color, [s * 55, 1678, z], [-0.12, s * 0.4, s * 0.14])
    }
    lensPart(face, ink, 66, 49, 29, 215)
    if (!far) lensPart(face, 0xbd6b2c, 61, 44, 18, 230)
    if (!far) lensPart(face, 0x1e1920, 59, 42, 18, 233)
    lensPart(eyes, 0x8e2f0c, 53, 36, 16, 239)
  }
  for (let i = 0; i < eyes.p.length; i += 3) {
    const t = T.MathUtils.clamp((eyes.p[i + 1] - 1646) / 68, 0, 1)
    const c = new T.Color(0x36131d)
      .lerp(new T.Color(0xf44a08), t * t)
      .lerp(new T.Color(0xffbf4a), Math.max(0, t - 0.61) * 2.5)
    c.toArray(eyes.c, i)
  }
  face.box(ink, [0, 1681, 250], [34, 17, 16], 5)
  face.box(0xb0743a, [0, 1684, 258], [24, 7, 6], 2)
  const pivot: Point = [0, 1537, 87]
  face.mesh(parent, pivot).name = 'head'
  eyes.mesh(parent, pivot, lens).name = 'visor'
  return parent
}

// Build at most two immutable detail sets. Both teams reuse the joint rig,
// boots and trouser meshes. Swaps exchange references, never GPU buffers.
const kits: T.Group[][] = []
function operator(side: number, far: boolean) {
  const index = Number(far)
  if (!kits[index]) {
    const rogue = makeOperator(far)
    const nova = rogue.clone()
    for (const obj of nova.children) {
      const part = obj as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
      if (/^(boot|thigh|shin)/.test(part.name)) continue
      const geo = (part.geometry = part.geometry.clone())
      const c = geo.attributes.color
      for (let i = 0; i < c.count; i++) {
        const red = c.getX(i)
        if (red > 0.12 && red > c.getZ(i) * 1.85) c.setXYZ(i, red * 0.04, red * 0.55, Math.min(1, red * 1.55))
      }
      if (part.name === 'visor') {
        part.material = part.material.clone()
        part.material.emissive.setHex(0x073262)
      }
    }
    const mask = raiderHead(far)
    const fabric = new T.Color(cloth)
    for (const obj of rogue.children) {
      const part = obj as T.Mesh
      if (part.name === 'head' || part.name === 'visor') {
        const src = mask.getObjectByName(part.name) as T.Mesh
        part.geometry = src.geometry
        part.material = src.material
      } else if (part.name === 'torso' || part.name === 'arms') {
        const c = part.geometry.attributes.color
        // Weathered warm canvas over black webbing, retaining bright team patches.
        for (let i = 0; i < c.count; i++) {
          const r = c.getX(i),
            g = c.getY(i),
            b = c.getZ(i)
          // Only dye the jacket canvas. Preserve trim, armor and webbing.
          const isJacket = part.name === 'arms' || part.geometry.attributes.position.getY(i) > 1060
          if (isJacket && b > 0 && Math.abs(r / b - fabric.r / fabric.b) < 0.001)
            c.setXYZ(i, r * 2.1, g * 0.97, b * 0.43)
        }
      }
    }
    kits[index] = [nova, rogue]
  }
  return kits[index][side]
}

export class Guard {
  root = new T.Group()
  hero = false
  private phase = 0
  infected = false
  private step = 0
  private gait=new Gait()
  private body: T.Group
  private joints: Record<string, T.Mesh> = {}
  private side = 1
  private far = false
  constructor() {
    // Build the shared LOD once before gameplay. Threshold crossings only change references.
    operator(this.side, true)
    this.body = operator(this.side, false).clone()
    this.root.add(this.body)
    for (const o of this.body.children) this.joints[o.name] = o as T.Mesh
  }
  private refreshKit() {
    for (const o of operator(this.side, this.far).children) {
      const part = this.joints[o.name]
      part.geometry = (o as T.Mesh).geometry
      part.material = (o as T.Mesh).material
    }
  }
  setSide(side: number) {
    side = side ? 1 : 0
    if (side === this.side) return
    this.side = side
    this.refreshKit()
  }
  setDistance(distance: number) {
    const next = this.far ? distance > 9 : distance > 11
    if (next === this.far) return
    this.far = next
    this.refreshKit()
  }
  update(dt: number, speed: number, fire: number, dead: number, actor?:{yaw:number,vx:number,vz:number}) {
    this.phase += dt * 2.8 * (1 - dead)
    speed *= 1 - dead
    if(actor){this.gait.update(dt,actor.yaw,actor.vx,actor.vz);this.step=this.gait.phase}else this.step += dt * (7 + speed * 5)
    const j = this.joints,
      hero = this.hero,
      breath = Math.sin(this.phase),
      swing = Math.sin(this.step) * speed
    j.rifle.visible = !this.infected
    j.visor.scale.setScalar(this.infected ? 1.08 : 1)
    const fall = dead * dead * (3 - 2 * dead)
    this.body.rotation.set(-fall * 1.48, hero ? -0.32 : 0, fall * 0.28)
    if (this.infected) this.body.rotation.z += 0.15 * Math.sin(this.step * 0.5)
    const bob = (36 + 41 * Math.abs(swing)) * speed
    this.body.position.y = fall * 0.13 - bob * 0.001
    j.torso.position.y = breath * 3
    for (const m of [j.head, j.visor]) {
      m.rotation.y = hero ? 0.5 + Math.sin(this.phase * 0.34) * 0.093 : 0.14
      m.rotation.x = 0.15 + breath * 0.018
      m.position.y = 1537 + breath * 4
    }
    for (const m of [j.rifle, j.arms]) {
      m.rotation.x = (hero ? 0.32 : -0.012) + fall * 0.57 + breath * 0.009 + 0.05 * speed - 0.083 * fire
      m.rotation.z = swing * 0.045
      m.rotation.y = (m === j.rifle ? -0.277 : 0) - fall * 0.46
      m.position.z = 110 + breath * 2 - fire * 38
      m.position.y = 1424 + breath * 4 - Math.abs(swing) * 22
    }
    if (this.infected) {
      j.arms.rotation.x = -0.46 + 0.16 * breath
      j.head.rotation.z = 0.36
    } else j.head.rotation.z = 0
    for (const side of [-1, 1]) {
      // Two-link leg solver keeps boots planted during the contact half-cycle.
      const thigh = j['thigh' + side],
        shin = j['shin' + side],
        boot = j['boot' + side]
      const z = side === -1 ? 105 : -22,
        stride = actor?side*Math.sin(this.step)*this.gait.z*248*(1-dead):side*swing*248
      const lift = 119 * speed * Math.max(0, side * Math.cos(this.step)) ** 2
      const dz = z - 83 + stride,
        dy = 803 - lift - bob
      const upper = Math.hypot(409, z),
        lower = Math.hypot(394, 83)
      const d = Math.min(Math.hypot(dy, dz), upper + lower),
        target = Math.atan2(dz, dy)
      const a = target + Math.acos(Math.min(1, (upper * upper + d * d - lower * lower) / (2 * upper * d)))
      const b = target - Math.acos(Math.min(1, (lower * lower + d * d - upper * upper) / (2 * lower * d)))
      if(actor){
        const lateral=side*Math.sin(this.step)*this.gait.x*115*(1-dead)
        const kx=side*155+lateral*.52,ky=913-upper*Math.cos(a),kz=upper*Math.sin(a)
        const ax=side*191+lateral,ay=110+bob+lift
        segment(thigh,side*102,913,0,kx-side*102,ky-913,kz,side,true)
        segment(shin,kx,ky,kz,ax-kx,ay-ky,dz-kz,side,false)
        boot.position.set(ax,ay,dz)
        boot.rotation.x=lift*.0024*side*Math.sin(this.step)
        boot.rotation.y=lift*.0016*this.gait.x
        continue
      }
      thigh.rotation.x = Math.atan2(z, 409) - a
      shin.rotation.x = Math.atan2(-83, 394) - b
      shin.position.set(side * 155, 913 - upper * Math.cos(a), upper * Math.sin(a))
      boot.position.set(side * 191, 110 + bob + lift, dz)
      boot.rotation.x = lift * 0.002
    }
  }
}
