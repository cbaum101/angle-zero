import * as T from 'three'
import { finish, fitSun } from './surface.ts'

// Half extents, in metres. Rendering and collision use the same floor and covers.
export const hall = { w: 16.5, d: 20 }
export const gallery = { edge: 13.65, end: 15.5, flat: 7.5, height: 2.52 }
export const grade = gallery.height / (gallery.end - gallery.flat)
export function galleryFloor(x: number, z: number, radius: number) {
  return x < gallery.edge - radius ? 0 :
    Math.max(0, Math.min(gallery.height, (gallery.end - Math.abs(z)) * grade))
}
export const crossCover: {
  x: number
  z: number
  w: number
  d: number
  h: number
}[] = [{ x: 0, z: 0, w: 5.25, d: 2.45, h: 5.04 }]
for (const side of [-1, 1]) {
  // Flanking freight platforms. Jump from each pallet to reach the roof.
  if (side < 0) crossCover.push({ x: side * 15.275, z: 0, w: 2.45, d: 5.25, h: 2.52 })
  for (const end of [-1, 1]) {
    // Twelve 21 cm risers from the spawn apron to each loading gallery.
    for (let i = 0; i < 12; i++)
      crossCover.push({
        x: side * (7.05 + i * 0.3),
        z: end * 18.45,
        w: 0.3,
        d: 3.1,
        h: (i + 1) * 0.21,
      })
    crossCover.push(
      { x: side * 13.5, z: end * 18.45, w: 6, d: 3.1, h: 2.52 },
      ...(side < 0 ? [{ x: side * 15.275, z: end * 3.515, w: 2.4, d: 1.78, h: 1.64 },
      { x: side * 15.275, z: end * 5.18, w: 2.38, d: 1.55, h: 0.83 }] : []),
      // Recessed side lanes open into parallel, stepped banks of pale timber.
      { x: side * 4.55, z: end * 10, w: 2.5, d: 1.95, h: 2.05 },
      { x: side * 2.49, z: end * 10, w: 1.62, d: 1.72, h: 1.06 },
      { x: side * 6.6, z: end * 10, w: 1.6, d: 1.82, h: 1.12 },
      { x: side * 10.65, z: end * 11.4, w: 2.1, d: 2.1, h: 2.2 },
      { x: side * 12.55, z: end * 11.4, w: 1.7, d: 1.85, h: 1.12 },
    )
  }
}

type Canvas = CanvasRenderingContext2D
function sheet(w: number, h: number, willReadFrequently = false) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c.getContext('2d', { willReadFrequently })!
}
function wrap(ctx: Canvas) {
  const texture = new T.CanvasTexture(ctx.canvas)
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.anisotropy = 4
  texture.colorSpace = T.SRGBColorSpace
  return texture
}
type Roll = () => number
// Fractal noise mixed with large scuffs for concrete, or anisotropic grain
// for wood. Canvas storage is local to this map, created only at load time.
function patina(c: Canvas, rand: Roll, amount = 1, timber = false) {
  const { width: w, height: h } = c.canvas
  c.save()
  c.resetTransform()
  c.globalCompositeOperation = 'overlay'
  for (let scale = 4; scale <= 512; scale *= 2) {
    const nh = timber ? scale * 2 : scale,
      nw = timber ? Math.max(4, scale >> 3) : scale
    const noise = sheet(nw, nh)
    const data = noise.createImageData(nw, nh)
    for (let i = 0; i < data.data.length; i += 4) {
      data.data[i] = data.data[i + 1] = data.data[i + 2] = rand() * 255
      data.data[i + 3] = 255
    }
    noise.putImageData(data, 0, 0)
    c.globalAlpha = amount * (scale === 512 ? 0.29 : timber ? 0.146 : 0.094)
    c.drawImage(noise.canvas, 0, 0, w, h)
  }
  c.restore()
}
function floor(rand: Roll) {
  const c = sheet(2048, 2560)
  c.scale(2048 / 22, 2560 / 28)
  c.translate(11, 14)
  c.fillStyle = '#b7a993'
  c.fillRect(-11, -14, 22, 28)
  for (let x = -11; x < 11; x += 2.75)
    for (let z = -14; z < 14; z += 2.8) {
      c.fillStyle = '#635f59'
      c.fillRect(x, z, 2.75, 2.8)
      c.fillStyle = '#cfcac0'
      c.fillRect(x + 0.012, z + 0.012, 2.735, 2.785)
      c.fillStyle = rand() < 0.5 ? '#b0a58e' : '#aea38c'
      c.fillRect(x + 0.023, z + 0.023, 2.724, 2.774)
      for (let n = 0; n < 12; n++) {
        c.fillStyle = '#543b2b10'
        c.beginPath()
        c.arc(x + rand() * 2.75, z + rand() * 2.8, 0.008 + rand() * 0.055, 0, 2 * Math.PI)
        c.fill()
      }
    }
  for (const f of [0, Math.PI]) {
    c.save()
    c.rotate(f)
    c.fillStyle = '#a03b2f'
    c.fillRect(-11, -0.058, 22, 0.058)
    c.fillStyle = '#fefadb88'
    c.fillRect(-11, -0.113, 22, 0.03)
    c.fillRect(-10, -9.1, 20, 0.08)
    c.fillRect(-10, -9.1, 0.08, 9.1)
    c.fillRect(9.92, -9.1, 0.08, 9.1)
    for (const x of [-7.65, -4.4, 0, 4.4, 7.65]) {
      c.save()
      c.translate(x, -10.6)
      c.rotate(Math.PI)
      c.fillStyle = '#faf6d9ad'
      c.fillRect(-0.42, 0, 0.84, 0.045)
      c.fillRect(-0.42, 0, 0.045, 0.54)
      c.fillRect(0.375, 0, 0.045, 0.54)
      c.font = 'bold .34px sans-serif'
      c.textAlign = 'center'
      c.fillText('0' + (3 + [-7.65, -4.4, 0, 4.4, 7.65].indexOf(x)), 0, 0.42)
      c.restore()
    }
    for (const side of [-1, 1]) {
      c.save()
      c.translate(side * 8.54, -4.2)
      c.fillStyle = '#222425'
      c.fillRect(-2.46, -0.145, 4.92, 0.29)
      c.transform(1, 0, -0.85, 1, 0, 0)
      c.fillStyle = '#ffbe24'
      for (let i = -4; i < 5; i++) c.fillRect(0.51 * i - 0.13, -0.145, 0.26, 0.29)
      c.restore()
      for (let x = 0; x < 4; x++) {
        c.fillStyle = '#3b353310'
        c.fillRect(side * (3.8 + x * 0.443), -14, 0.16, 14)
        for (let j = 0; j < 85; j++) c.fillRect(side * (3.8 + x * 0.443), -14 + j * 0.166, 0.14, 0.079)
      }
      c.fillStyle = '#fdf4d2ac'
      for (let z = -8.65; z < -0.69; z += 0.64) c.fillRect(side * 1.29 - 0.035, z, 0.07, 0.3)
    }
    c.restore()
  }
  // Light pools under each fixture, plus broad contact darkening at walls.
  for (const x of [-7.65, 0, 7.65])
    for (const z of [-10, -5, 0, 5, 10]) {
      const glow = c.createRadialGradient(x, z, 0, x, z, 5.5)
      glow.addColorStop(0, '#fff5de76')
      glow.addColorStop(1, '#fff4dd00')
      c.fillStyle = glow
      c.fillRect(x - 6, z - 6, 12, 12)
    }
  // Sunlight passing through the translucent glazing over each inner lane.
  for (const s of [-1, 1]) {
    c.save()
    c.translate(s * 4.716, 0)
    c.transform(1, 0, 0.035, 1, 0, 0)
    c.fillStyle = '#fff0d538'
    for (const x of [-1.27, 0.055]) for (let z = -14; z < 14; z += 1) c.fillRect(x, z + 0.059, 1.214, 0.887)
    c.restore()
  }
  for (const x of [-9.85, 9.85]) {
    c.fillStyle = '#525251'
    c.fillRect(x - 0.121, -3.05, 0.242, 6.1)
    c.fillStyle = '#35342e'
    for (let i = 0; i < 91; i++) c.fillRect(x - 0.086, -3.02 + 0.066 * i, 0.172, 0.036)
  }
  c.save()
  c.transform(1, 0, 0.62, 1, 0, 0)
  c.fillStyle = '#fce57651'
  for (let i = -26; i < 27; i++) for (const z of [11.54, -12.07]) c.fillRect(i * 0.8, z, 0.36, 0.53)
  c.restore()
  c.scale(11 / hall.w, 14 / hall.d)
  for (const { x, z, w, d } of [
    ...crossCover.filter(({ w }) => w !== 0.3),
    ...[-1, 1].flatMap((side) => [-1, 1].map((end) => ({ x: side * 8.7, z: end * 18.45, w: 3.6, d: 3.1 }))),
    { x: 15.075, z: 0, w: 2.85, d: 30 },
    { x: 0, z: 21, w: 33, d: 2 },
    { x: 0, z: -21, w: 33, d: 2 },
    { x: -17.5, z: 0, w: 2, d: 40 },
    { x: 17.5, z: 0, w: 2, d: 40 },
  ]) {
    for (let i = 1; i <= 30; i++) {
      const r = i * i * 0.00139
      c.globalAlpha = (1 - i / 32) * 0.104
      c.fillStyle = '#170e09'
      c.beginPath()
      c.roundRect(x - w * 0.5 - r, z - d * 0.5 - r, w + 2 * r, d + 2 * r, r)
      c.fill()
    }
  }
  c.globalAlpha = 1
  c.scale(hall.w / 11, hall.d / 14)
  patina(c, rand, 0.61)
  for (let i = 0; i < 40000; i++) {
    const x = rand() * 22 - 11,
      z = rand() * 28 - 14
    c.fillStyle = rand() < 0.8 ? '#463b3238' : '#ebe6c97f'
    c.fillRect(x, z, 0.004 + rand() * 0.033, 0.018)
  }
  const pixels = c.getImageData(0, 0, c.canvas.width, c.canvas.height)
  const data = pixels.data
  for (let k = 0; k < data.length; k += 4) {
    const level = (rand() - 0.5) * 29
    for (let channel = 0; channel < 3; channel++) data[k + channel] += level
  }
  c.putImageData(pixels, 0, 0)
  return wrap(c)
}
function masonry(rand: Roll) {
  const c = sheet(1024, 1024)
  c.fillStyle = '#7b7874'
  c.fillRect(0, 0, 1024, 1024)
  for (let i = 0; i < 32; i++) {
    for (let j = -1; j < 16; j++) {
      const x = 64 * j + 32 * (i % 2),
        y = 32 * i
      const l = 75 + rand() * 3
      c.fillStyle = '#bdb6a8'
      c.fillRect(x, y + 1, 63, 30)
      c.fillStyle = 'hsl(43,10%,' + l + '%)'
      c.fillRect(x + 1, y + 3, 61, 27)
    }
  }
  c.fillStyle = '#80554444'
  for (let i = 0; i < 1260; i++) {
    const x = rand() * 1024,
      y = rand() * 1024
    c.fillRect(x, y, 1, rand() * 16)
  }
  c.fillStyle = '#98453ef7'
  c.fillRect(0, 839, 1024, 185)
  c.fillStyle = '#ac726577'
  c.fillRect(0, 831, 1024, 8)
  c.fillRect(0, 828, 1024, 2)
  const shade = c.createLinearGradient(0, 0, 0, 1024)
  shade.addColorStop(0, '#1a1616b0')
  shade.addColorStop(0.28, '#15141900')
  shade.addColorStop(0.86, '#26231f00')
  shade.addColorStop(1, '#2d1f19c6')
  c.fillStyle = shade
  c.fillRect(0, 0, 1024, 1024)
  patina(c, rand, 0.92)
  return wrap(c)
}
function plywood(rand: Roll) {
  const c = sheet(1024, 512)
  c.fillStyle = '#dcc79f'
  c.fillRect(0, 0, 1024, 512)
  for (let i = 0; i < 620; i++) {
    const x = rand() * 1024,
      y = rand() * 512
    c.strokeStyle = rand() > 0.6 ? '#ffe8b527' : '#7d472d39'
    c.lineWidth = 0.3 + rand() * 1.85
    c.beginPath()
    c.moveTo(x, y)
    c.bezierCurveTo(x + 55, y - 5, x + 120, y + 3, x + 270, y + rand() * 13)
    c.stroke()
  }
  for (let n = 0; n < 12; n++) {
    const x = rand() * 1024,
      y = rand() * 512
    for (let i = 1; i < 8; i++) {
      c.strokeStyle = i < 2 ? '#50280fab' : '#77432e55'
      c.lineWidth = i < 2 ? 4 : 1
      c.beginPath()
      c.ellipse(x, y, i * 5.4, i * 1.8, 0.045, 0, Math.PI * 2)
      c.stroke()
    }
  }
  patina(c, rand, 0.99, true)
  return wrap(c)
}
function lettering() {
  const c = sheet(1024, 1024)
  const labels = [
    'CROSSLINE',
    '01',
    '02',
    'A Z   /   L O G I S T I C S',
    'KEEP CLEAR',
    'W H S   0 4',
    'AZ - 071   /   022',
    '↑ ↑   ■',
    'NOVA',
    'ROGUE',
    '24',
    'STAGING',
  ]
  for (let i = 0; i < labels.length; i++) {
    c.font = 'bold 109px Arial, sans-serif'
    c.textAlign = 'center'
    c.fillStyle = '#fff'
    c.fillText(labels[i], (i % 2) * 512 + 256, Math.floor(i / 2) * 128 + 102, 491)
  }
  for (let i = 0; i < 7440; i++)
    c.clearRect(randNumber(i) * 1024, randNumber(i + 778) * 770, randNumber(i + 100) * 8, 2)
  function randNumber(i: number) {
    return Math.abs(Math.sin(i * 9.3) * 1e4) % 1
  }
  return wrap(c)
}

// One draw per material. The transform stack is needed only at map load time.
class Surface {
  xyz: number[] = []
  norm: number[] = []
  uv: number[] = []
  rgb: number[] = []
  indices: number[] = []
  constructor(
    private mat: T.Material,
    private cast = true,
    private receive = true,
  ) {}
  emit(scene: T.Scene) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.xyz, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(this.norm, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('color', new T.Float32BufferAttribute(this.rgb, 3))
    g.setIndex(this.indices)
    const mesh = new T.Mesh(g, this.mat)
    mesh.receiveShadow = this.receive
    mesh.castShadow = this.cast
    scene.add(mesh)
  }
}
export function buildCrossline(scene: T.Scene) {
  let seed = 68132
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const woodMap = plywood(rand)
  const masonryMap = masonry(rand)
  const dust = sheet(512, 512, true)
  dust.fillStyle = '#cbcbcb'
  dust.fillRect(0, 0, 512, 512)
  patina(dust, rand, 0.94)
  const detail = wrap(dust)
  const beam = new Surface(
    new T.MeshStandardMaterial({
      vertexColors: true,
      metalness: 0.2,
      ...finish(detail, 0.57, 0),
    }),
  )
  const wall = new Surface(
    new T.MeshStandardMaterial({
      vertexColors: true,
      ...finish(masonryMap, 0.89, 0.008),
    }),
    false,
  )
  const timber = new Surface(
    new T.MeshStandardMaterial({
      vertexColors: true,
      ...finish(woodMap, 0.72, 0.008),
    }),
  )
  const paint = new Surface(
    new T.MeshLambertMaterial({
      vertexColors: true,
      map: lettering(),
      transparent: true,
      depthWrite: false,
    }),
    false,
  )
  const roof = new Surface(new T.MeshLambertMaterial({ vertexColors: true, map: detail }), false, false)
  const frosted = sheet(512, 512)
  const purlin = frosted.createLinearGradient(0, 0, 0, 512)
  purlin.addColorStop(0, '#798490')
  purlin.addColorStop(0.18, '#dadde6')
  purlin.addColorStop(0.64, '#fffbf5')
  purlin.addColorStop(0.95, '#ebeff2')
  purlin.addColorStop(1, '#acaa9f')
  frosted.fillStyle = purlin
  frosted.fillRect(0, 0, 512, 512)
  patina(frosted, rand, 0.93)
  for (let i = 0; i < 650; i++) {
    frosted.fillStyle = rand() < 0.5 ? '#ffffff12' : '#403c320f'
    frosted.fillRect(rand() * 512, rand() * 512, rand() * 7, rand() * 107)
  }
  const pane = new Surface(
    new T.MeshBasicMaterial({
      map: wrap(frosted),
      vertexColors: true,
      toneMapped: false,
    }),
    false,
    false,
  )
  const neon = new Surface(new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), false, false)
  const geo = new T.BoxGeometry(),
    plane = new T.PlaneGeometry(),
    reflector = new T.CylinderGeometry(0.28, 0.5, 0.23, 16),
    bulb = new T.CylinderGeometry(0.455, 0.455, 0.056, 16)
  const color = new T.Color()
  const mat = new T.Matrix4(),
    rot = new T.Matrix4(),
    n = new T.Matrix3(),
    p = new T.Vector3(),
    v = new T.Vector3()
  // Local +Z points into the warehouse for all perimeter decoration.
  const base = new T.Matrix4()
  let central = false,
    lift = 0
  function frame(x = 0, z = 0, yaw = 0) {
    base.makeRotationY(yaw + (central ? Math.PI / 2 : 0)).setPosition(x, lift, z)
  }
  function add(
    b: Surface,
    g: T.BufferGeometry,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    hex: number,
    angle = 0,
    stamp = -1,
    uvScale = 1,
  ) {
    const start = b.xyz.length / 3
    rot.makeRotationZ(angle)
    mat.makeScale(w, h, d).premultiply(rot).setPosition(x, y, z).premultiply(base)
    n.getNormalMatrix(mat)
    color.setHex(hex)
    const a = g.attributes
    for (let i = 0; i < a.position.count; i++) {
      p.fromBufferAttribute(a.position, i).applyMatrix4(mat)
      v.fromBufferAttribute(a.normal, i).applyNormalMatrix(n)
      b.xyz.push(p.x, p.y, p.z)
      b.norm.push(v.x, v.y, v.z)
      const ao = b === beam || b === timber ? Math.min(1, 0.44 + p.y * 0.51) : 1
      b.rgb.push(color.r * ao, color.g * ao, color.b * ao)
      let u = a.uv.getX(i),
        t = a.uv.getY(i)
      if (b === timber) {
        // Run the grain along the long side of every plank.
        const vertical = h > w && h > d
        const length = a.normal.getX(i) ? d : w
        const wide = a.normal.getY(i) ? d : h
        if (vertical) [u, t] = [t * wide * 0.54, u * length]
        else {
          u *= length * 0.51
          t *= wide
        }
        u += x * 0.357 + z * 0.41
        t += y * 0.815
      } else if (b === wall) u *= uvScale
      else if (stamp >= 0) {
        u = ((stamp % 2) * 512 + 2 + u * 508) / 1024
        t = 1 - (Math.floor(stamp / 2) * 128 + 3 + (1 - t) * 122) / 1024
      } else if (g === geo && b !== pane) {
        u *= a.normal.getX(i) ? d : w
        t *= a.normal.getY(i) ? d : h
      }
      b.uv.push(u, t)
    }
    // Remove faces pointing away from every possible eye in the hall.
    // Small decorative fasteners only need their front face.
    const trim = g === geo && b === beam && d <= 0.019 && w <= 0.14 && h <= 0.14
    // Flat window panes and inset crate boards have opaque backing.
    const facade = g === geo && (b === pane && d === 0.028 ||
      b === timber && d === 0.046 || b === roof && d <= 0.02)
    const indices = g.index!.array
    for (let k=0; k<indices.length; k+=3) {
      if (g === geo) {
        const id = indices[k], offset = 3*(start+id)
        if ((trim || facade) && a.normal.getZ(id) !== 1) continue
        const nx=b.norm[offset], ny=b.norm[offset+1], nz=b.norm[offset+2]
        const planeDistance=nx*b.xyz[offset]+ny*b.xyz[offset+1]+nz*b.xyz[offset+2]
        if (planeDistance > Math.abs(nx)*hall.w + Math.abs(nz)*hall.d + Math.max(0,ny*6.7)) continue
      }
      b.indices.push(start+indices[k],start+indices[k+1],start+indices[k+2])
    }
  }
  function box(x: number, y: number, z: number, w: number, h: number, d: number, col: number, b = beam, roll = 0) {
    add(b, geo, x, y, z, w, h, d, col, roll)
  }
  function text(i: number, x: number, y: number, z: number, w: number, h: number, col = 0xfcf7ea) {
    add(paint, plane, x, y, z, w, h, 1, col, 0, i)
  }
  const iron = 0x40464a,
    dark = 0x3a3835,
    rust = 0xaf5734,
    silver = 0xc5c3b9,
    gold = 0xffbf32,
    red = 0xd32824
  // Use tiled mineral grain for relief so paint and light pools stay flat.
  const concrete = floor(rand)
  const ground = new T.Mesh(
    new T.PlaneGeometry(2 * hall.w, 2 * hall.d),
    new T.MeshStandardMaterial({
      ...finish(concrete, 0.78, 0.004, detail, 9),
      color: 0xe4e3db,
    }),
  )
  ground.rotation.x = -Math.PI / 2
  ground.receiveShadow = true
  scene.add(ground)
  function pallet(
    serialX: number,
    serialZ: number,
    w: number,
    h: number,
    d: number,
    aged: boolean,
    serial: number,
  ) {
    const shade = aged ? 0xd5d0bf : 0xfff8e8,
      trim = aged ? 0xcec5a4 : 0xd6c7aa
    box(0, h / 2, 0, w - 0.12, h - 0.12, d - 0.12, dark)
    for (let k = 0; k < 4; k++) {
      const width = k % 2 ? d : w,
        depth = k % 2 ? w : d
      const m = width / 2 - 0.086,
        t = depth / 2
      frame(serialX, serialZ, k * Math.PI * 0.5)
      const count = Math.ceil(width / 0.31),
        pw = (width - 0.2) / count
      for (let j = 0; j < count; j++)
        box(
          (j + 0.5 - count * 0.5) * pw,
          h / 2,
          t - 0.061,
          pw - 0.004,
          h - 0.15,
          0.046,
          new T.Color(shade).multiplyScalar(0.8 + rand() * 0.29).getHex(),
          timber,
        )
      for (const s of [-1, 1]) {
        box(s * m, h / 2, t - 0.044, 0.148, h - 0.012, 0.082, trim, timber)
        box(0, h / 2 + s * (h * 0.5 - 0.083), t - 0.043, width - 0.3, 0.134, 0.077, trim, timber)
        for (const y of [0.092, h - 0.092]) {
          box(s * m, y, t - 0.003, 0.132, 0.132, 0.012, aged ? iron : 0x656468)
          box(s * m, y, t + 0.008, 0.042, 0.042, 0.018, silver)
        }
        for (let i = 0; i < 3; i++) box(s * m, h * (0.22 + i * 0.28), t - 0.003, 0.022, 0.022, 0.018, dark)
      }
      if (h > 1.5) {
        const short = width - 0.41,
          hi = h - 0.41,
          angle = Math.atan2(hi, short)
        box(0, h * 0.5, t - 0.015, Math.hypot(hi, short), 0.151, 0.045, trim, timber, k % 2 ? angle : -angle)
        if (k % 2 === 0) {
          text(7, -m + 0.45, 0.475, t - 0.033, 0.599, 0.28, iron)
          box(m - 0.46, h - 0.46, t - 0.025, 0.566, 0.194, 0.03, 0xf1d5a1)
          text(6, m - 0.46, h - 0.46, t - 0.009, 0.488, 0.142, dark)
        }
      } else {
        text(serial % 2 === 0 ? 7 : 6, 0, h * 0.5, t - 0.032, width * 0.59, 0.22, dark)
      }
    }
    frame(serialX, serialZ)
    for (let j = 0; j < 6; j++)
      box(0, h - 0.052, ((j - 2.5) * (d - 0.19)) / 6, w - 0.12, 0.092, (d - 0.21) / 6, shade, timber)
  }
  function container(x: number, w: number, h: number, d: number) {
    frame(x, 0)
    box(0, h * 0.5, 0, w - 0.108, h - 0.1, d - 0.098, 0xbb2623)
    for (let i = 0; i < 19; i++) box(0, h - 0.03, (i - 9) * 0.255, w - 0.36, 0.052, 0.127, 0xd23c38)
    for (const dir of [-1, 1]) box(0, h - 0.025, dir * (d * 0.5 - 0.1), w - 0.033, 0.04, 0.17, 0xb32b2b)
    for (const dir of [-1, 1]) {
      frame(x, 0, dir > 0 ? 0 : Math.PI)
      const z = d / 2
      for (const sign of [-1, 1]) {
        box(sign * w * 0.249, h * 0.5, z - 0.038, w * 0.491, h - 0.09, 0.04, 0xe22e32)
        for (let j = 0; j < 6; j++)
          box(sign * w * 0.249, 0.32 + j * 0.379, z - 0.017, 1.04, 0.269, 0.057, 0xb21f23)
        for (const offset of [-0.34, 0.34]) {
          const u = sign * w * 0.249 + offset
          box(u, h * 0.5, z + 0.008, 0.054, h - 0.212, 0.043, 0xc4a79d)
          for (const y of [0.36, 1.1, 2.14]) box(u, y, z + 0.034, 0.117, 0.076, 0.025, iron)
          box(u + offset * 0.29, 0.916, z + 0.04, 0.243, 0.041, 0.034, silver)
        }
        box(0, h / 2 + sign * (h / 2 - 0.055), z - 0.035, w, 0.102, 0.093, red)
      }
      text(6, 0.616, 1.848, z + 0.016, 0.58, 0.163)
      box(-0.616, 1.56, z + 0.016, 0.29, 0.29, 0.021, iron, beam, 0.785)
      box(-0.616, 1.56, z + 0.029, 0.246, 0.246, 0.018, gold, beam, 0.785)
      box(-0.616, 1.596, z + 0.041, 0.029, 0.117, 0.012, dark)
      box(-0.616, 1.496, z + 0.041, 0.034, 0.035, 0.012, dark)
      frame(x, 0, dir * Math.PI * 0.5)
      for (let i = 0; i < 22; i++)
        box((i - 10.5) * 0.224, h / 2, w * 0.5 - 0.046, 0.126, h - 0.15, 0.085, 0xd92a2e)
      box(0, 1.22, w * 0.5, 3.9, 0.65, 0.012, 0xbd1e27)
      text(3, 0, 1.22, w * 0.5 + 0.011, 3.44, 0.39)
      for (const s of [-1, 1]) {
        box(s * (d / 2 - 0.08), h / 2, w / 2 - 0.05, 0.153, h, 0.104, red)
        box(0, h / 2 + s * (h / 2 - 0.063), w / 2 - 0.05, d, 0.124, 0.104, red)
        box(s * 2.403, 2.456, w / 2, 0.19, 0.095, 0.041, gold)
        for (let k = 0; k < 3; k++)
          box(s * (2.102 - k * 0.178), 0.139, w / 2 + 0.005, 0.092, 0.049, 0.012, 0xf2c8ab)
        box(s * 2.215, 1.912, w / 2 + 0.003, 0.303, 0.22, 0.017, 0xe8ded0)
        text(10, s * 2.215, 1.914, w / 2 + 0.016, 0.596, 0.163, dark)
      }
    }
  }
  crossCover.forEach(({ x, z, w, d, h }, i) => {
    if (w === 0.3) {
      frame(x, z)
      box(0, h * 0.5, 0, w, h - 0.024, d, 0x59636b)
      box(0, h - 0.017, 0, w - 0.004, 0.034, d, 0xbac5c8)
      box(-Math.sign(x) * 0.129, h - 0.014, 0, 0.04, 0.033, d, gold)
      for (let j = -1; j <= 1; j++) box(j * 0.066, h - 0.002, 0, 0.023, 0.008, d, dark)
      return
    }
    if (w === 6) {
      frame(x, z)
      box(0, h / 2, 0, w, h, d, 0x7b8588)
      for (const side of [-1, 1]) {
        box(0, h - 0.12, side * (d / 2 - 0.025), w, 0.22, 0.08, gold)
        for (let j = -6; j <= 6; j++) box(j * 0.44, h * 0.45, side * (d / 2 - 0.009), 0.18, h - 0.31, 0.035, iron)
      }
      for (let i = -3; i <= 3; i++) box(0, h + 0.001, i * 0.42, w, 0.009, 0.022, iron)
      return
    }
    if (i === 0) {
      // The center landmark stands across the long axis. Two aligned units
      // share one solid collision volume, leaving both lateral routes clear.
      central = true
      for (const y of [0, h / 2]) {
        lift = y
        container(0, d, h / 2, w)
      }
      central = false
      lift = 0
      return
    }
    if (h > 2.3) {
      container(x, w, h, d)
      return
    }
    frame(x, z)
    pallet(x, z, w, h, d, h === 1.12 || i === 0, i)
  })

  // Shear the solid deck so its upper face follows the collision planes.
  const {edge, flat, end, height} = gallery
  const width = hall.w - edge
  for (const side of [-1, 0, 1]) {
    const length = side ? end-flat : flat*2
    const mid = side*(flat+end)/2
    frame(edge + width/2, mid)
    base.elements[9] = -side * grade
    const top = side ? height/2 : height
    box(0, top-height/2, 0, width, height, length, 0x74716d)
    for (let i=0; i<length*2; i++) {
      const z = i/2-length/2+0.25
      box(0,top+0.002,z,width,0.006,0.493,0x99958d)
      for (let j=0;j<2;j++)
        box(-width/2+0.095,top+0.008,z+j*0.25-0.125,0.19,0.008,0.25,j?gold:dark)
    }
  }
  frame()

  // A continuous datum line and two numbered loading shutters orient both
  // sides. Brickwork stays neutral behind the dark operator silhouettes.
  const downlight = sheet(256, 256)
  const r = downlight.createRadialGradient(128, 128, 0, 128, 128, 128)
  r.addColorStop(0, '#fff5d9f0')
  r.addColorStop(0.13, '#fff5d989')
  r.addColorStop(0.43, '#ffe8bd33')
  r.addColorStop(1, '#ffe8bd00')
  downlight.fillStyle = r
  downlight.fillRect(0, 0, 256, 256)
  const glowMat = new T.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    map: wrap(downlight),
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
  })
  glowMat.forceSinglePass = true
  const halo = new Surface(glowMat, false, false)
  for (let i = 0; i < 4; i++) {
    const span = 2 * (i % 2 ? hall.d : hall.w),
      depth = i % 2 ? hall.w : hall.d,
      end = i % 2 === 0
    frame(
      Math.round(-Math.sin(i * Math.PI * 0.5)) * depth,
      Math.round(-Math.cos(i * Math.PI * 0.5)) * depth,
      i * Math.PI * 0.5,
    )
    add(wall, plane, 0, 3.35, 0, span + 0.04, 6.71, 1, 0xfffef8, 0, -1, span / 6.7)
    for (const side of [-1, 1]) {
      box(side * (span / 2 - 0.15), 3.36, 0.077, 0.318, 6.74, 0.154, rust, roof)
      box(side * (span / 2 - 0.15), 1, 0.154, 0.248, 1.94, 0.064, iron, roof)
    }
    const number = end ? 6 : 8
    for (let j = 1; j < number; j++) {
      const x = ((j - number * 0.5) * span) / number
      if (end && j === number / 2) continue
      box(x, 3.3, 0.034, 0.187, 6.6, 0.119, rust, roof)
      box(x, 3.3, 0.142, 0.261, 6.6, 0.043, 0x8a3925, roof)
      box(x, 0.58, 0.179, 0.267, 1.16, 0.083, iron, roof)
      for (let k = 0; k < 5; k++) box(x, 0.17 + k * 0.198, 0.223, 0.263, 0.068, 0.016, gold, roof, 0.295)
    }
    box(0, 0.094, 0.032, span, 0.181, 0.058, iron, roof)
    box(0, 5.588, 0.096, span, 0.135, 0.22, dark, roof)
    for (let k = 0; k < 3; k++) box(0, 5.79 + k * 0.16, 0.131, span, 0.068, 0.073, k === 1 ? red : silver, roof)
    if (end) {
      box(0, 1.966, 0.025, 5.72, 3.932, 0.05, iron, roof)
      for (let k = 0; k < 21; k++) {
        box(0, 0.105 + k * 0.181, 0.063, 5.29, 0.159, 0.079, 0x808888, roof)
        box(0, 0.17 + k * 0.181, 0.111, 5.29, 0.018, 0.032, 0xb6b9b8, roof)
      }
      for (const s of [-1, 1]) {
        box(s * 2.828, 1.96, 0.097, 0.218, 3.92, 0.2, iron, roof)
        box(s * 2.828, 0.675, 0.2, 0.206, 1.35, 0.032, gold, roof)
        for (let j = 0; j < 5; j++) box(s * 2.828, 0.154 + j * 0.239, 0.22, 0.206, 0.111, 0.02, dark, roof, 0.38)
        box(s * 4.114, 2.72, 0.052, 1.75, 1.89, 0.082, i === 0 ? 0xc72c19 : 0x376687, roof)
        text(i === 0 ? 2 : 1, s * 4.114, 3.055, 0.101, 4.17, 1.06)
        text(i === 0 ? 9 : 8, s * 4.114, 2.26, 0.101, 1.94, 0.327)
        box(s * 13.5, 2.52 + 1.37, 0.044, 1.64, 2.74, 0.061, dark, roof)
        box(s * 13.5, 2.52 + 1.299, 0.092, 1.51, 2.598, 0.05, 0x4c575d, roof)
        box(s * 13.5, 2.52 + 1.962, 0.14, 0.92, 0.466, 0.062, dark, roof)
        box(s * 13.5, 2.52 + 1.962, 0.174, 0.829, 0.394, 0.04, 0xc9dcec, neon)
        box(s * 13.5, 2.52 + 1.055, 0.164, 1.316, 0.082, 0.053, silver, roof)
        box(s * 13.5, 2.52 + 2.954, 0.057, 0.63, 0.251, 0.094, 0x2b8458, roof)
        box(s * 13.5, 2.52 + 2.954, 0.109, 0.206, 0.044, 0.015, 0xc3facc, neon)
        box(s * 15.14, 4.08, 0.113, 0.082, 3.11, 0.089, red, roof)
        for (let k = 0; k < 5; k++) box(s * 15.14, 2.84 + 0.62 * k, 0.123, 0.128, 0.043, 0.113, silver, roof)
        box(s * 12.03, 4.73, 0.138, 0.37, 0.17, 0.093, 0xff5528, neon)
        add(halo, plane, s * 12.03, 4.73, 0.185, 3.45, 2.94, 1, 0xff4b29)
        box(s * 7.85, 4.78, 0.057, 3.322, 0.08, 0.109, iron, roof)
        box(s * 7.85, 4.714, 0.106, 3.042, 0.067, 0.065, 0xfff3d2, neon)
        add(halo, plane, s * 7.85, 4.076, 0.031, 6.11, 4.72, 1, 0xccbb97)
      }
      box(0, 4.455, 0.088, 5.94, 0.99, 0.165, 0x323943, roof)
      text(0, 0, 4.487, 0.182, 3.898, 0.843)
      for (const s of [-1, 1])
        for (let j = 0; j < 3; j++)
          box(s * (2.115 + 0.256 * j), 4.44, 0.179, 0.146, 0.63, 0.028, 0xff602e, roof, -0.295)
      box(0, 5.16, 0.152, 5.02, 0.213, 0.33, iron, roof)
      box(0, 5.075, 0.327, 4.878, 0.068, 0.036, 0xfff9ea, neon)
    } else {
      for (let k = 0; k < number; k++) {
        const center = span * (0.5 - (k + 0.5) / number)
        box(center, 4.117, 0.033, 3.658, 3.42, 0.067, dark, roof)
        box(center, 2.39, 0.091, 3.82, 0.086, 0.174, silver, roof)
        for (let a = 0; a < 5; a++)
          for (let j = 0; j < 3; j++) {
            const x = center + (a - 2) * 0.702,
              y = 4.115 + (j - 1) * 1.1
            const col = new T.Color([0xb8cbd4, 0xd8e5ea, 0xfff4dd][j]).multiplyScalar(0.79 + rand() * 0.26)
            box(x, y, 0.067, 0.658, 1.05, 0.028, col.getHex(), pane)
          }
        for (let m = -4; m <= 4; m++) box(center + m * 0.351, 4.1, 0.102, 0.05, 3.38, 0.032, iron, roof)
        add(halo, plane, center, 4.31, 0.147, 5.64, 4.54, 1, 0x333e47)
        if (k % 2 === 0) {
          text(5, center, 1.964, 0.021, 2.364, 0.462, 0x434648)
          box(center, 0.966, 0.015, 1.533, 0.346, 0.018, 0x353535, roof)
          text(4, center, 0.966, 0.033, 1.432, 0.316, 0xefe3a1)
        }
      }
    }
  }
  frame()
  box(0, 6.85, 0, 33.5, 0.3, 40.5, 0xaeaaa3, roof)
  for (let j = 0; j <= 80; j++) box(0, 6.685, -20 + 0.5 * j, 33, 0.075, 0.07, 0x505259, roof)
  for (let k = 0; k < 7; k++) {
    const z = (k - 3) * 5.52
    box(0, 6.55, z, 33, 0.2, 0.162, iron, roof)
    box(0, 5.58, z, 33, 0.115, 0.12, dark, roof)
    for (let i = 0; i < 30; i++) {
      const x = -15.95 + 1.1 * i
      box(x, 6.066, z, 1.474, 0.083, 0.089, dark, roof, i % 2 ? 0.721 : -0.721)
      if (i % 2) box(x + 0.55, 6.066, z, 0.054, 0.99, 0.059, dark, roof)
    }
  }
  for (const x of [-11.475, 0, 11.475]) {
    box(x, 6.474, 0, 0.196, 0.149, 40, iron, roof)
    for (const z of [-14, -7, 0, 7, 14]) {
      if (!x && !z) continue
      box(x, 5.83, z, 0.027, 1.55, 0.027, dark, roof)
      box(x, 5.166, z, 0.259, 0.343, 0.259, dark, roof)
      add(roof, reflector, x, 4.959, z, 1, 1, 1, 0x63747e)
      add(neon, bulb, x, 4.842, z, 1, 1, 1, 0xfff9de)
      box(x, 4.839, z, 0.438, 0.088, 0.38, 0xffffef, neon)
      add(halo, plane, x, 4.831, z, 2.143, 1.717, 1, 0x896941)
    }
  }
  for (const s of [-1, 1]) {
    box(s * 7.074, 6.511, 0, 2.67, 0.05, 40, 0xc1d9ec, pane)
    for (let i = -20; i <= 20; i++) box(s * 7.074, 6.445, i, 2.74, 0.073, 0.074, iron, roof)
    for (const k of [-1, 0, 1]) box(s * 7.074 + k * 1.338, 6.438, 0, 0.103, 0.131, 40, iron, roof)
    box(s * 9.243, 6.274, 0, 0.179, 0.161, 40, rust, roof)
    box(s * 9.478, 6.289, 0, 0.118, 0.118, 40, iron, roof)
    for (let i = -7; i <= 7; i++) box(s * 9.389, 6.337, i * 2.68, 0.512, 0.344, 0.066, iron, roof)
  }

  // Warm wall fixtures and baked light pools keep the route readable on low settings.
  for (const z of [-11, -5, 0, 5, 11]) {
    frame(hall.w,z,-Math.PI/2)
    const y = 4.64
    box(0,y,0.21,0.76,0.42,0.21,dark,roof)
    box(0,y,0.33,0.63,0.29,0.07,0xfff6da,neon)
    add(halo,plane,0,y,0.38,3.8,3.2,1,0xffd69a)
    frame(15.5,z)
    base.elements[9] = Math.abs(z)>flat ? -Math.sign(z)*grade : 0
    base.multiply(new T.Matrix4().makeRotationX(-Math.PI/2))
    add(halo,plane,0,0,galleryFloor(15.5,z,0)+0.021,3.7,4.7,1,0x89653c)
  }
  for (const b of [beam, wall, timber, paint, roof, pane, neon, halo]) b.emit(scene)
  for (const g of [geo, plane, reflector, bulb]) g.dispose()
  const sun = new T.DirectionalLight(0xffeacd, 2.95)
  sun.position.set(-13, 22, 7)
  fitSun(sun, hall.w, hall.d, 6.65, 1536, 1.52)
  scene.add(sun, new T.HemisphereLight(0xc6e1ff, 0xdebfa7, 1.16))
  scene.background = new T.Color(0xc8d3d8)
  scene.fog = new T.FogExp2(0xe5d9c6, 0.0065)
}
