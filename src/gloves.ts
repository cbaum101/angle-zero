// Wrist, palm and finger paths are in mm in weapon coordinates. Each digit
// has a continuous skin swept over the MCP, PIP, DIP and tip landmarks.
// Surface roll is derived from the knuckle line, avoiding Frenet-frame flips.
import * as T from 'three'
import { PaintCache, swatches, grade, print, abrade } from './coating'
import { nova } from '../assets/nova'
import { rogue } from '../assets/rogue-arm'
type Pt = [number, number, number]
type Row = [number, number, number, number, number?]
type Style = 'palm' | 'digit' | 'cuff'
type Shape = 'free' | 'blade' | 'trigger' | 'fore' | 'pistol' | 'mag'
const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const lerp = T.MathUtils.lerp
const textiles = new PaintCache(3),
  gloveViewer = new PaintCache(2)
const designs = [
  ['#10261e', '#147b46', '#4ad66b', '#e5ffe8', '#2b4538'],
  ['#171029', '#6031ab', '#9963ed', '#e8cdff', '#3a2b57'],
  ['#0c1823', '#13596e', '#25deeb', '#d2ffff', '#294254'],
  ...swatches,
]
// One procedurally drawn textile atlas per colorway. The three columns
// correspond to the back of hand, finger padding and wrist closure.
function textile(id: number, wear = 0, seed = 0, preview = false) {
  return (preview ? gloveViewer : textiles).get([id, grade(wear), seed | 0].join('/'), () =>
    sewTexture(id, grade(wear), seed | 0),
  )
}
function sewTexture(id: number, wear: number, seed: number) {
  const [base, panel, accent, lace, trim] = designs[id] || designs[0]
  const c = document.createElement('canvas')
  c.width = 1536
  c.height = 512
  const a = c.getContext('2d')!
  const rect = (color: string, x: number, y: number, w: number, h: number, r = 0) => {
    a.fillStyle = color
    a.beginPath()
    a.roundRect(x, y, w, h, r)
    a.fill()
  }
  const path = (color: string, d: string, line = 0) => {
    const p = new Path2D(d)
    if (line) {
      a.strokeStyle = color
      a.lineWidth = line
      a.stroke(p)
    } else {
      a.fillStyle = color
      a.fill(p)
    }
  }
  const pattern = document.createElement('canvas')
  pattern.width = pattern.height = 512
  if (id >= 3 || seed) print(pattern.getContext('2d')!, id >= 3 ? id - 2 : [1, 3, 6][id], seed)
  const printPanel = (x: number, y: number, w: number, h: number, r: number, opacity: number) => {
    if (id < 3 && !seed) return
    a.save()
    a.beginPath()
    a.roundRect(x, y, w, h, r)
    a.clip()
    a.globalAlpha = id < 3 ? 0.28 : opacity
    a.drawImage(pattern, x, y, w, h)
    a.restore()
  }
  rect(base, 0, 0, 1536, 512)
  // Lateral suede, central reinforcement, contrasting scalloped knuckle arc.
  rect('#191b24', 0, 0, 512, 512)
  rect(panel, 118, 0, 276, 512, 37)
  rect(base, 141, 10, 230, 470, 32)
  for (let i = 0; i < 12; i++) {
    const y = i * 37
    path(trim, 'M145 ' + y + ' l87 35 55 -24 85 34 v8 l-85 -34 -55 24 -87 -35Z')
  }
  path(
    accent,
    'M151 92L193 55L216 60L183 226L206 305L178 338L157 248Z M361 92L319 55L296 60L329 226L306 305L334 338L355 248Z',
  )
  path(panel, 'M182 144L256 105L330 144L302 307L256 335L210 307Z')
  printPanel(155, 28, 202, 310, 32, 0.88)
  a.setLineDash([5, 4])
  path(lace, 'M187 150L256 112L325 150L296 300L256 328L216 300Z', 1.9)
  a.setLineDash([])
  for (let i = 0; i < 4; i++) {
    const x = 166 + 45 * i
    rect(base, x, 348, 44, 138, 18)
    rect(i === 0 || i === 3 ? panel : accent, x + 3, 354, 38, 113, 17)
    rect(lace, x + 9, 373, 26, 7, 3)
    for (let y = 399; y < 450; y += 13) rect(trim, x + 11, y, 22, 5, 2)
  }
  if (id === 0) path(lace, 'M217 240L253 152L294 239L274 239L254 194L237 240ZM226 249H290L263 274H227Z')
  else if (id === 1)
    path(lace, 'M221 163L255 195L291 163L272 233L255 248L237 233ZM227 244L255 261L284 244L255 293Z')
  else if (id === 2) path(lace, 'M266 149L222 227H251L238 292L292 200H261Z')
  else {
    // Each racing badge is printed over a seed-specific cut of the fabric.
    const marks = [
      'M207 247L282 163L261 211L305 185L228 272L246 222Z',
      'M256 158L303 212L256 271L209 212Z M256 189L230 212L256 242L282 212Z',
      'M256 155L268 201L308 190L275 223L290 262L256 239L219 267L235 222L201 198L246 201Z',
      'M210 222L250 169H277L233 222ZM236 252L280 200H304L265 252Z',
      'M203 214H236L252 180L267 230L278 206H308V222H288L263 264L249 217L243 230H203Z',
      'M204 209Q225 170 257 205T308 198Q292 250 254 220T204 209ZM204 238Q225 199 257 234T308 227Q292 279 254 249T204 238Z',
    ]
    path(base, 'M256 142L315 183V250L256 291L197 250V183Z')
    path(accent, 'M256 142L315 183V250L256 291L197 250V183Z', 5)
    path(id === 4 ? panel : lace, marks[id - 3])
  }
  a.translate(512, 0)
  rect('#20212b', 0, 0, 512, 512)
  rect(trim, 113, 0, 286, 512, 63)
  for (const [y, h] of [
    [6, 123],
    [152, 128],
    [301, 98],
    [418, 90],
  ]) {
    rect(base, 138, y, 236, h, 31)
    rect(y > 380 ? trim : panel, 151, y + 5, 210, h - 12, 30)
    printPanel(152, y + 6, 208, h - 14, 29, 0.7)
    path(accent, 'M179 ' + (y + 14) + ' h154 l-18 19 H197Z')
    rect(y === 6 ? lace : trim, 202, y + 41, 108, 8, 4)
    for (let j = 0; j < 7; j++) rect(base, 178 + j * 24, y + h - 30, 9, 10, 4)
  }
  a.translate(512, 0)
  rect(base, 0, 0, 512, 512)
  rect(trim, 0, 61, 512, 396)
  for (let x = 0; x < 512; x += 9) rect(base, x, 0, 4, 512)
  rect(accent, 0, 102, 512, 18)
  rect(panel, 0, 364, 512, 54)
  rect(base, 161, 55, 190, 402, 37)
  rect(panel, 169, 82, 174, 348, 32)
  rect('#10141a', 182, 107, 148, 292, 27)
  for (let j = 0; j < 3; j++) path(j === 2 ? lace : accent, 'M' + (203 + 34 * j) + ' 298l22 -96h22l-22 96Z')
  a.setLineDash([5, 4])
  path(lace, 'M190 270V128H321V390H190V269', 1.5)
  a.setLineDash([])
  for (let i = 0; i < 7; i++) {
    rect(trim, 204 + i * 14, 144, 10, 31, 4)
    rect(trim, 211 + i * 14, 333, 10, 31, 4)
  }
  a.resetTransform()
  abrade(a, wear, seed, true)
  const weave = [0, 1, 0, -1]
  const pixels = a.getImageData(0, 0, c.width, c.height)
  for (let j = 0; j < pixels.data.length; j += 4) {
    const x = (j / 4) % 1536,
      y = Math.floor(j / 6144)
    const n =
      0.95 + 0.13 * weave[(x + y + 1) & 3] + 0.08 * weave[(x - y) & 3] + 0.045 * weave[(x * 163 + y * 667) & 3]
    for (let i = 0; i < 3; i++) pixels.data[j + i] *= n
  }
  a.putImageData(pixels, 0, 0)
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  map.flipY = false
  map.anisotropy = 4
  return new T.MeshStandardMaterial({
    map,
    vertexColors: true,
    roughness: 0.73 + 0.067 * wear,
    metalness: 0.045,
  })
}
class Sew {
  points: number[] = []
  uv: number[] = []
  color: number[] = []
  idx: number[] = []
  tube(kind: Style, axis: Pt, rows: Row[], steps: number, n: number) {
    const start = this.points.length / 3
    const curve = new T.CatmullRomCurve3(rows.map(([x, y, z]) => v(x, y, z)))
    const roll = v(...axis),
      width = v(),
      height = v(),
      p = v(),
      d = v()
    const exponent = kind === 'palm' ? 0.7 : kind === 'digit' ? 0.87 : 0.94
    const pow = (x: number) => Math.sign(x) * Math.pow(Math.abs(x), exponent)
    const col = { palm: 0, digit: 1, cuff: 2 }[kind]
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
      let w = lerp(r0[3], r1[3], s),
        h = lerp(r0[4] ?? r0[3], r1[4] ?? r1[3], s)
      const joint = kind === 'digit' ? Math.pow(Math.max(0, Math.cos(6 * Math.PI * (t - 0.31))), 12) : 0
      const seam = kind === 'cuff' ? Math.pow(Math.sin(t * Math.PI * 8), 12) * 0.055 : joint * 0.075
      for (let i = 0; i <= n; i++) {
        const f = i / n,
          a = (f * 2 - 0.5) * Math.PI
        const ridge = kind === 'palm' ? 1 + 0.085 * Math.cos(25 * pow(Math.cos(a))) * t * t : 1
        p.copy(at)
          .addScaledVector(width, w * pow(Math.cos(a)) * (1 - seam))
          .addScaledVector(height, h * pow(Math.sin(a)) * (1 - seam) * ridge)
        this.points.push(p.x * 0.001, p.y * 0.001, p.z * 0.001)
        this.uv.push((col + 0.002 + 0.996 * f) / 3, 0.003 + t * 0.994)
        const lit =
          (kind === 'digit' ? 0.84 + 0.16 * Math.sin(a) : 1) *
          (1 - joint * 0.35) *
          (1 - 0.15 * Math.cos(f * 21 + t * 7) ** 12)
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
function skin(shape: Shape, relax: boolean) {
  const s = new Sew()
  const palm = (axis: Pt, rows: Row[]) => s.tube('palm', axis, rows, 26, 36)
  const digit = (axis: Pt, p: Pt[], r = 11) => {
    const q = p[p.length - 1],
      v0 = v(...q)
        .sub(v(...p[p.length - 2]))
        .normalize()
    const rows: Row[] = p.map(([x, y, z], i) => [
      x,
      y,
      z,
      r * (1.06 - (0.21 * i) / (p.length - 1)) * (r >= 13 && i < 2 ? 1.26 : 1),
    ])
    for (const f of [0.55, 0.87, 1]) {
      const t = v(...q).addScaledVector(v0, r * 0.85 * f)
      rows.push([t.x, t.y, t.z, Math.max(0.05, r * 0.85 * Math.sqrt(1 - f * f))])
    }
    s.tube('digit', axis, rows, 26, 14)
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
            [x, 26 - i * 2, -43 - l],
            [x, 43 - i * 4, -41 - l * 1.4],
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
  return { geo: s.geo(), wrist: v(...wrist).multiplyScalar(0.001) }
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

// Both sleeves use the same normalized elbow-to-wrist frame. Use a single
// mesh and texture for each side across the mirrored pair. The hand and
// wrist closure keep their true size as the viewmodel changes depth.
const shafts: T.Mesh[] = []
function sleeve(side: number) {
  if (shafts[side]) return shafts[side]
  const mesh = (side === 1 ? rogue : nova)()
  // Perspective compresses the proximal sleeve. Keep elbow and wrist
  // anchors fixed, giving the rolled sleeve more space than the cuff.
  // Apply this once to both mirrored instances, including the normal
  // correction for the nonlinear length scale.
  const k = side === 0 ? 1.85 : 0.45
  const geo = mesh.geometry.clone(),
    pos = geo.getAttribute('position'),
    normal = geo.getAttribute('normal')
  const n = v()
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i),
      d = 1 + k * y,
      slope = (1 + k) / (d * d)
    pos.setY(i, (y * (1 + k)) / d)
    n.set(normal.getX(i), normal.getY(i) / slope, normal.getZ(i)).normalize()
    normal.setXYZ(i, n.x, n.y, n.z)
  }
  geo.computeBoundingSphere()
  mesh.geometry = geo
  return (shafts[side] = mesh)
}
function cuff(material = textile(0)) {
  const s = new Sew()
  s.tube(
    'cuff',
    [1, 0, 0],
    [
      [0, -62, 0, 29],
      [0, -61, 0, 42],
      [0, -56, 0, 45],
      [0, -51, 0, 46],
      [0, -25, 0, 42],
      [0, -16, 0, 39],
      [0, 1, 0, 36],
      [0, 7, 0, 32],
      [0, 10, 0, 0.4],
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
  for (let i = 0; i < uv.count; i++) uv.setX(i, 3 * uv.getX(i) - 2)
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
    this.sleeve = sleeve(0).clone()
    if (left) this.sleeve.scale.x *= -1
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
    const source = sleeve(side)
    this.sleeve.geometry = source.geometry
    this.sleeve.material = source.material
  }
  reach(length: number) {
    this.cuff.position.y = length
    this.sleeve.scale.y = length - 0.051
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
  model.setRotationFromMatrix(new T.Matrix4().set(0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1))
  const box = new T.Box3().setFromObject(model, true)
  const size = box.getSize(v())
  const scale = Math.min(1.45 / size.x, 0.66 / size.y)
  model.scale.setScalar(scale)
  model.position.copy(box.getCenter(v())).multiplyScalar(-scale)
  root.add(model)
  return root
}
