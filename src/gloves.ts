// Elf hand and forearm surfaces follow digit paths in millimetres in weapon space.
import * as T from 'three'
import { PaintCache, grade } from './coating'
import { elfArm } from './elf'
import elf from '../assets/elf.json'
import { sportTextile } from './sportTextile'
type Pt = [number, number, number]
type Row = [number, number, number, number, number?]
type Style = 'palm' | 'digit' | 'cuff'
type Shape = 'free' | 'blade' | 'trigger' | 'fore' | 'pistol' | 'mag'
const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const lerp = T.MathUtils.lerp
const textiles = new PaintCache(3),
  gloveViewer = new PaintCache(2)
// One procedurally drawn textile atlas per colorway. The three columns
// correspond to the back of hand, finger padding and wrist closure.
function textile(id: number, wear = 0, seed = 0, preview = false) {
  return (preview ? gloveViewer : textiles).get([id, grade(wear), seed | 0].join('/'), () =>
    sportTextile(id, grade(wear), seed | 0),
  )
}
class Sew {
  points: number[] = []
  uv: number[] = []
  color: number[] = []
  idx: number[] = []
  tube(kind: Style, axis: Pt, rows: Row[], steps: number, n: number, reinforced = false) {
    const start = this.points.length / 3
    const curve = new T.CatmullRomCurve3(rows.map(([x, y, z]) => v(x, y, z)))
    const roll = v(...axis),
      width = v(),
      height = v(),
      p = v(),
      d = v()
    const exponent = kind === 'palm' ? 0.7 : kind === 'digit' ? 0.87 : 0.94
    const pow = (x: number) => Math.sign(x) * Math.pow(Math.abs(x), exponent)
    const col = { palm: 0, digit: reinforced ? 1 : 1.5, cuff: 2 }[kind]
    const thickness = kind === 'digit' ? 0.5 : 1
    const length = kind === 'cuff' ? 0.755 : 0.994
    for (let j = 0; j <= steps; j++) {
      const t = j / steps,
        u = t * (rows.length - 1),
        k = Math.min(Math.floor(u), rows.length - 2),
        s = u - k
      const r0 = rows[k],
        r1 = rows[k + 1]
      const at = curve.getPoint(t),
        dir = curve.getTangent(t, d)
      width.copy(roll).addScaledVector(dir, -roll.dot(dir)).normalize()
      height.crossVectors(dir, width)
      const w = lerp(r0[3], r1[3], s),
        h = lerp(r0[4] ?? r0[3], r1[4] ?? r1[3], s)
      const joint = kind === 'digit' ? Math.pow(Math.max(0, Math.cos(6.8 * Math.PI * (t - 0.365))), 12) : 0
      const seam = kind === 'cuff' ? Math.pow(Math.sin(t * Math.PI * 3), 12) * 0.019 : joint * 0.075
      for (let i = 0; i <= n; i++) {
        const f = i / n,
          a = (f * 2 - 0.5) * Math.PI
        const ridge = kind === 'palm' ? 1 + 0.032 * Math.cos(13 * pow(Math.cos(a))) * t * t : 1
        p.copy(at)
          .addScaledVector(width, w * pow(Math.cos(a)) * (1 - seam))
          .addScaledVector(height, h * pow(Math.sin(a)) * (1 - seam) * ridge)
        this.points.push(p.x * 0.001, p.y * 0.001, p.z * 0.001)
        // Preserve color on the sidewalls when the palm widens across the knuckles.
        const u = kind === 'palm' ? f - 0.036 * Math.sin(f * 2 * Math.PI) : f
        this.uv.push((col + 0.002 + (thickness - 0.004) * u) / 3, 0.003 + t * length)
        const lit =
          (kind === 'digit' ? 0.84 + 0.16 * Math.sin(a) : 1) *
          (1 - joint * 0.16) *
          (1 - 0.05 * Math.cos(f * 21 + t * 7) ** 12)
        this.color.push(lit, lit, lit)
        if (j && i) {
          const q = start + j * (n + 1) + i
          this.idx.push(q - n - 2, q - n - 1, q, q - n - 2, q, q - 1)
        }
      }
    }
  }
  geo() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.points, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('color', new T.Float32BufferAttribute(this.color, 3))
    g.setIndex(this.idx)
    g.computeVertexNormals()
    return g
  }
}
// Measure both elf hands once in their local digit coordinates. The thumb
// is digit zero in elf.json and the last path in each of the weapon poses.
const rings = 16
function contours(vertices: number[][]) {
  const profiles = Array.from({ length: 5 }, () => new Float32Array(rings + 1))
  for (const [digit, a, b, c] of vertices) {
    if (digit < 0) continue
    const profile = profiles[digit === 0 ? 4 : digit - 1]
    const t = T.MathUtils.clamp(digit === 0 ? (a - 0.24) / 0.93 : a, 0, 1)
    const j = Math.round(t * rings)
    profile[j] = Math.max(profile[j], Math.hypot(c * 1.12, b * 1.09))
  }
  return profiles
}
const left = contours(elf.LHand[0] as number[][]),
  right = contours(elf.RHand[0] as number[][])
function skin(shape: Shape, relax: boolean) {
  const textile = new Sew()
  const profile = shape === 'trigger' || shape === 'blade' ? right : left
  const palm = (axis: Pt, rows: Row[]) => textile.tube('palm', axis, rows, 16, 24)
  let index = 0
  function digit(axis: Pt, points: Pt[], radius: number) {
    const curve = new T.CatmullRomCurve3(points.map((p) => v(...p)))
    const rows: Row[] = []
    // Ease between the sampled sections with a minimum clearance for
    // padding. Keep identical ring topology in every GPU morph.
    const padding = (j: number) => {
      const r = radius * (1 - (0.21 * j) / rings)
      return T.MathUtils.clamp(profile[index][j] + 0.9, r, 1.15 * r)
    }
    for (let j = 0; j <= rings; j++) {
      // Reserve a final close-spaced ring for rounded fingertip caps.
      const pt = curve.getPointAt(j === rings - 1 ? 0.96 : j / rings)
      const r = (padding(Math.max(j - 1, 0)) + 2 * padding(j) + padding(Math.min(j + 1, rings))) * 0.25
      const cap = j === rings ? 0.015 : j === rings - 1 ? 0.86 : 1
      rows.push([pt.x, pt.y, pt.z, r * cap, r * cap * 1.04])
    }
    textile.tube('digit', axis, rows, rings, 14, index === 1 || index === 2)
    index++
  }
  let wrist: Pt
  const width: Pt = [1, 0, 0],
    up: Pt = [0, 1, 0]
  switch (shape) {
    case 'free': {
      wrist = [0, 0, 0]
      palm(
        [-1, 0, 0],
        [
          [0, 0, 8, 31, 20],
          [0, 0, -8, 37, 23],
          [0, 0, -31, 42, 23],
          [0, 1, -61, 47, 19],
          [1, 1, -84, 46, 15],
          [2, 0, -92, 39, 6],
          [2, 0, -96, 0.5],
        ],
      )
      for (let i = 0; i < 4; i++) {
        const x = 33 - i * 22,
          spread = (1.5 - i) * (relax ? 12 : 5),
          end = [157, 168, 159, 141][i],
          fold = relax ? 2 : 14
        digit(
          [-1, 0, 0],
          [
            [x, 0, -75],
            [x, 2, -91],
            [x + spread * 0.45, 8, -115],
            [x + spread * 0.85, 6 - fold * 0.4, -(end - 14)],
            [x + spread, 3 - fold, -end],
          ],
          11.5 - i * 0.55,
        )
      }
      digit(
        [0, 0, -1],
        [
          [18, -7, -18],
          [34, -14, -28],
          [53, -20, -49],
          [66, -20, -68],
          [69, -21, -85],
        ],
        14,
      )
      break
    }
    case 'blade': {
      wrist = [106, -68, 34]
      palm(
        [-1, 0, 0],
        [
          [108, -77, 36, 31, 21],
          [106, -63, 34, 36, 24],
          [96, -41, 34, 41, 22],
          [82, -18, 39, 46, 18],
          [79, 4, 37, 49, 17],
          [77, 15, 33, 47, 14],
          [77, 22, 31, 40, 7],
          [77, 24, 31, 0.4],
        ],
      )
      for (let i = 0; i < 4; i++) {
        const x = 42 + i * 23,
          y = i === 3 ? -3 : 0
        // Open on the outside of the pivoting rail. The lower handle stays
        // captured between the heel of the palm and the opposing thumb.
        digit(
          [-1, 0, 0],
          relax
            ? [
                [x, 7, 35],
                [x, 23 + y, 33],
                [x, 36 + y, 32],
                [x, 52 + y, 34],
                [x, 63 + y, 36],
                [x, 73 + y, 34],
                [x, 82 - i * 4 + y, 31],
              ]
            : [
                [x, 7, 35],
                [x, 24 + y, 30],
                [x, 34 + y, 14],
                [x, 34 + y, -10],
                [x, 29 + y, -24],
                [x, 11 + y, -32],
                [x, -4 + i * 3 + y, -32],
              ],
          12 - i * 0.56,
        )
      }
      digit(
        [-1, 0, 0],
        [
          [74, -26, 33],
          [54, -31, 24],
          [41, -36, 7],
          [33, -34, -11],
          [35, -28, -27],
          [47, -16, -37],
        ],
        14,
      )
      break
    }
    case 'trigger': {
      wrist = [105, -76, -36]
      palm(up, [
        [116, -79, -36, 31, 21],
        [103, -75, -35, 37, 24],
        [82, -63, -31, 41, 22],
        [54, -54, -36, 46, 17],
        [30, -54, -35, 46, 16],
        [15, -52, -34, 42, 14],
        [9, -51, -34, 35, 6],
        [6, -50, -34, 0.5],
      ])
      digit(
        up,
        [
          [32, -23, -35],
          [9, -17, -36],
          [-11, -15, -31],
          [-22, -17, -17],
          [relax ? -15 : -19, -17, -3],
        ],
        10,
      )
      for (let i = 0; i < 3; i++) {
        const x = i * 4,
          y = -47 - i * 21
        digit(
          up,
          [
            [31 + x, y, -33],
            [10 + x, y, -32],
            [-2 + x, y, -23],
            [-9 + x, y, -8],
            [-8 + x, y, 13],
            [1 + x, y, 27],
            [14 + x, y, 30],
          ],
          11.5 - i * 0.55,
        )
      }
      digit(
        [0, -1, 0],
        [
          [92, -62, -29],
          [83, -48, -6],
          [72, -34, 14],
          [55, -25, 30],
          [35, -22, 34],
          [17, -18, 33],
        ],
        16,
      )
      break
    }
    case 'fore': {
      wrist = [-213, -62, 58]
      palm(
        [-1, 0, 0],
        [
          [-208, -76, 64, 29, 20],
          [-216, -57, 56, 38, 21],
          [-230, -38, 42, 43, 22],
          [-244, -24, 23, 46, 19],
          [-251, -19, -7, 49, 17],
          [-251, -16, -23, 46, 15],
          [-251, -14, -32, 35, 7],
          [-251, -13, -33, 0.5],
        ],
      )
      for (let i = 0; i < 4; i++) {
        const x = -286 + i * 23,
          l = relax ? 34 : 0
        digit(
          width,
          [
            [x, -19, -9],
            [x, -16, -29],
            [x, -6, -40],
            [x, 8, -44 - l * 0.45],
            [x, 26 - i * 2, -40 - l],
            [x, 38 - i * 4, -33 - l * 1.4],
          ],
          11.7 - i * 0.55,
        )
      }
      digit(
        [0, -1, 0],
        [
          [-217, -40, 51],
          [-227, -21, 57],
          [-244, 5, 54],
          [-267, 22, 48],
          [-284, 29, 45],
          [-295, 30, 42],
        ],
        16,
      )
      break
    }
    case 'pistol': {
      wrist = [27, -131, 72]
      palm(
        [-0.8, -1, 0],
        [
          [28, -143, 73, 32, 19],
          [26, -123, 70, 35, 21],
          [18, -101, 64, 39, 20],
          [3, -82, 53, 41, 18],
          [-12, -74, 47, 45, 15],
          [-23, -75, 41, 38, 13],
          [-27, -76, 36, 31, 6],
          [-29, -75, 34, 0.5],
        ],
      )
      for (let i = 0; i < 4; i++) {
        const x = i * 4,
          y = -46 - i * 21,
          l = relax ? 21 : 0
        digit(
          [0, -1, 0],
          [
            [-6 + x, y, 46],
            [-24 + x, y, 35],
            [-32 + x, y, 17],
            [-33 + x - l * 0.36, y, -3],
            [-30 + x - l, y, -21],
            [-22 + x - l * 2, y, -36],
            [-13 + x - l * 2, y, -44],
          ],
          11.6 - i * 0.54,
        )
      }
      digit(
        [0, -1, 0],
        [
          [16, -79, 55],
          [5, -50, 58],
          [-7, -26, 51],
          [-30, -11, 37],
          [-52, -2, 30],
        ],
        13,
      )
      break
    }
    case 'mag': {
      wrist = [-39, -164, 48]
      palm(
        [0, -1, 0],
        [
          [-30, -169, 48, 28, 22],
          [-43, -159, 46, 32, 22],
          [-62, -142, 42, 40, 18],
          [-91, -129, 40, 46, 16],
          [-122, -124, 40, 46, 16],
          [-132, -124, 40, 39, 13],
          [-137, -124, 39, 36, 6],
          [-138, -124, 38, 0.5],
        ],
      )
      for (let i = 0; i < 4; i++) {
        const x = -108 - i * 13,
          y = -88 - i * 20,
          l = relax ? 27 : 0
        digit(
          [0, -1, 0],
          [
            [x + 25, y, 39],
            [x, y, 34],
            [x - 18, y, 22],
            [x - 21 - l * 0.32, y, 6],
            [x - 21 - l, y, -12],
            [x - 14 - l * 1.55, y, -29],
          ],
          11 - i * 0.46,
        )
      }
      digit(
        up,
        [
          [-51, -133, 41],
          [-46, -112, 43],
          [-46, -95, 39],
          [-39, -76, 28],
          [-32, -72, 8],
        ],
        13,
      )
      break
    }
  }
  return { geo: textile.geo(), wrist: v(...wrist).multiplyScalar(0.001) }
}

export class Glove extends T.Group {
  private skin: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
  readonly wrist: T.Vector3
  private home: T.Vector3
  private away: T.Vector3
  constructor(shape: Shape, material = textile(0)) {
    super()
    const base = skin(shape, false),
      off = skin(shape, true)
    const next = shape === 'fore' ? skin('mag', false) : undefined
    this.wrist = base.wrist.clone()
    this.home = base.wrist
    this.away = next?.wrist ?? this.home
    const geo = base.geo
    for (const key of ['position', 'normal'] as const) {
      geo.morphAttributes[key] = [off.geo.getAttribute(key)]
      if (next) geo.morphAttributes[key]!.push(next.geo.getAttribute(key))
    }
    this.skin = new T.Mesh(geo, material)
    this.skin.frustumCulled = false
    this.add(this.skin)
  }
  design(id: number, wear = 0, seed = 0) {
    this.skin.material = textile(id, wear, seed)
  }
  pose(relax: number, grab = 0) {
    const m = this.skin.morphTargetInfluences!
    m[0] = relax * (1 - grab)
    if (m.length > 1) m[1] = grab
    this.wrist.lerpVectors(this.home, this.away, grab)
  }
}

function cuff(material = textile(0)) {
  const s = new Sew()
  s.tube(
    'cuff',
    [1, 0, 0],
    [
      [0, -40, 0, 23],
      [0, -39, 0, 35],
      [0, -38, 0, 36],
      [0, -34, 0, 35],
      [0, -20, 0, 34],
      [0, -6, 0, 33],
      [0, 0, 0, 34],
      [0, 3, 0, 33],
      [0, 6, 0, 0.4],
    ],
    32,
    32,
  )
  return new T.Mesh(s.geo(), material)
}
// A single woven ID band on the dominant ROGUE forearm. The recessed
// end rings turn in under the skin to avoid gaps during a wrist roll.
function idBand() {
  const s = new Sew()
  s.tube(
    'cuff',
    [1, 0, 0],
    [
      [-3, -23, 0, 32, 29],
      [-3, -23, 0, 50, 46],
      [-3, -20, 0, 51, 47],
      [-3, -18, 0, 50, 46],
      [-3, 14, 0, 48, 44],
      [-3, 18, 0, 49, 45],
      [-3, 20, 0, 48, 44],
      [-3, 20, 0, 31, 28],
    ],
    28,
    40,
  )
  const geo = s.geo()
  const uv = geo.getAttribute('uv')
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 3 * uv.getX(i) - 2, uv.getY(i) / 0.765)
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = 128
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#111419'
  ctx.fillRect(0, 0, 768, 128)
  for (let i = 0; i < 768; i += 6) {
    ctx.fillStyle = i % 12 ? '#23272e' : '#34373e'
    ctx.fillRect(i, 28, 4, 66)
    if (i % 12 === 0) {
      ctx.fillStyle = '#81838b'
      ctx.fillRect(i, 34, 6, 2)
      ctx.fillRect(i, 90, 6, 2)
    }
  }
  ctx.fillStyle = '#b84a20'
  ctx.fillRect(0, 41, 768, 4)
  ctx.fillStyle = '#090b0f'
  ctx.fillRect(290, 18, 188, 92)
  ctx.fillStyle = '#25282d'
  ctx.fillRect(295, 23, 178, 82)
  ctx.fillStyle = '#08090b'
  ctx.fillRect(303, 27, 162, 73)
  ctx.fillStyle = '#eb3f0c'
  for (let i = 0; i < 4; i++) ctx.fill(new Path2D('M' + (330 + i * 27) + ' 72l15 -16h14l-15 16Z'))
  const map = new T.CanvasTexture(canvas)
  map.flipY = false
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return new T.Mesh(geo, new T.MeshStandardMaterial({ map, roughness: 0.62, metalness: 0.14 }))
}

export class Forearm extends T.Group {
  private sleeve: T.Mesh
  private cuff = cuff()
  private band?: T.Mesh
  constructor(left: boolean) {
    super()
    const arm = elfArm(left)
    const uv = arm.getAttribute('uv')
    for (let i = 0; i < uv.count; i++) uv.setY(i, 0.8 + 0.19 * uv.getY(i))
    this.sleeve = new T.Mesh(arm, textile(0))
    this.add(this.sleeve, this.cuff)
    if (!left) {
      this.band = idBand()
      this.band.scale.set(1.055, 1, 1.09)
      this.add(this.band)
    }
  }
  design(id: number, side: number, wear = 0, seed = 0) {
    this.cuff.material = textile(id, wear, seed)
    if (this.band) this.band.visible = side === 1
    this.sleeve.material = this.cuff.material
  }
  reach(length: number) {
    this.cuff.position.y = length
    this.sleeve.scale.y = length - 0.02
    if (this.band) this.band.position.y = this.sleeve.scale.y * 0.8
  }
}

// A studio glove uses the same mesh, material and finger morph as the live
// off-hand. It has its own geometry because preview() disposes each model.
export function gloveShowcase(id = 0, wear = 0, seed = 0) {
  const mat = textile(id, wear, seed, true)
  const root = new T.Group(),
    model = new T.Group()
  const hand = new Glove('free', mat),
    band = cuff(mat)
  hand.pose(0.14)
  band.rotateX(-Math.PI / 2).rotateY(Math.PI)
  model.add(hand, band)
  // Show the pair from the back, with both thumbs facing in. The opposite
  // glove shares its geometry and materials only within this preview.
  model.rotation.x = Math.PI / 2
  const mirror = new T.Group()
  mirror.add(hand.children[0].clone(), band.clone())
  mirror.rotation.x = Math.PI / 2
  mirror.scale.x = -1
  model.position.x = -0.087
  mirror.position.x = 0.087
  model.rotateOnWorldAxis(v(0, 0, 1), 0.055)
  mirror.rotateOnWorldAxis(v(0, 0, 1), -0.055)
  const pair = new T.Group()
  pair.add(model, mirror)
  const box = new T.Box3().setFromObject(pair, true)
  const size = box.getSize(v())
  const scale = Math.min(1.45 / size.x, 0.66 / size.y)
  pair.scale.setScalar(scale)
  pair.position.copy(box.getCenter(v())).multiplyScalar(-scale)
  root.add(pair)
  return root
}
