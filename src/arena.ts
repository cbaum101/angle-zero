import * as THREE from 'three'
import { finish, fitSun } from './surface.ts'

// Rotational symmetry keeps lane timings identical. All measurements in world metres.
// Clearance along the inside and outside lanes does not depend on the art LOD.
type Cover = { x: number; z: number; w: number; d: number; h: number }
export const yard = { w: 18, d: 24 }
export const obstacles: Cover[] = [{ x: 0, z: 0, w: 5.8, d: 2.45, h: 2.55 }]
for (const side of [-1, 1]) {
  for (const end of [-1, 1]) {
    obstacles.push({
      x: side * 13.35,
      z: end * 17.4,
      w: 5.8,
      d: 2.45,
      h: 2.55,
    })
    obstacles.push({
      x: side * 14.75,
      z: end * 5.2,
      w: 1.86,
      d: 1.86,
      h: 1.96,
    })
    obstacles.push({ x: side * 9, z: end * 10, w: 2.45, d: 6, h: 2.55 })
    obstacles.push({ x: side * 2.8, z: end * 11, w: 1.62, d: 1.62, h: 1.14 })
  }
  obstacles.push({ x: side * 10.5, z: 0, w: 1.85, d: 1.85, h: 1.31 })
  obstacles.push({ x: side * 6.25, z: side * 17, w: 1.64, d: 1.64, h: 1.72 })
}

type Paint = CanvasRenderingContext2D
function surface(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c.getContext('2d')!
}
function texture(c: Paint) {
  const t = new THREE.CanvasTexture(c.canvas)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 4
  return t
}

function seedRand() {
  let n = 72516
  return () => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0
    return n / 4294967296
  }
}

// Repeatable mineral granulation, stained aggregate and formwork marks.
function weather(rand: () => number, metal = false, ground = false) {
  const c = surface(512, 512)
  c.fillStyle = metal ? '#f3f3f3' : '#dddcd8'
  c.fillRect(0, 0, 512, 512)
  for (let k = 4; k <= 512; k *= 2) {
    const b = surface(k, k),
      p = b.createImageData(k, k)
    for (let i = 0; i < p.data.length; i += 4) {
      p.data[i] = p.data[i + 1] = p.data[i + 2] = rand() * 255
      p.data[i + 3] = 255
    }
    b.putImageData(p, 0, 0)
    c.globalAlpha = (k === 512 ? 0.19 : 0.06) * (metal ? 0.34 : 1)
    c.drawImage(b.canvas, 0, 0, 512, 512)
  }
  for (let k = 0; k < 1800; k++) {
    c.globalAlpha = rand() * 0.25
    c.fillStyle = rand() < 0.5 ? '#fff' : '#4c432e'
    c.fillRect(rand() * 512, rand() * 512, rand() * 2, rand() * 2)
  }
  if (!ground) {
    c.fillStyle = '#2b2416'
    for (let i = 0; i < 210; i++) {
      c.globalAlpha = rand() * 0.09
      c.fillRect(rand() * 512, rand() * 512, rand() * 4, rand() * (metal ? 35 : 95))
    }
  }
  if (!metal) {
    c.globalAlpha = 0.3
    for (const line of [0, 256]) {
      c.fillStyle = '#443c2e'
      c.fillRect(line, 0, 1.5, 512)
      c.fillRect(0, line, 512, 1.5)
      c.fillStyle = '#fff'
      c.fillRect(line + 1.5, 0, 1, 512)
      c.fillRect(0, line + 1.5, 512, 1)
    }
    if (!ground) {
      for (let x = 32; x < 512; x += 64)
        for (let y = 32; y < 512; y += 192) {
          c.fillStyle = '#fff'
          c.fillRect(x, y + 1, 4, 4)
          c.fillStyle = '#201915'
          c.fillRect(x, y, 4, 4)
        }
    }
  }
  return texture(c)
}

// Project noise onto the upper hemisphere for a horizon without a visible seam.
function cloudTexture(rand: () => number) {
  const c = surface(1536, 768)
  const g = c.createLinearGradient(0, 0, 0, 440)
  g.addColorStop(0, '#1764ac')
  g.addColorStop(0.56, '#53aae7')
  g.addColorStop(0.87, '#d2eaf5')
  g.addColorStop(1, '#f4ede5')
  c.fillStyle = g
  c.fillRect(0, 0, 1536, 768)
  const b = surface(1536, 384)
  for (let w = 16; w <= 1024; w *= 2) {
    const a = surface(w, w / 4)
    const p = a.createImageData(w, w / 4)
    for (let i = 0; i < p.data.length; i += 4) {
      p.data[i] = p.data[i + 1] = p.data[i + 2] = rand() * 255
      p.data[i + 3] = 255
    }
    a.putImageData(p, 0, 0)
    b.globalAlpha = w === 16 ? 1 : 0.32 * Math.pow(w / 32, -0.44)
    b.drawImage(a.canvas, 0, 0, 1536, 384)
  }
  const cloud = b.getImageData(0, 0, 1536, 384)
  for (let i = 0; i < cloud.data.length; i += 4) {
    const amt = cloud.data[i] - 129
    const y = Math.floor(i / 6144),
      x = (i / 4) % 1536
    cloud.data[i] = 242 + amt * 0.42
    cloud.data[i + 1] = 248 + amt * 0.2
    cloud.data[i + 2] = 255
    cloud.data[i + 3] =
      Math.max(0, Math.min(218, amt * 7.5)) *
      Math.max(0, Math.min(1, (y - 80) / 85, (382 - y) / 45, x / 45, (1535 - x) / 45))
  }
  b.putImageData(cloud, 0, 0)
  c.drawImage(b.canvas, 0, 0)
  return texture(c)
}
// All five imported arenas share one immutable cloud atlas and sky geometry.
// Keep independent scene nodes so switching maps cannot move another sky.
let sharedSky: THREE.Texture | undefined
const sphere = new THREE.SphereGeometry(80, 48, 26)
export function atmosphere(scene: THREE.Scene, rand: () => number, yardShadow = true, shared=false) {
  const sky = new THREE.Mesh(
    sphere,
    new THREE.MeshBasicMaterial({
      map: shared ? (sharedSky ??= cloudTexture(rand)) : cloudTexture(rand),
      side: THREE.BackSide,
      fog: false,
      toneMapped: false,
      depthWrite: false,
    }),
  )
  // Centre on the eye at draw time. Clouds remain at optical infinity when strafing.
  sky.frustumCulled = false
  sky.renderOrder = 5
  sky.onBeforeRender = (_renderer, _scene, camera) => {
    sky.position.setFromMatrixPosition(camera.matrixWorld)
    sky.updateMatrixWorld()
  }
  scene.add(sky)
  scene.fog = new THREE.FogExp2(0xe0edf4, 0.0095)
  scene.background = new THREE.Color(0xd1e3ed)
  const sun = new THREE.DirectionalLight(0xffefda, 3.65)
  sun.position.set(-21, 29, 13)
  if (yardShadow) fitSun(sun, yard.w, yard.d, 7.6, 1920, 1.3)
  scene.add(sun, new THREE.HemisphereLight(0xc5deff, 0xc9bfb5, 1.54))
}

// Bake the static architecture into one indexed draw per surface class.
// Rotated local frames let every wall, container and stencil use the same code.
class Batch {
  pos: number[] = []
  normal: number[] = []
  color: number[] = []
  uv: number[] = []
  index: number[] = []
  bake(scene: THREE.Scene, mat: THREE.Material, cast = true, receive = true) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    g.setIndex(this.index)
    const mesh = new THREE.Mesh(g, mat)
    mesh.castShadow = cast
    mesh.receiveShadow = receive
    scene.add(mesh)
  }
}

function markings() {
  const c = surface(1536, 2048)
  c.scale(1536 / 26, 2048 / 38)
  c.translate(13, 19)
  for (const sign of [1, -1]) {
    c.save()
    c.rotate(sign === 1 ? 0 : Math.PI)
    c.fillStyle = '#f8f5d6aa'
    for (let i = -10; i < 11; i++) c.fillRect(i * 1.2, -0.04, 0.66, 0.07)
    for (const side of [-1, 1]) {
      c.fillRect(side * 5.35 - 0.045, -18, 0.09, 15)
      c.fillRect(side * 10.78, -17.4, 0.09, 13.5)
      for (let z = 4; z < 12; z += 0.42) c.fillRect(side * 5.58, -z, 0.18, 0.05)
    }
    c.fillRect(-10.78, -17.4, 21.65, 0.1)
    for (const dir of [-1, 1]) {
      const x = dir * 3.9
      c.fillRect(x - 0.083, -11.92, 0.166, 1.1)
      c.beginPath()
      c.moveTo(x, -10.31)
      c.lineTo(x - 0.32, -10.9)
      c.lineTo(x + 0.32, -10.9)
      c.fill()
      // Short alignment marks and load limits around the spawns.
      c.fillRect(x - 0.36, -12.14, 0.72, 0.08)
      c.fillRect(x - 0.36, -12.38, 0.72, 0.08)
      c.fillRect(x - 0.36, -12.62, 0.72, 0.08)
      c.fillRect(dir * 2.8, -17.36, 0.09, 1.92)
    }
    for (const x of [-2.81, 2.81]) {
      c.save()
      c.translate(x, -14.69)
      c.rotate(Math.PI)
      c.fillStyle = '#fdf9e3cc'
      c.fillRect(-0.04, -0.95, 0.08, 0.95)
      c.fillStyle = '#202d36'
      c.fillRect(-0.086, -0.03, 0.172, 0.07)
      c.restore()
    }
    c.fillStyle = '#d0321fdb'
    c.fillRect(-13, -2.02, 26, 0.18)
    c.fillStyle = '#fffbe6ab'
    c.fillRect(-13, -2.22, 26, 0.055)
    c.save()
    c.translate(-3.75, -13)
    c.rotate(Math.PI)
    c.font = '900 0.55px sans-serif'
    c.textAlign = 'center'
    c.fillText(sign > 0 ? '02' : '01', 0, 0)
    c.restore()
    c.fillStyle = '#ffbc37'
    for (let x = -12.6; x <= 12.6; x += 0.48) {
      c.save()
      c.translate(x, -18.9)
      c.transform(1, 0, 0.62, 1, 0, 0)
      c.fillRect(0, 0, 0.21, 0.36)
      c.restore()
    }
    c.restore()
  }
  const rng = seedRand()
  for (const dir of [-1, 1]) {
    // Forklift tracks through the lanes and two grated drains.
    for (let i = 0; i < 5; i++) {
      c.save()
      c.translate(dir * (3.4 + rng()), 0)
      c.rotate((rng() - 0.5) * 0.08)
      for (const m of [-0.6, 0.6]) {
        c.fillStyle = '#30292509'
        c.fillRect(m, -17, 0.18, 34)
        c.fillStyle = '#4636290a'
        for (let j = 0; j < 125; j++) c.fillRect(m, -16 + j * 0.25, 0.18, 0.09)
      }
      c.restore()
    }
    c.save()
    c.rotate(dir === 1 ? 0 : Math.PI)
    c.fillStyle = '#202933'
    c.fillRect(-1.25, -17.2, 2.5, 0.23)
    c.fillStyle = '#6d7270'
    for (let i = 0; i < 36; i++) c.fillRect(-1.25 + i * 0.069, -17.2, 0.035, 0.23)
    c.restore()
  }
  c.resetTransform()
  const p = c.getImageData(0, 0, 1536, 2048),
    rand = seedRand()
  for (let i = 3; i < p.data.length; i += 4)
    if (p.data[i]) p.data[i] *= rand() < 0.042 ? 0 : 0.72 + rand() * 0.3
  c.putImageData(p, 0, 0)
  // Contact darkening follows every foot even on GPUs without dynamic shadows.
  c.scale(1536 / (yard.w * 2), 2048 / (yard.d * 2))
  c.translate(yard.w, yard.d)
  for (const { x, z, w, d } of [
    ...obstacles,
    { x: -19, z: 0, w: 2, d: 48 },
    { x: 19, z: 0, w: 2, d: 48 },
    { x: 0, z: -25, w: 36, d: 2 },
    { x: 0, z: 25, w: 36, d: 2 },
  ]) {
    c.fillStyle = '#110e0d'
    for (let i = 1; i <= 22; i++) {
      const r = 0.002 * i * i
      c.globalAlpha = 0.065 - i * 0.0027
      c.beginPath()
      c.roundRect(x - w / 2 - r, z - d / 2 - r, w + 2 * r, d + 2 * r, r)
      c.fill()
    }
  }
  return texture(c)
}

export function buildArena(scene: THREE.Scene) {
  const rand = seedRand()
  atmosphere(scene, rand)
  const stone = new Batch(),
    steel = new Batch(),
    paving = new Batch(),
    distant = new Batch(),
    decal = new Batch()
  const shapes = new THREE.BoxGeometry()
  const { position, normal } = shapes.attributes
  const tint = new THREE.Color()
  const ink = 0x27343b,
    gray = 0x596268,
    white = 0xf6f6ee,
    red = 0xc62b24,
    zinc = 0xa0a4a0,
    gold = 0xffb429
  let X = 0,
    Z = 0,
    A = 1,
    B = 0
  function frame(x = 0, z = 0, a = 0) {
    X = x
    Z = z
    A = Math.cos(a)
    B = Math.sin(a)
  }
  function box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    col: number,
    b = steel,
    roll = 0,
  ) {
    const k = b.pos.length / 3
    tint.setHex(col)
    const co = Math.cos(roll),
      si = Math.sin(roll)
    for (let i = 0; i < 24; i++) {
      const px = position.getX(i) * w,
        py = position.getY(i) * h,
        pz = position.getZ(i) * d
      const ox = x + px * co - py * si,
        oy = y + px * si + py * co,
        oz = z + pz
      b.pos.push(X + ox * A - oz * B, oy, Z + oz * A + ox * B)
      const nx = normal.getX(i),
        ny = normal.getY(i),
        nz = normal.getZ(i)
      const rx = nx * co - ny * si
      b.normal.push(rx * A - nz * B, nx * si + ny * co, nz * A + rx * B)
      const ao = b === paving ? 1 : Math.min(1, 0.5 + 0.4 * Math.max(oy, 0))
      b.color.push(tint.r * ao, tint.g * ao, tint.b * ao)
      const scale = b === steel ? 0.38 : 0.16
      b.uv.push((nx ? oz : ox) * scale, (ny ? oz : oy) * scale)
    }
    for (const i of shapes.index!.array) b.index.push(k + i)
  }
  // The yard hen perches on the loading canopy, well above all firing lanes.
  // Batch the ellipsoids with the skyline so the detail adds no draw calls.
  function hen() {
    const shape = new THREE.SphereGeometry(1, 12, 8)
    const { position, uv } = shape.attributes
    const p = new THREE.Vector3()
    function plumage(
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      hex: number,
      angle = 0,
    ) {
      tint.setHex(hex)
      const start = distant.pos.length / 3
      const axis = new THREE.Vector3(0, 0, 1)
      for (let i = 0; i < position.count; i++) {
        p.fromBufferAttribute(position, i)
        p.set(p.x * w, p.y * h, p.z * d).applyAxisAngle(axis, angle)
        distant.pos.push(2.85 + x + p.x, 4.05 + y + p.y, -yard.d + 1.115 + z + p.z)
        p.fromBufferAttribute(position, i)
        p.set(p.x / w, p.y / h, p.z / d)
          .normalize()
          .applyAxisAngle(axis, angle)
        distant.normal.push(p.x, p.y, p.z)
        distant.color.push(tint.r, tint.g, tint.b)
        distant.uv.push(uv.getX(i), uv.getY(i))
      }
      for (const i of shape.index!.array) distant.index.push(start + i)
    }
    for (const side of [-1, 1]) {
      plumage(0, 0.09, side * 0.068, 0.018, 0.093, 0.016, gold)
      plumage(-0.027, 0.016, side * 0.068, 0.061, 0.016, 0.026, gold)
      plumage(0.03, 0.26, side * 0.108, 0.172, 0.096, 0.058, 0xc77337, 0.25)
      plumage(-0.195, 0.462, side * 0.079, 0.012, 0.012, 0.01, ink)
    }
    plumage(0, 0.252, 0, 0.22, 0.162, 0.139, 0xd99446)
    plumage(-0.14, 0.346, 0, 0.116, 0.162, 0.11, 0xffdd9a, 0.35)
    plumage(-0.186, 0.447, 0, 0.086, 0.088, 0.084, 0xffebb9)
    plumage(-0.281, 0.435, 0, 0.052, 0.026, 0.029, gold)
    plumage(-0.251, 0.39, 0, 0.026, 0.045, 0.024, red)
    for (let j = 0; j < 3; j++) {
      plumage(-0.217 + j * 0.035, 0.53, 0, 0.025, 0.042, 0.019, red)
      plumage(0.218 + j * 0.014, 0.41 - j * 0.039, 0, 0.048, 0.15, 0.058, ink, -0.58 - j * 0.26)
    }
    shape.dispose()
  }
  hen()
  // Signage shares one transparent atlas, including dock numbers and shipping labels.
  const atlas = surface(2048, 2048)
  function stamp(id: number, label: string, color: string, size: number, y = 201, offset = 20) {
    atlas.fillStyle = color
    atlas.font = '900 ' + size + 'px Arial, sans-serif'
    atlas.fillText(label, offset + (id % 2) * 1024, y + Math.floor(id / 2) * 256, 988)
  }
  stamp(0, 'AZ  /  FREIGHT', '#fff', 149, 177)
  stamp(2, '01   •   NOVA', '#fff', 184)
  stamp(3, '02   •   ROGUE', '#fff', 156, 189)
  stamp(4, '//  ANGLE ZERO', '#fff', 160, 183)
  stamp(5, 'RESTRICTED   /   03', '#283942', 126, 170)
  stamp(6, 'AZRU  718 596  03', '#fff', 98, 101)
  stamp(6, '22G1     MAX. WT.   30 480 KG', '#fff', 68, 215)
  stamp(7, 'CAUTION    ///    KEEP CLEAR', '#211d18', 75, 155)
  stamp(8, '01', '#fff', 261, 226, 330)
  stamp(9, '02', '#fff', 261, 226, 330)
  stamp(10, 'RELAY   /   YARD', '#fff', 150, 182)
  stamp(11, 'YARD   ▸   03', '#fff', 146, 186)
  stamp(12, 'YARD   ▸   03', '#283942', 146, 186)
  stamp(13, 'A Z R U    0 7    1 9 8', '#283942', 95, 112)
  stamp(13, 'ISO  22G1     30 480 KG', '#283942', 70, 204)
  stamp(14, 'LOADING    /    ZONE', '#fff', 113, 167)
  for (let i = 0; i < 6800; i++) atlas.clearRect(rand() * 2048, rand() * 2048, rand() * 9, rand() * 4)
  function sign(id: number, x: number, y: number, z: number, w: number, h: number) {
    const k = decal.pos.length / 3
    for (let i = 0; i < 4; i++) {
      const u = i % 2,
        v = i >> 1,
        lx = x + (u - 0.5) * w
      decal.pos.push(X + lx * A - z * B, y + (v - 0.5) * h, Z + z * A + lx * B)
      decal.normal.push(-B, 0, A)
      decal.color.push(1, 1, 1)
      decal.uv.push(((id % 2) + u) * 0.5, 1 - (Math.floor(id / 2) + 1 - v) / 8)
    }
    decal.index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2)
  }
  box(0, -0.12, 0, 2 * yard.w, 0.24, 2 * yard.d, 0xaeaead, paving)
  const paint = new THREE.Mesh(
    new THREE.PlaneGeometry(2 * yard.w, 2 * yard.d),
    new THREE.MeshLambertMaterial({
      map: markings(),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  )
  paint.rotation.x = -Math.PI / 2
  paint.position.y = 0.003
  paint.receiveShadow = true
  scene.add(paint)
  // Compact freight boxes and reinforced composite low cover.
  for (const { x, z, w, d, h } of obstacles) {
    const cargo = h > 2,
      length = Math.max(w, d),
      width = Math.min(w, d)
    const a = d > w ? Math.PI / 2 : 0
    frame(x, z, a)
    if (cargo) {
      const shell = z === 0 ? red : x * z < 0 ? 0xf1ede1 : 0x476377
      const trim = z === 0 ? 0x9c1f19 : x * z < 0 ? 0xbeb9ab : 0x354858
      box(0, h / 2, 0, length - 0.09, h - 0.14, width - 0.13, shell)
      for (let j = -9; j <= 9; j++) box(j * 0.291, h - 0.059, 0, 0.132, 0.027, width - 0.1, shell)
      for (let s = 0; s < 4; s++) {
        frame(x, z, a + (s * Math.PI) / 2)
        const panel = s % 2 ? width : length,
          half = (s % 2 ? length : width) / 2
        for (const Y of [0.09, h - 0.09]) box(0, Y, half - 0.046, panel, 0.18, 0.092, trim)
        for (const dir of [-1, 1]) {
          const u = dir * (panel / 2 - 0.069)
          box(u, h / 2, half - 0.045, 0.138, h - 0.14, 0.09, trim)
          for (const y of [0.076, h - 0.076]) {
            box(u, y, half - 0.038, 0.145, 0.152, 0.098, gray)
            box(u, y, half + 0.012, 0.067, 0.052, 0.008, ink)
          }
        }
        if (s % 2 === 0) {
          for (let i = -9; i <= 9; i++) box(i * 0.289, h / 2, half - 0.047, 0.147, h - 0.35, 0.082, shell)
          if (shell === red) sign(0, -0.46, 1.5, half + 0.003, 3.79, 1.02)
          else if (s === 0) sign(shell === 0xf1ede1 ? 12 : 11, -1.1, 1.63, half + 0.003, 2.51, 0.73)
          else {
            for (let j = 0; j < 3; j++)
              box(-1.98 + j * 0.39, 1.93, half + 0.006, 0.175, 0.68, 0.024, gold, steel, -0.44)
          }
          sign(shell === 0xf1ede1 ? 13 : 6, 1.83, 1.95, half + 0.002, 1.29, 0.41)
          box(2.1, 0.54, half - 0.01, 0.37, 0.37, 0.025, gold, steel, Math.PI / 4)
          box(2.1, 0.54, half + 0.006, 0.054, 0.197, 0.01, ink)
        } else {
          box(0, h / 2, half - 0.031, 0.052, h - 0.36, 0.064, ink)
          for (const u of [-0.84, -0.24, 0.24, 0.84]) {
            box(u, h / 2, half - 0.021, 0.05, h - 0.27, 0.06, zinc)
            for (const y of [0.31, 0.93, 1.76, 2.22]) box(u, y, half + 0.005, 0.1, 0.065, 0.05, gray)
            box(u, 0.95, half + 0.01, 0.285, 0.037, 0.043, zinc)
          }
          box(0.54, 1.795, half - 0.044, 0.46, 0.19, 0.05, gold)
          sign(7, 0.54, 1.8, half, 0.45, 0.15)
        }
      }
    } else {
      const shell = h > 1.5 ? 0x9e7551 : 0xb69668
      box(0, h * 0.5, 0, w - 0.08, h - 0.07, d - 0.08, shell)
      for (let s = 0; s < 4; s++) {
        frame(x, z, (s * Math.PI) / 2)
        const front = d / 2
        for (const Y of [0.063, h - 0.063]) box(0, Y, front - 0.04, w, 0.126, 0.08, gray)
        for (const u of [-1, 1]) {
          box(u * (w * 0.5 - 0.064), h * 0.5, front - 0.039, 0.125, h - 0.22, 0.078, gray)
          box(u * w * 0.31, h * 0.5, front - 0.034, 0.042, h - 0.22, 0.031, ink)
          if (s < 2) box(u * w * 0.31, h - 0.029, 0, 0.042, 0.05, d - 0.08, gray)
          for (const y of [0.075, h - 0.075]) box(u * (w / 2 - 0.075), y, front, 0.025, 0.025, 0.009, zinc)
        }
        for (let i = 1; i < 6; i++)
          box(0, (i * (h - 0.24)) / 6 + 0.12, front - 0.042, w - 0.23, 0.012, 0.008, 0x775137)
        if (s % 2 === 0) {
          box(0, h * 0.56, front - 0.027, 0.7, 0.23, 0.033, gold)
          sign(7, 0, h * 0.56, front - 0.004, 0.66, 0.2)
        } else {
          box(-0.17, h - 0.36, front - 0.027, 0.43, 0.18, 0.033, white)
          sign(13, -0.17, h - 0.36, front - 0.004, 0.41, 0.16)
        }
      }
    }
  }

  function railing(x: number, y: number, z: number, w: number) {
    for (let i = 0, n = Math.ceil(w / 1.6); i <= n; i++)
      box(x - w / 2 + (i * w) / n, y + 0.54, z, 0.052, 1.08, 0.052, ink)
    for (const Y of [0.15, 0.6, 1.06]) box(x, y + Y, z, w, 0.044, 0.05, Y > 1 ? gold : gray)
  }
  function lamp(x: number, y: number, z: number) {
    box(x, y + 3, z, 0.125, 6, 0.125, gray, distant)
    box(x, y + 6, z, 1.38, 0.88, 0.19, ink, distant)
    for (const u of [-0.43, 0, 0.43])
      for (const v of [-0.2, 0.2]) box(x + u, y + 6 + v, z + 0.13, 0.38, 0.36, 0.09, white, distant)
  }
  function windows(x: number, y: number, z: number, w: number) {
    box(x, y, z, w, 1.42, 0.09, ink, distant)
    const n = Math.round(w / 0.77)
    for (let i = 0; i < n; i++) {
      const u = x - w / 2 + ((i + 0.5) * w) / n
      box(u, y, z + 0.055, w / n - 0.073, 1.24, 0.042, rand() < 0.2 ? 0x465f6d : 0x688c9a, distant)
    }
    box(x, y - 0.73, z + 0.09, w + 0.16, 0.08, 0.27, zinc, distant)
    box(x, y + 0.1, z + 0.078, w, 0.039, 0.05, gray, distant)
  }
  for (let side = 0; side < 4; side++) {
    const ends = side % 2 === 0
    const span = 2 * (ends ? yard.w : yard.d)
    const sideAngle = (side * Math.PI) / 2
    const centerZ = ends ? yard.d : yard.w
    frame(Math.sin(sideAngle) * centerZ, -Math.cos(sideAngle) * centerZ, sideAngle)
    box(0, 2.53, -0.24, span + 0.48, 5.06, 0.48, 0xe7e4d8, stone)
    box(0, 0.235, 0.009, span, 0.47, 0.025, 0x828482, stone)
    box(0, 0.63, 0.009, span, 0.09, 0.026, red)
    box(0, 2.91, 0.01, span, 0.58, 0.028, red)
    box(0, 3.29, 0.01, span, 0.06, 0.028, red)
    box(0, 5.03, -0.23, span + 0.44, 0.15, 0.68, ink)
    const count = ends ? 8 : 10
    for (let i = 1; i < count; i++) {
      const x = span * (i / count - 0.5)
      if (ends && i === count / 2) continue
      box(x, 2.52, 0.028, 0.235, 5, 0.065, 0xb8b9b5, stone)
      box(x, 1.47, 0.062, 0.055, 2.94, 0.02, gray)
      box(x, 2.8, 0.064, 0.24, 0.31, 0.012, red)
      box(x, 0.4, 0.064, 0.24, 0.81, 0.012, ink)
    }
    if (ends) {
      // Colour keyed loading bays. The doors are flush with the playable boundary.
      const team = side === 0 ? 0xd14b20 : 0x236292
      box(0, 1.93, 0.06, 7.82, 3.86, 0.08, ink)
      box(0, 1.82, 0.107, 7.27, 3.64, 0.06, 0x808989)
      for (let i = 0; i < 24; i++) box(0, i * 0.15 + 0.05, 0.141, 7.27, 0.024, 0.032, gray)
      box(0, 1.58, 0.18, 7.27, 1.04, 0.085, team)
      sign(side === 0 ? 3 : 2, 0, 1.58, 0.231, 3.79, 0.99)
      box(0, 3.93, 0.37, 8.23, 0.24, 1.85, ink)
      box(0, 4.04, 1.28, 8.29, 0.11, 0.06, zinc)
      for (const u of [-1, 1]) {
        box(u * 3.72, 1.75, 0.14, 0.14, 3.5, 0.13, gold)
        for (let j = 0; j < 6; j++) box(u * 3.72, 0.3 + j * 0.52, 0.211, 0.14, 0.24, 0.018, ink)
        box(u * 8.21, 3.73, 0.102, 3.41, 2.32, 0.068, team)
        if (u === -1) sign(side === 0 ? 9 : 8, u * 8.21, 3.75, 0.142, 5.58, 1.92)
        else {
          sign(14, u * 8.21, 3.75, 0.142, 3.25, 1.07)
          for (let i = 0; i < 8; i++)
            box(u * 8.21 - 1.33 + i * 0.365, 3.25, 0.15, 0.18, 0.27, 0.025, white, steel, -0.47)
        }
        windows(u * 6.85, 6.41, -2.05, 10.97)
        lamp(u * 11.25, 5.1, -0.5)
      }
      box(0, 6.1, -4.6, 25.45, 3.12, 5, 0xabb4b7, distant)
      box(0, 7.6, -4.56, 25.75, 0.26, 5.44, ink, distant)
      railing(0, 5.1, -0.18, span - 1)
      box(0, 6.49, -1.98, 6.5, 1.92, 0.25, red)
      sign(4, 0, 6.49, -1.84, 6.31, 1.65)
      for (const u of [-9, 4.7, 8.6]) {
        box(u, 8.29, -4.01, 2.16, 1.32, 1.8, zinc, distant)
        for (let j = 0; j < 7; j++) box(u, 7.92 + j * 0.13, -3.094, 1.89, 0.07, 0.062, gray, distant)
      }
    } else {
      railing(0, 5.11, -0.22, span - 1)
      box(0, 3.85, 0.065, 4.52, 2.24, 0.056, red)
      sign(10, 0, 3.85, 0.097, 4.42, 1.24)
      for (const dir of [-1, 1]) {
        lamp(dir * 6.25, 5, -0.51)
        box(dir * 11.66, 3.85, 0.048, 3.92, 1.07, 0.05, white)
        sign(5, dir * 11.66, 3.86, 0.084, 3.92, 1)
        for (const u of [4.81, 14.25]) {
          const a = u * dir
          box(a + 0.54, 3.35, -0.42, 0.12, 6.7, 0.19, ink)
          box(a - 0.54, 3.35, -0.42, 0.12, 6.7, 0.19, ink)
          for (let j = 0; j < 7; j++) box(a, 5.2 + 0.2 * j, -0.45, 1, 0.13, 0.13, zinc)
        }
      }
      if (side === 1) {
        box(0, 4.98, -10.1, 20, 10, 8, 0xb0b8bb, distant)
        box(0, 9.91, -10.02, 20.44, 0.3, 8.45, gray, distant)
        windows(0, 8.25, -6.04, 18.9)
        for (let i = -9; i < 10; i++) box(i, 6.11, -6.04, 0.067, 2.6, 0.065, gray, distant)
      }
    }
    // Distant port skyline and roofline silhouette.
    for (let i = 0; i < 16; i++) {
      const y = 6 + rand() * 13,
        w = 2.42 + rand() * 4.4,
        x = (i - 7.5) * 4.2,
        z = -18 - rand() * 15
      box(x, y / 2, z, w, y, w, rand() < 0.6 ? 0x92a4b1 : 0xb0b4b3, distant)
      box(x, y + 0.34, z, w * 0.46, 0.68, w * 0.48, 0x8c979d, distant)
      for (let j = 6; j < y - 1; j += 1.74) {
        box(x, j, z + w / 2, w * 0.86, 0.79, 0.06, 0x506674, distant)
        box(x - w / 2, j, z, 0.06, 0.79, w * 0.86, 0x5e7780, distant)
      }
      for (let j = -2; j <= 2; j++)
        box(x + w * j * 0.17, (y + 5) / 2, z + w / 2, 0.13, y - 5, 0.08, 0x949ea3, distant)
      if (i % 3 === 0) box(x, y + 0.97, z, 0.084, 3, 0.084, 0x4a5654, distant)
    }
  }

  // Lattice cranes sit in the surrounding industrial district.
  for (const dir of [-1, 1]) {
    frame(23 * dir, 29 * dir, dir < 0 ? -0.37 : 2.75)
    const steelOrange = 0xf59e32
    for (const u of [-0.72, 0.72])
      for (const v of [-0.72, 0.72]) {
        box(u, 9.5, v, 0.12, 19, 0.12, steelOrange, distant)
        box(-7, 17 + u, v, 32, 0.127, 0.127, steelOrange, distant)
      }
    for (let i = 0; i < 20; i++) {
      box(0, i + 0.58, 0.72, 1.72, 0.075, 0.076, steelOrange, distant, i % 2 ? -0.6 : 0.6)
      box(-0.72, i + 0.58, 0, 0.08, 0.08, 1.45, steelOrange, distant)
      box(-22.25 + i * 1.6, 17, 0.72, 2.15, 0.09, 0.085, steelOrange, distant, i % 2 ? 0.733 : -0.733)
    }
    box(-1.5, 16.17, 0.1, 1.48, 1.58, 2, 0xe9e7d8, distant)
    box(-1.5, 16.4, 1.12, 1.22, 0.86, 0.032, 0x324b5a, distant)
    box(6, 16.38, 0, 4.7, 1.84, 1.84, 0x868789, distant)
    box(-7, 19.1, 0.1, 16, 0.055, 0.055, gray, distant, 0.233)
    box(3.6, 19.15, 0.1, 7.9, 0.055, 0.055, gray, distant, -0.46)
    box(-0.35, 19.23, 0.1, 0.11, 4, 0.11, steelOrange, distant, 0.19)
    box(0.35, 19.23, 0.1, 0.11, 4, 0.11, steelOrange, distant, -0.19)
    for (const m of [-0.21, 0.21]) box(-15 + m, 13.32, 0.12, 0.046, 6.2, 0.046, ink, distant)
    box(-15, 10.18, 0.13, 0.59, 0.67, 0.48, steelOrange, distant)
  }
  shapes.dispose()
  const concreteMap = weather(rand),
    alloyMap = weather(rand, true),
    yardMap = weather(rand, false, true)
  steel.bake(
    scene,
    new THREE.MeshStandardMaterial({
      ...finish(alloyMap, 0.52, 0),
      vertexColors: true,
      metalness: 0.14,
    }),
  )
  stone.bake(
    scene,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      ...finish(concreteMap, 0.87, 0.011),
    }),
  )
  paving.bake(
    scene,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      ...finish(yardMap, 0.79, 0.013),
    }),
    false,
  )
  distant.bake(scene, new THREE.MeshLambertMaterial({ vertexColors: true }), false, false)
  decal.bake(
    scene,
    new THREE.MeshLambertMaterial({
      map: texture(atlas),
      transparent: true,
      depthWrite: false,
    }),
    false,
  )
}
