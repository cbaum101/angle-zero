import { daggerKind, edgeStations } from './blades'
import { animateFinish, pulseFinish, projectFinish } from './pulse24'
import {changedPaint} from './detail19'
import {decorate,readCraft,craftRevision} from './craft'
import { balisong, KnifeMotion } from './knifeMotion'
import { primaries, pistols } from './firearms'
import { factoryFinish } from './factoryFinish'
import { kitId, kitPaint, sniperAction } from './fieldKit'
import { parts } from './issuedMesh'
// Local weapon coordinates are a side elevation in metres. +Z faces the viewer
// in the armory. The same models are posed in camera space during play.
import * as T from 'three'
import { augment } from './primary'
import { Glove, Forearm } from './gloves'
import { coating, PaintCache, abrade } from './coating'
import type { Item } from './vault'
export { gloveShowcase } from './gloves'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

type Group = T.Group
type Paint = T.MeshStandardMaterial
const pi = Math.PI,
  sin = Math.sin,
  cos = Math.cos
const clamp = (x: number) => Math.max(0, Math.min(1, x))
const smooth = (x: number) => ((x = clamp(x)), x * x * (3 - 2 * x))
const ease = (t: number, a: number, b: number) => smooth((t - a) / (b - a))
const hold = (t: number, a: number, b: number) => ease(t, 0, a) * (1 - ease(t, b, 1))
const vec = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
function node(parent?: Group, x = 0, y = 0, z = 0) {
  const g = new T.Group()
  g.position.set(x, y, z)
  parent?.add(g)
  return g
}
function paint(color: number, metalness = 0.3, roughness = 0.42, glow = 0) {
  return new T.MeshStandardMaterial({ color, metalness, roughness, emissive: color, emissiveIntensity: glow })
}
const iron = paint(0x303340, 0.55, 0.34),
  obsidian = paint(0x12111b, 0.4, 0.47),
  satin = paint(0x777e99, 0.66, 0.26),
  rim = paint(0xc6d4f5, 0.5, 0.19, 0.14),
  brass = paint(0xe8ad64, 0.51, 0.23, 0.09),
  neon = paint(0x92ecff, 0.3, 0.21, 1.5),
  leather = paint(0x171724, 0.03, 0.64)
// Neutral graphite finish keeps the silhouettes and tiny bevels legible indoors.
const graphite = paint(0x323438, 0.49, 0.47)
graphite.userData.coating = true
// Linear roughness/metalness channels. Shared by the permanent materials only.
// Fine brushed grain breaks up broad reflected panels without a shader variant per gun.
function tooling() {
  const n = 256,
    pixels = new Uint8Array(n * n * 4)
  let state = 152997
  const noise = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) >>> 24) / 255
  for (let y = 0; y < n; y++) {
    const band = noise() * 40
    for (let x = 0; x < n; x++) {
      const k = (y * n + x) * 4,
        polish = noise()
      pixels[k] = pixels[k + 3] = 255
      pixels[k + 1] = 157 + band + polish * 55 + 8 * sin(y * 0.49 + x * 0.05)
      pixels[k + 2] = 251 - polish * 20
    }
  }
  const tex = new T.DataTexture(pixels, n, n)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.magFilter = T.LinearFilter
  tex.generateMipmaps = true
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}
const brushed = tooling()
for (const mat of [graphite, iron, satin, brass]) {
  mat.roughnessMap = mat.metalnessMap = brushed
  mat.metalness = Math.min(0.89, mat.metalness + 0.15)
}
const issuedBase = graphite.clone()
issuedBase.vertexColors = true
const issuedMag = iron.clone()
issuedMag.vertexColors = true

// Read the sewn atlas once per design. Rubberized pads and shadowed leather
// have a broader highlight than the raised, pale thread. PaintCache owns disposal.
function gloveResponse(glove: Glove) {
  glove.traverse((o) => {
    if (!(o instanceof T.Mesh)) return
    const mat = o.material as Paint
    if (mat.roughnessMap || !mat.map) return
    const canvas = document.createElement('canvas')
    canvas.width = 768
    canvas.height = 256
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(mat.map.image as HTMLCanvasElement, 0, 0, 768, 256)
    const im = ctx.getImageData(0, 0, 768, 256),
      src = im.data
    for (let y = 0; y < 256; y++)
      for (let x = 0; x < 768; x++) {
        const k = (y * 768 + x) * 4
        const light = Math.max(src[k], src[k + 1], src[k + 2]) / 255
        const rib = (x + y) % 3 === 0 ? 9 : -4
        src[k + 1] = 248 - 65 * light + rib
      }
    ctx.putImageData(im, 0, 0)
    const response = new T.CanvasTexture(canvas)
    response.flipY = false
    response.anisotropy = 4
    mat.roughnessMap = response
    mat.needsUpdate = true
  })
}

const palettes = [
  [0x100f3b, 0x3826ae, 0x9d36ff, 0xf886ff, 0xd2edff],
  [0x310a1c, 0x8c0735, 0xee203b, 0xff7061, 0xffdac4],
  [0x032835, 0x006f67, 0x00d690, 0x81ffc3, 0xeaffbe],
  [0x080d48, 0x2437c9, 0x176dff, 0x4dd9ff, 0xdaffff],
]
const crystals: Paint[] = []
let galaxy: Paint
// Periodic value noise and a curl-like warp keep the polish seamless across
// bevels. Project the material in model space before batching the components.
function finishMaterial(id: number, stars = false) {
  if (stars && galaxy) return galaxy
  if (!stars && crystals[id]) return crystals[id]
  const canvas = document.createElement('canvas')
  const N = stars ? 768 : 512
  canvas.width = canvas.height = N
  const ctx = canvas.getContext('2d')!
  let seed = 37563
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const values = Float32Array.from({ length: 65536 }, rnd)
  const mix = (x: number, y: number, t: number) => x + (y - x) * t
  const noise = (u: number, v: number, s: number) => {
    const x = u * s,
      y = v * s,
      i = Math.floor(x),
      j = Math.floor(y),
      a = smooth(x - i),
      b = smooth(y - j),
      m = s - 1
    const r = (i & m) * 256,
      h = ((i + 1) & m) * 256,
      k = j & m,
      l = (j + 1) & m
    return mix(mix(values[r + k], values[h + k], a), mix(values[r + l], values[h + l], a), b)
  }
  const im = ctx.createImageData(N, N),
    px = im.data,
    p = palettes[id]
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const u = x / N,
        v = y / N
      const n =
        noise(u, v, 8) * 0.15 + noise(u, v, 16) * 0.056 + noise(u, v, 32) * 0.024 + noise(u, v, 64) * 0.01
      const a = u + n * 0.55,
        b = v + n * (stars ? 1 : 0.38)
      const cloud = noise(a, b, 4) * 0.62 + noise(a, b, 8) * 0.28 + noise(a, b, 32) * 0.1
      const waves = sin(2 * pi * (a * 2 + b * 3 + cloud * 2))
      const line = Math.pow(Math.max(waves, 0), 18)
      const density = stars
        ? Math.abs(cloud - 0.5) * 2.7 + line * 0.21 + noise(a, b, 128) * 0.1 - 0.14
        : 0.5 + 0.22 * waves + 0.24 * line + (cloud - 0.5) * 1.12 + 0.07 * sin(28 * pi * (b + cloud))
      const t = clamp(density + 0.048 * rnd()) * 3.999,
        i = t | 0,
        offset = (x + N * y) * 4
      for (let j = 0; j < 3; j++) {
        const shift = 16 - 8 * j
        px[offset + j] = mix((p[i] >> shift) & 255, (p[i + 1] >> shift) & 255, t - i)
      }
      px[offset + 3] = 255
    }
  ctx.putImageData(im, 0, 0)
  if (stars)
    for (let i = 0; i < 2400; i++) {
      const x = rnd() * N,
        y = rnd() * N,
        r = 0.22 + Math.pow(rnd(), 8) * 1.6
      ctx.fillStyle = i % 3 ? '#ffffffd0' : '#71fbffff'
      ctx.beginPath()
      ctx.arc(x, y, r, 0, pi * 2)
      ctx.fill()
      if (i % 60 === 0) {
        ctx.fillRect(x - 0.6, y - 7, 1.2, 14)
        ctx.fillRect(x - 5, y - 0.6, 10, 1.2)
      }
    }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.anisotropy = 4
  const mat = new T.MeshPhysicalMaterial({
    map,
    metalness: stars ? 0.43 : 0.8,
    clearcoat: stars ? 0 : 0.92,
    clearcoatRoughness: 0.09,
    roughnessMap: brushed,
    envMapIntensity: stars ? 1 : 1.85,
    roughness: stars ? 0.36 : 0.125,
    emissiveMap: map,
    emissive: 0xffffff,
    emissiveIntensity: stars ? 0.42 : 0.28,
  })
  if (stars) galaxy = mat
  else crystals[id] = mat
  return mat
}
// A finite cache for each view keeps gallery browsing independent of the
// currently drawn knife. The base crystal maps and mesh topology stay shared.
const bladePaints = { live: new PaintCache(2), studio: new PaintCache(1), card: new PaintCache(1) }
type BladeView = keyof typeof bladePaints
const gilt = paint(0xffb536, 0.77, 0.21, 0.16)
const aurum = paint(0xffdf8c, 0.64, 0.17, 0.19)
function bladePrint(base: Paint, item: Item, view: BladeView) {
  const { id, wear, seed, souvenir, exclusive } = item
  return bladePaints[view].get([id, wear, seed, souvenir, exclusive].join('/'), () => {
    const surface = document.createElement('canvas'),
      n = 512
    surface.width = surface.height = n
    const ctx = surface.getContext('2d')!
    const source = base.map!.image as HTMLCanvasElement
    const offsetX = (seed * 241 + 17) % n,
      offsetY = (seed * 139 + 91) % n
    for (const dx of [0, -n])
      for (const dy of [0, -n]) ctx.drawImage(source, dx + offsetX, dy + offsetY, n, n)
    // Layer a set of continuous etched paths over the polish. All curves
    // join with matching tangent and height at the edges of the texture.
    const phase = 2 * pi * (seed / 1000)
    const tint = ['#ffaadd', '#ffc354', '#8feaff', '#befaff'][id % 4]
    ctx.lineJoin = 'round'
    for (let y = -1; y < 6; y++) {
      for (const k of [0, 1, 2]) {
        ctx.beginPath()
        for (let x = -4; x <= n + 4; x += 4) {
          const t = (2 * pi * x) / n
          const v =
            (y * n) / 4 + 31 * sin(t + phase) + 16 * sin(3 * t + 2 * phase) + k * (9 + 4 * sin(t - phase))
          ctx.lineTo(x, v)
        }
        ctx.globalAlpha = k === 1 ? 0.61 : 0.47
        ctx.strokeStyle = k === 0 ? '#0a1126' : souvenir ? '#ffe08c' : tint
        ctx.lineWidth = k === 0 ? 12 : k === 1 ? 5 : 2
        ctx.stroke()
      }
    }
    ctx.globalAlpha = 1
    if (souvenir) {
      // Gilt compass roses on souvenir blades. The exclusive version carries
      // a dark celestial field, additional stars and a double halo.
      if (exclusive) {
        ctx.fillStyle = '#230a56a0'
        ctx.fillRect(0, 0, n, n)
        for (let i = 0; i < 135; i++) {
          const x = (i * 137 + seed) % 512,
            y = (i * i * 19 + seed * 3) % 512
          ctx.fillStyle = i % 3 ? '#b8eaff' : '#ffc983'
          ctx.fillRect(x, y, 2, 2)
        }
      }
      for (let y = 64; y < n; y += 128)
        for (let x = 64; x < n; x += 128) {
          ctx.save()
          ctx.translate(x, y)
          ctx.strokeStyle = '#ffcc63'
          ctx.fillStyle = '#09153a'
          ctx.beginPath()
          ctx.arc(0, 0, 24, 0, 2 * pi)
          ctx.fill()
          ctx.lineWidth = 4
          ctx.stroke()
          if (exclusive) {
            ctx.beginPath()
            ctx.arc(0, 0, 34, 0, 2 * pi)
            ctx.lineWidth = 2
            ctx.stroke()
          }
          ctx.fillStyle = '#ffea9a'
          ctx.beginPath()
          for (let j = 0; j < 8; j++) {
            const r = j % 2 ? 7 : j % 4 ? 39 : 28
            ctx.lineTo(cos((j * pi) / 4) * r, sin((j * pi) / 4) * r)
          }
          ctx.closePath()
          ctx.fill()
          ctx.restore()
        }
    }
    abrade(ctx, wear, seed)
    const map = new T.CanvasTexture(surface)
    map.colorSpace = T.SRGBColorSpace
    map.wrapS = map.wrapT = T.RepeatWrapping
    map.anisotropy = 4
    const mat = new T.MeshPhysicalMaterial({
      map,
      clearcoat: 0.95 - 0.08 * wear,
      clearcoatRoughness: 0.08 + 0.035 * wear,
      emissiveMap: map,
      emissive: 0xffffff,
      emissiveIntensity: 0.36 - 0.07 * wear,
      envMapIntensity: 1.89,
      roughness: 0.105 + 0.065 * wear,
      metalness: 0.74 - 0.045 * wear,
    })
    mat.userData.blade = true
    return mat
  })
}
function finishBlade(model: Group, kind: number, finish: number, view: BladeView, item?: Item) {
  const active = item?.id === 12 + kind * 4 + finish ? item : undefined
  const base = finishMaterial(finish)
  const print = active ? bladePrint(base, active, view) : base
  model.traverse((part) => {
    if (!(part instanceof T.Mesh)) return
    const m = part.material
    if (m === base || m.userData.blade) part.material = print
    if (m === rim || m === aurum) part.material = active?.souvenir ? aurum : rim
    if (m === satin || m === gilt) part.material = active?.souvenir ? gilt : satin
  })
}
function piece(g: Group, m: Paint, geo: T.BufferGeometry, x: number, y: number, z: number, rz = 0) {
  const part = new T.Mesh(geo, m)
  part.position.set(x, y, z)
  part.rotation.z = rz
  g.add(part)
  return part
}
function box(
  g: Group,
  m: Paint,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  r = 0.0015,
  angle = 0,
) {
  return piece(g, m, r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d), x, y, z, angle)
}
function rod(
  g: Group,
  m: Paint,
  x: number,
  y: number,
  z: number,
  len: number,
  r: number,
  axis = 'x',
  top = r,
) {
  const o = piece(g, m, new T.CylinderGeometry(top, r, len, 16), x, y, z)
  if (axis === 'x') o.rotation.z = pi / 2
  if (axis === 'z') o.rotation.x = pi / 2
  return o
}
function ring(g: Group, m: Paint, x: number, y: number, z: number, r: number, t: number) {
  return piece(g, m, new T.TorusGeometry(r, t, 8, 32), x, y, z)
}
function profile(g: Group, m: Paint, pts: number[], d: number, z = 0, b = 0.001) {
  const shape = new T.Shape()
  shape.moveTo(pts[0], pts[1])
  for (let i = 2; i < pts.length; i += 2) shape.lineTo(pts[i], pts[i + 1])
  shape.closePath()
  return piece(
    g,
    m,
    new T.ExtrudeGeometry(shape, {
      depth: d,
      bevelEnabled: b > 0,
      bevelThickness: b,
      bevelSize: b,
      bevelSegments: 1,
    }),
    0,
    0,
    z - d / 2,
  )
}
function batch(g: Group) {
  const mats = new Map<Paint, T.BufferGeometry[]>()
  for (const o of [...g.children]) {
    if (!(o instanceof T.Mesh)) continue
    o.updateMatrix()
    const geom: T.BufferGeometry = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry).applyMatrix4(
      o.matrix,
    )
    const m = o.material
    if (m.map || m === graphite) {
      const pos = geom.attributes.position,
        uv = geom.attributes.uv,
        k = m === graphite ? 4.7 : 7.8
      for (let i = 0; i < pos.count; i++)
        uv.setXY(i, (pos.getX(i) + 0.36 * pos.getZ(i)) * k, (pos.getY(i) + 0.87 * pos.getZ(i)) * k)
    }
    if (!mats.has(m)) mats.set(m, [])
    mats.get(m)!.push(geom)
    g.remove(o)
  }
  for (const [m, geos] of mats) g.add(new T.Mesh(mergeGeometries(geos), m))
  return g
}
function bolts(g: Group, x: number, y: number, z: number, r = 0.0035) {
  rod(g, satin, x, y, 0, z * 2, r, 'z')
  for (const s of [-1, 1]) box(g, obsidian, x, y, s * (z + 0.00025), r * 1.35, r * 0.42, 0.0006, 0, 0.6)
}
function gun(pistol: boolean, primary = 0, id = '') {
  const g = node(),
    mag = node(g),
    slide = node(g)
  if (!pistol && primary) {
    augment(g, primary, mag, slide, graphite)
    if (primary === 1) {
      // A low-profile sight bridge sits forward of the Sentinel's rear aperture.
      const bridge = node(g)
      profile(
        bridge,
        iron,
        [
          -0.159, 0.081, -0.121, 0.127, -0.011, 0.127, -0.011, 0.083, -0.027, 0.083, -0.032, 0.113, -0.115,
          0.113, -0.14, 0.081,
        ],
        0.032,
      )
      for (const x of [-0.146, -0.023]) bolts(bridge, x, 0.087, 0.017)
      box(bridge, obsidian, -0.081, 0.128, 0, 0.101, 0.004, 0.015)
      batch(bridge)
    }
    return { model: g, mag, slide, blade: undefined, handle: undefined }
  }
  // Textured grip panels and metal trigger guard.
  box(g, obsidian, 0.034, -0.054, 0, 0.049, 0.115, 0.036, 0.006, 0.21)
  box(g, graphite, 0.033, -0.061, 0, 0.044, 0.086, 0.037, 0.005, 0.21)
  box(g, iron, 0.044, -0.108, 0, 0.055, 0.012, 0.041, 0.002, 0.09)
  box(g, iron, -0.012, -0.035, 0, 0.051, 0.007, 0.018, 0.002)
  box(g, iron, -0.036, -0.013, 0, 0.007, 0.046, 0.018, 0.001, -0.1)
  box(g, satin, -0.009, -0.012, 0, 0.008, 0.027, 0.01, 0.002, 0.32)
  for (let i = 0; i < 7; i++)
    box(g, obsidian, 0.03 + 0.002 * i, -0.035 - 0.009 * i, 0, 0.029, 0.003, 0.038, 0.001, 0.22)
  bolts(g, 0.043, -0.099, 0.02)
  if (pistol) {
    box(g, iron, -0.022, 0.006, 0, 0.144, 0.026, 0.036, 0.005)
    box(slide, graphite, -0.021, 0.031, 0, 0.177, 0.04, 0.037, 0.007)
    box(slide, iron, -0.021, 0.049, 0, 0.168, 0.008, 0.024, 0.002)
    box(slide, satin, -0.018, 0.047, 0, 0.038, 0.013, 0.028, 0.003)
    box(slide, obsidian, 0.053, 0.054, 0, 0.018, 0.014, 0.029)
    box(slide, obsidian, -0.099, 0.058, 0, 0.008, 0.012, 0.005)
    for (const s of [-1, 1]) box(slide, neon, 0.062, 0.057, s * 0.01, 0.002, 0.003, 0.003)
    box(slide, neon, -0.095, 0.06, 0, 0.002, 0.004, 0.004)
    for (let j = 0; j < 7; j++) box(slide, iron, 0.06 - j * 0.005, 0.03, 0, 0.002, 0.031, 0.039, 0.0006, 0.28)
    if (id !== 'pist_223') {
      // Compact ROGUE slide and muzzle, shared palm contacts and ballistics.
      rod(g, iron, -0.111, 0.033, 0, 0.012, 0.011)
      rod(g, obsidian, -0.117, 0.033, 0, 0.002, 0.007)
      box(g, obsidian, -0.072, -0.01, 0, 0.056, 0.01, 0.034, 0.003)
      for (let i = 0; i < 3; i++) box(g, iron, -0.091 + i * 0.016, -0.014, 0, 0.009, 0.005, 0.035, 0.001)
    } else {
      rod(g, satin, -0.119, 0.033, 0, 0.023, 0.013)
      rod(g, obsidian, -0.208, 0.033, 0, 0.171, 0.02)
      rod(g, graphite, -0.206, 0.033, 0, 0.108, 0.0204)
      for (let j = 0; j < 6; j++) rod(g, iron, -0.286 + j * 0.004, 0.033, 0, 0.002, 0.0208)
      for (const x of [-0.263, -0.149]) rod(g, brass, x, 0.033, 0, 0.003, 0.0209)
    }
    if (id === 'pist_deagle' || id === 'pist_revolver' || id === 'pist_tec9') {
      const reach = id === 'pist_tec9' ? 0.145 : 0.115
      rod(g, iron, -0.102 - reach / 2, 0.034, 0, reach, 0.018)
      box(g, graphite, -0.102 - reach / 2, 0.048, 0, reach, 0.016, 0.025, 0.003)
      box(g, obsidian, -0.095 - reach, 0.059, 0, 0.011, 0.009, 0.004)
      if (id === 'pist_revolver') {
        rod(g, satin, -0.026, 0.025, 0, 0.062, 0.031)
        for (let i = 0; i < 8; i++)
          rod(g, iron, -0.029, 0.025 + 0.028 * cos((i * pi) / 4), 0.028 * sin((i * pi) / 4), 0.045, 0.004)
      }
      if (id === 'pist_tec9')
        for (let i = 0; i < 6; i++) rod(g, obsidian, -0.125 - 0.019 * i, 0.033, 0, 0.04, 0.006, 'z')
    }
    box(mag, obsidian, 0.047, -0.118, 0, 0.053, 0.012, 0.04, 0.004, 0.09)
    box(mag, iron, 0.042, -0.072, 0, 0.025, 0.088, 0.026, 0.001, 0.21)
    for (let i = 0; i < 4; i++)
      box(slide, iron, -0.09 + i * 0.008, 0.037, 0, 0.004, 0.016, 0.039, 0.001, 0.32)
    box(slide, brass, 0.003, 0.017, 0, 0.038, 0.002, 0.038, 0.0004)
    box(slide, iron, 0.063, 0.031, 0, 0.011, 0.034, 0.037, 0.003)
    bolts(g, 0.011, 0.006, 0.019)
  } else {
    // Skeleton stock, curved magazine, ribbed fore-end and machined receiver.
    profile(g, iron, [0.06, 0.062, 0.33, 0.045, 0.34, -0.012, 0.307, -0.005, 0.24, 0.018, 0.055, 0.022], 0.04)
    box(g, obsidian, 0.271, 0.047, 0, 0.124, 0.028, 0.047, 0.006, -0.056)
    box(g, leather, 0.34, -0.015, 0, 0.027, 0.15, 0.051, 0.006, 0.08)
    box(g, graphite, 0.22, -0.031, 0, 0.237, 0.03, 0.028, 0.003, -0.24)
    box(g, iron, 0.108, 0.003, 0, 0.046, 0.077, 0.043, 0.004)
    if (id.startsWith('mach_')) {
      box(mag, leather, -0.105, -0.075, 0, 0.128, 0.135, 0.149, 0.012)
      box(mag, graphite, -0.105, -0.025, 0, 0.131, 0.029, 0.152, 0.005)
      for (let i = 0; i < 9; i++) {
        rod(mag, brass, -0.075, 0.052 - 0.001 * i * i, 0.029 + i * 0.008, 0.071, 0.005)
        rod(mag, iron, -0.064, 0.052 - 0.001 * i * i, 0.029 + i * 0.008, 0.021, 0.0055)
      }
      box(g, iron, -0.028, 0.07, 0, 0.284, 0.035, 0.084, 0.01)
      rod(g, iron, -0.52, 0.031, 0, id === 'mach_m249' ? 0.37 : 0.25, 0.016)
    } else if (id.startsWith('shot_')) {
      const length = id === 'shot_sawedoff' ? 0.44 : id === 'shot_mag7' ? 0.37 : 0.66
      rod(g, iron, -length / 2, 0.038, 0, length, 0.023)
      rod(g, obsidian, -length, 0.038, 0, 0.001, 0.015)
      rod(g, satin, -length / 2, -0.002, 0, length - 0.06, 0.015)
      box(mag, graphite, -0.269, -0.003, 0, 0.176, 0.05, 0.058, 0.012)
      for (let i = 0; i < 11; i++) box(mag, iron, -0.19 - i * 0.015, -0.003, 0, 0.006, 0.053, 0.061, 0.009)
      box(g, iron, -0.245, 0.039, 0, 0.19, 0.046, 0.046, 0.01)
      box(g, brass, -length + 0.016, 0.063, 0, 0.01, 0.006, 0.006)
    } else if (id.startsWith('smg_')) {
      if (id === 'smg_bizon') rod(mag, graphite, -0.194, -0.023, 0, 0.282, 0.033)
      else if (id === 'smg_p90') box(mag, satin, -0.044, 0.092, 0, 0.283, 0.016, 0.052, 0.005)
      else {
        box(mag, iron, -0.074, -0.081, 0, 0.041, 0.177, 0.034, 0.005, -0.095)
        box(mag, graphite, -0.082, -0.17, 0, 0.045, 0.014, 0.037, 0.003)
      }
      const length = id === 'smg_mp5sd' ? 0.45 : id === 'smg_mac10' ? 0.21 : id === 'smg_mp9' ? 0.26 : 0.32
      box(g, graphite, -0.173, 0.036, 0, 0.061, 0.07, 0.054, 0.009)
      rod(g, iron, -length / 2, 0.033, 0, length, id === 'smg_mp5sd' ? 0.024 : 0.016)
      for (let i = 0; i < 4; i++)
        rod(g, obsidian, -length + 0.004 + i * 0.008, 0.033, 0, 0.004, id === 'smg_mp5sd' ? 0.025 : 0.017)
      ring(g, iron, -0.183, 0.087, 0, 0.017, 0.003).rotation.y = pi / 2
    } else {
      profile(
        mag,
        iron,
        [
          -0.111, 0.012, -0.04, 0.012, -0.045, -0.09, -0.067, -0.158, -0.102, -0.213, -0.179, -0.184, -0.138,
          -0.124, -0.119, -0.07,
        ],
        0.043,
      )
      profile(
        mag,
        graphite,
        [
          -0.105, -0.037, -0.05, -0.037, -0.054, -0.09, -0.077, -0.155, -0.105, -0.2, -0.164, -0.18, -0.131,
          -0.126, -0.112, -0.07,
        ],
        0.044,
      )
      for (let i = 0; i < 4; i++) {
        box(mag, obsidian, -0.062 - i * 0.012, -0.078, 0, 0.004, 0.081, 0.048, 0.001, -0.15)
        box(mag, obsidian, -0.085 - i * 0.012, -0.15, 0, 0.004, 0.079, 0.048, 0.001, -0.46)
      }
      box(mag, iron, -0.14, -0.199, 0, 0.089, 0.016, 0.05, 0.003, -0.36)
    }
    box(g, iron, -0.029, 0.02, 0, 0.254, 0.053, 0.054, 0.005)
    box(g, graphite, -0.033, 0.025, 0, 0.23, 0.051, 0.056, 0.005)
    box(g, obsidian, -0.08, -0.012, 0, 0.092, 0.021, 0.056, 0.002)
    box(g, graphite, -0.035, 0.057, 0, 0.248, 0.052, 0.053, 0.012)
    box(g, iron, -0.031, 0.082, 0, 0.226, 0.008, 0.036)
    for (let j = 0; j < 17; j++) box(g, obsidian, 0.073 - j * 0.012, 0.087, 0, 0.007, 0.008, 0.042, 0.0008)
    box(g, iron, 0.027, 0.093, 0, 0.043, 0.015, 0.038, 0.002)
    for (const s of [-1, 1]) {
      box(g, iron, 0.042, 0.103, s * 0.014, 0.013, 0.021, 0.01, 0.002)
      box(g, neon, 0.049, 0.109, s * 0.014, 0.002, 0.003, 0.005)
    }
    for (const x of [0.079, 0.045, -0.095, -0.135]) bolts(g, x, 0.019, 0.03)
    box(g, iron, -0.063, 0.047, 0, 0.116, 0.019, 0.058, 0.003)
    box(slide, satin, -0.086, 0.047, 0, 0.065, 0.016, 0.059, 0.002)
    rod(slide, iron, -0.053, 0.047, -0.043, 0.035, 0.008, 'z')
    for (let i = 0; i < 4; i++) box(g, iron, -0.11 + 0.012 * i, 0.011, 0, 0.005, 0.012, 0.057, 0.0006, 0.42)
    for (let i = 0; i < 3; i++)
      box(g, i === 0 ? brass : rim, 0.061 - 0.007 * i, 0.033, 0, 0.003, 0.01, 0.057, 0.0003, 0.36)
    for (let i = 0; i < 4; i++)
      box(g, iron, 0.122 + i * 0.031, -0.004 - i * 0.0075, 0, 0.024, 0.011, 0.03, 0.001, -0.24)
    box(g, brass, -0.071, 0.002, 0, 0.115, 0.002, 0.056, 0.0006)
    if (!id.startsWith('smg_') && !id.startsWith('shot_')) {
      box(g, iron, -0.259, 0.037, 0, 0.21, 0.068, 0.046, 0.007)
      box(g, graphite, -0.256, 0.03, 0, 0.185, 0.06, 0.059, 0.008)
      rod(g, iron, -0.292, 0.069, 0, 0.295, 0.017)
      for (let i = 0; i < 9; i++) {
        box(g, obsidian, -0.176 - i * 0.019, 0.044, 0, 0.012, 0.01, 0.06, 0.003)
        box(g, obsidian, -0.176 - i * 0.019, 0.006, 0, 0.007, 0.021, 0.06, 0.002)
      }
      for (const x of [-0.153, -0.354]) box(g, iron, x, 0.034, 0, 0.018, 0.082, 0.062, 0.006)
      rod(g, obsidian, -0.445, 0.031, 0, 0.2, 0.014)
      rod(g, iron, -0.421, 0.031, 0, 0.043, 0.021)
      rod(g, satin, -0.508, 0.031, 0, 0.009, 0.017)
      rod(g, iron, -0.546, 0.031, 0, 0.065, 0.019)
      for (let i = 0; i < 4; i++) rod(g, obsidian, -0.535 - i * 0.011, 0.031, 0, 0.006, 0.0195)
      profile(g, iron, [-0.487, 0.034, -0.449, 0.034, -0.47, 0.103, -0.485, 0.103], 0.02)
      ring(g, iron, -0.478, 0.112, 0, 0.012, 0.003).rotation.y = pi / 2
      box(g, neon, -0.478, 0.11, 0, 0.004, 0.009, 0.003)
    }
  }
  return { model: batch(g), mag: batch(mag), slide: batch(slide), blade: undefined, handle: undefined }
}
// Faceted cross sections reflect light at distinct angles on a wrist roll.
// Stations run from tip to heel and specify the spine and cutting edge heights.
function grind(g: Group, m: Paint, stations: number[][]) {
  const lines = stations.map(([x, top, bottom]) => {
    const h = top - bottom,
      d = Math.min(0.005, h * 0.13)
    return [
      [x, top, d * 0.5],
      [x, top - h * 0.12, d],
      [x, bottom + h * 0.36, d],
      [x, bottom + h * 0.065, d * 0.37],
      [x, bottom, 0],
    ]
  })
  for (let band = 0; band < 4; band++) {
    const coords: number[] = []
    for (const s of [-1, 1])
      for (let i = 1; i < lines.length; i++) {
        const a = lines[i - 1][band],
          b = lines[i][band],
          c = lines[i][band + 1],
          d = lines[i - 1][band + 1]
        for (const [x, y, z] of s > 0 ? [a, d, b, b, d, c] : [a, b, d, b, c, d]) coords.push(x, y, z * s)
      }
    if (!band)
      for (let i = 1; i < lines.length; i++) {
        const a = lines[i - 1][0],
          b = lines[i][0]
        coords.push(...a, ...b, b[0], b[1], -b[2], ...a, b[0], b[1], -b[2], a[0], a[1], -a[2])
      }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(coords, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array((coords.length * 2) / 3), 2))
    geo.computeVertexNormals()
    piece(g, band === 3 ? rim : m, geo, 0, 0, 0)
  }
}
function knife(id: number, finish: number) {
  const g = node(),
    blade = node(g),
    handle = node(g),
    gem = finishMaterial(finish)
  if (id === 0) {
    grind(blade, gem, [
      [-0.235, 0.008, 0.008],
      [-0.192, 0.018, -0.009],
      [-0.17, 0.023, -0.014],
      [-0.14, 0.025, -0.018],
      [-0.118, 0.031, -0.021],
      [-0.042, 0.031, -0.023],
      [-0.024, 0.031, -0.018],
      [0.001, 0.031, -0.018],
    ])
    for (let i = 0; i < 9; i++)
      box(blade, iron, -0.046 - i * 0.008, 0.029, 0, 0.003, 0.008, 0.009, 0.0004, 0.4)
    for (const s of [-1, 1]) {
      profile(
        blade,
        iron,
        [-0.181, 0.01, -0.053, 0.015, -0.039, 0.011, -0.055, 0.007, -0.174, 0.004],
        0.0005,
        0.0051 * s,
        0.0003,
      )
      box(blade, satin, -0.112, 0.009, s * 0.0057, 0.112, 0.001, 0.0003, 0, 0.024)
      box(blade, brass, -0.02, 0.01, s * 0.0055, 0.002, 0.018, 0.0005, 0, -0.22)
    }
    // Oval wire-cutter recess on the custom M9-style blade.
    for (const sign of [-1, 1]) {
      const inset = new T.Mesh(new T.CircleGeometry(1, 24), obsidian)
      inset.position.set(-0.153, 0.001, sign * 0.0056)
      inset.scale.set(0.012, 0.004, 1)
      inset.rotation.y = sign === 1 ? 0 : Math.PI
      blade.add(inset)
    }
    box(g, iron, 0.003, -0.002, 0, 0.012, 0.083, 0.034, 0.003)
    ring(g, satin, 0.003, 0.055, 0, 0.018, 0.005)
    box(g, brass, 0.013, 0, 0, 0.008, 0.046, 0.032)
    box(g, leather, 0.09, 0, 0, 0.153, 0.041, 0.037, 0.009)
    for (let i = 0; i < 10; i++) box(g, iron, 0.027 + 0.014 * i, 0, 0, 0.009, 0.044, 0.039, 0.004)
    box(g, brass, 0.157, 0, 0, 0.006, 0.044, 0.039, 0.003)
    box(g, iron, 0.169, 0, 0, 0.018, 0.046, 0.041, 0.004)
    bolts(g, 0.169, 0.002, 0.021, 0.005)
  } else if (id === 1) {
    const stations: number[][] = []
    // Smooth hook, built from two circular arcs with different radii.
    for (let i = 0; i <= 20; i++) {
      const t = i / 20,
        x = 1 - t
      stations.push([
        -0.133 * x,
        -0.107 + 0.141 * Math.sqrt(1 - x * x),
        -0.107 + 0.095 * (1 - Math.pow(x, 2)),
      ])
    }
    grind(blade, gem, stations)
    profile(
      g,
      iron,
      [
        -0.01, 0.035, 0.044, 0.039, 0.09, 0.027, 0.13, 0.009, 0.121, -0.024, 0.108, -0.016, 0.055, -0.004,
        0.027, -0.015, 0.009, -0.006, -0.011, -0.035,
      ],
      0.029,
    )
    for (let i = 0; i < 4; i++) {
      box(g, obsidian, 0.015 + i * 0.028, 0.012 - i * i * 0.0019, 0, 0.027, 0.047, 0.036, 0.008, -0.1 * i)
      box(g, satin, 0.011 + i * 0.028, 0.032 - i * i * 0.0019, 0, 0.015, 0.003, 0.032, 0.001, -0.1 * i)
    }
    ring(g, iron, 0.146, -0.019, 0, 0.024, 0.009)
    ring(g, gem, 0.146, -0.019, 0, 0.031, 0.003)
    for (const s of [-1, 1]) ring(g, brass, 0.146, -0.019, 0.009 * s, 0.024, 0.0016)
    bolts(g, 0.001, 0.012, 0.019, 0.005)
    bolts(g, 0.112, -0.004, 0.019, 0.004)
  } else if (id === 2) {
    balisong(g, blade, handle, gem)
    return { model: g, blade, handle, mag: undefined, slide: undefined }
  } else {
    grind(blade,gem,edgeStations(id))
    const folding = [3,6,9,10].includes(id)
    const wrap = id === 7
    const hook = id === 11
    const h = id === 10 ? .014 : id === 5 ? .025 : .020
    const stock = hook ? satin : wrap ? leather : [4,9,13].includes(id) ? brass : obsidian
    const len = hook ? .135 : .163
    // A milled liner, separately finished scales, pins and spine.
    box(g,iron,len*.5,0,0,len,h*2.18,.028,.005)
    for(const sign of [-1,1]) {
      box(g,stock,len*.5,0,sign*.014,len-.007,h*2,.009,.004)
      if(!wrap) {
        box(g,gem,.073,-h*.61,sign*.019,.091,.003,.001,.0004)
        for(let i=0;i<(folding?3:6);i++)
          box(g,iron,.047+i*.012,.002,sign*.0185,.004,h,.002,.0007,-.32)
      }
    }
    if (wrap) for(let i=0;i<14;i++){
      const x=.019+.009*i
      box(g,i%2?leather:iron,x,0,0,.008,.046,.044,.003,(i%2?1:-1)*.14)
    }
    if (folding) {
      bolts(g,.012,0,.023,.011)
      rod(blade,brass,-.019,.007,0,.025,.004,'z')
      box(g,satin,.11,.006,-.022,.067,.008,.004,.001)
    } else {
      box(g,iron,.006,0,0,.012,id===daggerKind?.083:.058,.036,.004)
      box(g,satin,.014,0,0,.005,.047,.034,.002)
    }
    if(hook) {
      ring(g,satin,.149,-.01,0,.024,.008)
      ring(g,gem,.149,-.01,0,.031,.002)
    }
    if(id===5 || id===11) for(let j=0;j<6;j++)
      box(blade,iron,-.025-j*.007,id===5?.029:.025,0,.003,.006,.009,.0006,.29)
    if(id===10) box(g,brass,.01,0,0,.006,.064,.024,.002)
    bolts(g,len-.016,0,.020,.004)
    if(!folding)bolts(g,.028,0,.020,.004)

  }
  return { model: batch(g), blade: batch(blade), handle: batch(handle), mag: undefined, slide: undefined }
}
// Tune the factory receiver and moving parts without changing the shader,
// mesh count or texture bindings. Keep imported normal/ORM values intact.
// One set per kit serves both the Arsenal and every in-game copy.
const hardware = new Map<number, Map<string, Paint>>()
const optic = satin.clone()
optic.color.setHex(0x163845)
optic.roughness = .12
optic.metalness = .36
optic.envMapIntensity = 1.5
function issuedFinish(kit: number, part: string) {
  if (part === 'glass') return optic
  let stock = hardware.get(kit)
  if (!stock) {
    const base = kitPaint(kit)
    if (!base.roughnessMap) {
      const polymer = kit === 8 || kit === 1 || kit === 9
      base.roughness = polymer ? .56 : .425
      base.metalness = polymer ? .16 : .41
    }
    base.envMapIntensity = 1.08
    stock = new Map([['body', base]])
    hardware.set(kit, stock)
  }
  const cached = stock.get(part)
  if (cached) return cached
  const mat = stock.get('body')!.clone()
  const action = part === 'bolt' || part === 'slide' || part === 'trigger' || part === 'release'
  const magazine = part === 'mag'
  // Bluing on the moving steel, darker phosphate on the magazine and
  // a low-gloss sight housing. Preserve the factory UV set and color map.
  mat.color.multiplyScalar(action ? 1.11 : magazine ? .82 : .92)
  mat.envMapIntensity = action ? 1.28 : magazine ? .95 : .8
  if (!mat.roughnessMap) {
    mat.roughness = action ? .31 : magazine ? .46 : .54
    mat.metalness = action ? .68 : magazine ? .39 : .26
  }
  stock.set(part, mat)
  return mat
}
function issuedGun(id: string) {
  const model = node(),
    mag = node(model),
    slide = node(model)
  const bounds = new T.Box3()
  for (const part of parts(id)) {
    const kit = kitId(id)
    model.userData.kit = kit
    const steel = kit !== undefined ? issuedFinish(kit,part.name ?? 'body') : part.mag ? issuedMag : issuedBase
    const target = part.mag ? mag : part.name === 'slide' ? slide : model
    const piece = new T.Mesh(part.geometry, steel)
    if (kit !== undefined && part.name !== 'body') piece.userData.detailTrim = true
    piece.name = part.name ?? 'body'
    target.add(piece)
    bounds.union(part.geometry.boundingBox!)
  }
  // Bullpup and grip-fed magazines sit well outside the rifle hand pose.
  if (mag.children.length) {
    const center = new T.Box3().setFromObject(mag).getCenter(vec())
    model.userData.grabX = center.x + 0.098
    model.userData.grabY = Math.min(0.068, center.y + 0.073)
  }
  model.userData.issued = true
  model.userData.factory = id
  model.userData.tip = bounds.min.x
  // Average the forward rim to locate the muzzle on imported meshes.
  let rimY = 0,
    rimZ = 0,
    count = 0
  for (const part of parts(id)) {
    const p = part.geometry.attributes.position
    for (let i = 0; i < p.count; i++)
      if (p.getX(i) < bounds.min.x + 0.002) {
        rimY += p.getY(i)
        rimZ += p.getZ(i)
        count++
      }
  }
  model.userData.muzzleY = rimY / count
  model.userData.muzzleZ = rimZ / count
  if (id === 'rif_m4a1_s' && model.userData.kit === 21) {
    const { tip, muzzleY, muzzleZ } = model.userData
    rod(model, graphite, tip - 0.085, muzzleY, muzzleZ, 0.18, 0.021)
    rod(model, obsidian, tip - 0.174, muzzleY, muzzleZ, 0.004, 0.016)
    model.userData.tip -= 0.176
  }
  return { model, mag, slide, blade: undefined, handle: undefined }
}
function create(slot: number, kind: number, finish: number, primary = 0, firearm?: string) {
  if (slot === 2) return knife(kind, finish)
  const id = firearm ?? (slot === 1 ? pistols[1 - (primary % 2)] : primaries[primary]).id
  if (parts(id).length) return issuedGun(id)
  const shape = id.startsWith('snip_')
    ? id === 'snip_awp' || id === 'snip_g3sg1'
      ? 2
      : 3
    : ['rif_m4a1', 'rif_m4a1_s', 'rif_famas', 'rif_aug'].includes(id)
      ? 1
      : 0
  const result = gun(slot === 1, shape, id)
  result.model.userData.factory = id
  result.model.userData.tip = new T.Box3().setFromObject(result.model).min.x
  return result
}
// Material replacement after batching preserves every original panel UV,
// bolt, scope lens, and moving part. Never cache geometry per pattern seed.
function coat(model: Group, skin: number, wear: number, seed: number, preview = false) {
  const pulse = pulseFinish(model, skin, wear, seed, preview)
  const paint = pulse ?? (
    skin === 0 && model.userData.kit !== undefined
      ? kitPaint(model.userData.kit)
      : skin === 0
        ? factoryFinish(model.userData.issued ? issuedBase : graphite, model.userData.factory)
        : skin === -1
          ? finishMaterial(0, true)
          : coating(graphite, skin, wear, seed, preview))
  changedPaint(model)
  model.userData.factoryPaint=skin===0?paint:undefined
  model.traverse((part) => {
    if (part.userData.pulse) return
    if (pulse && part instanceof T.Mesh && (part.material === galaxy || part.material.userData.coating))
      projectFinish(part)
    if (part instanceof T.Mesh && !part.userData.art && !part.material.userData.coating && part.material!==galaxy && !part.material.emissiveIntensity)
      part.userData.detailTrim=true
    if (part instanceof T.Mesh && (part.material === galaxy || part.material.userData.coating))
      part.material = skin === 0 && model.userData.kit !== undefined && part.userData.detailTrim
        ? issuedFinish(model.userData.kit,part.name) : paint
  })
}
export function showcase(
  slot: number,
  kind: number,
  finish: number,
  primary = 0,
  gunSkin = 0,
  gunWear = 0,
  gunSeed = 0,
  knifeItem?: Item,
  view: BladeView = 'studio',
  firearm?:string,
) {
  const root = node(),
    model = create(slot, kind, finish, primary,firearm).model
  // The studio disposes its geometry on selection changes. Keep cached live meshes intact.
  if (model.userData.issued)
    model.traverse((p) => {
      if (p instanceof T.Mesh) p.geometry = p.geometry.clone()
    })
  if (slot !== 2) coat(model, gunSkin, gunWear, gunSeed, true)
  else if (knifeItem) finishBlade(model, kind, finish, view, knifeItem)
  root.add(model)
  const bounds = new T.Box3().setFromObject(model)
  const scale = 2 / (bounds.max.x - bounds.min.x)
  model.position.copy(bounds.getCenter(vec())).multiplyScalar(-scale)
  model.scale.setScalar(scale)
  return root
}
type State = {
  actionTime?: number
  inspect: number
  reload: number
  kick: number
  draw: number
  speed: number
  swing: number
  heavy?: boolean
  aim: number
  land: number
}
const yAxis = vec(0, 1, 0)
export class Arsenal {
  root = node()
  private pose = node(this.root)
  private rig = node(this.pose)
  private cache = new Map<string, ReturnType<typeof create>>()
  private winding = new WeakMap<T.Material, number>()
  private current!: ReturnType<typeof create>
  private slot = 0
  private kind = 0
  private finish = 0
  private primary = 0
  private glove = -1
  private side = -1
  private gloveWear = -1
  private gloveSeed = -1
  private selectedPrint = ''
  private free = new Glove('free')
  private knifeHand = new Glove('blade')
  private trigger = new Glove('trigger')
  private cradle = new Glove('fore')
  private cup = new Glove('pistol')
  private twin?: { pose: Group; gun: ReturnType<typeof create>; hand: Glove; flash: Group }
  private paired?: { root: Group; hand: Glove; model: Group }
  private lastKick = 0
  private leftShot = false
  private forearms = [new Forearm(false), new Forearm(true)]
  private elbows = [vec(0.41, -0.39, 0.03), vec(-0.37, -0.39, 0.018)]
  private scratch = vec()
  private gait = 0
  private knifeMotion = new KnifeMotion()
  private fan = 0
  private twist = 0
  private focus = 0
  private roll = 0
  // The first-person scene owns its own environment and rim light. Vary those
  // during inspection, leaving the world, poses, shadow budget and light count alone.
  private lighting?: {
    scene: T.Scene
    rim: T.DirectionalLight
    pos: T.Vector3
    strength: number
    env: number
  }
  private inspectLight(focus: number, progress: number) {
    const scene = this.root.parent
    if (!(scene instanceof T.Scene)) return
    if (this.lighting?.scene !== scene) {
      const rim = scene.children.find(
        (l): l is T.DirectionalLight => l instanceof T.DirectionalLight && l.position.z < 0,
      )
      if (!rim) return
      this.lighting = {
        scene,
        rim,
        pos: rim.position.clone(),
        strength: rim.intensity,
        env: scene.environmentIntensity,
      }
    }
    const { rim, pos, strength, env } = this.lighting
    const reflection = sin((progress - 0.42) * pi * 2)
    rim.position.copy(pos)
    rim.position.x -= focus * (2.3 + reflection * 3.5)
    rim.position.y += focus * (1.55 - 0.9 * reflection)
    rim.intensity = strength * (1 + focus * 0.22)
    scene.environmentIntensity = env * (1 + focus * 0.34)
  }
  private flare = node(this.rig)
  private shell = node(this.rig)
  constructor() {
    this.root.add(...this.forearms, this.free)
    this.rig.add(this.knifeHand, this.trigger, this.cradle, this.cup)
    this.root.traverse((part) => {
      if (part instanceof T.Mesh) part.castShadow = part.receiveShadow = true
    })
    rod(this.shell, paint(0xab3025), 0, 0, 0, 0.055, 0.011)
    rod(this.shell, brass, 0.029, 0, 0, 0.011, 0.0116)
    rod(this.shell, satin, 0.035, 0, 0, 0.002, 0.005)
    this.shell.visible = false
    const flash = new T.MeshBasicMaterial({
      color: 0xffdf80,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    })
    for (let i = 0; i < 6; i++) {
      const f = new T.Mesh(new T.OctahedronGeometry(1), flash)
      f.scale.set(0.063, 0.009, 0.008)
      f.rotation.set((i * pi) / 3, 0, 0.46)
      f.translateX(-0.053)
      this.flare.add(f)
    }
    this.set(0, 0, 0)
    this.update(0, 0, { inspect: 0, reload: 0, kick: 0, draw: 0, speed: 0, swing: 0, aim: 0, land: 0 })
  }
  get activeModel(){return this.current.model}
  setLeftHanded(left: boolean) {
    const sign = left ? -1 : 1
    if (this.root.scale.x === sign) return
    this.root.scale.x = sign
    this.refreshWinding()
  }
  // Three r180 uses the world determinant in its WebGPU pipeline key but
  // doesn't recheck that key on a scale flip. Invalidate each affected
  // material once, including those returning from the holster/paint cache.
  // This keeps front-face culling and the original shading on both sides.
  private refreshWinding() {
    const sign = this.root.scale.x
    const check = (mat: T.Material) => {
      const last = this.winding.get(mat)
      if (last === sign) return
      if (last !== undefined) mat.needsUpdate = true
      this.winding.set(mat, sign)
    }
    this.root.traverse((part) => {
      if (!(part instanceof T.Mesh)) return
      if (Array.isArray(part.material)) part.material.forEach(check)
      else check(part.material)
    })
  }
  set(
    slot: number,
    kind: number,
    finish: number,
    primary = 0,
    glove = 0,
    side = 0,
    gunSkin = 0,
    gunWear = 0,
    gloveWear = 0,
    gunSeed = 0,
    gloveSeed = 0,
    knifeItem?: Item,
    firearm?: string,
  ) {
    if (
      this.glove !== glove ||
      this.side !== side ||
      this.gloveWear !== gloveWear ||
      this.gloveSeed !== gloveSeed
    ) {
      this.gloveWear = gloveWear
      this.gloveSeed = gloveSeed
      this.side = side
      this.glove = glove
      for (const hand of [this.free, this.knifeHand, this.trigger, this.cradle, this.cup])
        hand.design(glove, gloveWear, gloveSeed)
      gloveResponse(this.trigger)
      for (const arm of this.forearms) arm.design(glove, side, gloveWear, gloveSeed)
    }
    if(this.paired) this.paired.root.visible=false
    this.primary = primary
    const variant = slot === 1 ? Number(!side) : primary
    const id =
      firearm ?? (slot === 2 ? '' : slot === 1 ? pistols[1 - (variant % 2)].id : primaries[variant].id)
    const key = slot === 2 ? [slot, kind, finish].join('-') : id + ':' + kitId(id)
    if (!this.cache.has(key)) {
      const selected = create(slot, kind, finish, variant, firearm)
      selected.model.traverse((part) => {
        if (part instanceof T.Mesh) part.castShadow = part.receiveShadow = true
      })
      this.cache.set(key, selected)
    }
    const next = this.cache.get(key)!
    if (firearm === 'pist_elite') {
      // Mirror each variant once. Rebuilding the procedural off-hand pistol
      // leaves twelve GPU geometries behind on every return to Classic.
      const mirror = 'offhand:' + key
      if (!this.cache.has(mirror)) this.cache.set(mirror, create(1, 0, 0, 0, firearm))
      const gun = this.cache.get(mirror)!
      if (this.twin && this.twin.gun.model.userData.kit !== kitId(firearm)) {
        this.twin.pose.remove(this.twin.gun.model)
        coat(this.twin.gun.model, 0, 0, 0)
        this.twin.gun = gun
        this.twin.pose.add(this.twin.gun.model)
      }
      if (!this.twin) {
        const pose = node(this.root)
        const hand = new Glove('trigger'),
          flash = this.flare.clone()
        pose.scale.x = -1
        pose.add(gun.model, hand, flash)
        this.twin = { pose, gun, hand, flash }
      }
      this.twin.hand.design(glove, gloveWear, gloveSeed)
      coat(this.twin.gun.model, gunSkin, gunWear, gunSeed)
      this.twin.pose.visible = true
    } else if (this.twin?.pose.visible) {
      this.twin.pose.visible = false
      coat(this.twin.gun.model, 0, 0, 0)
    }
    if (slot === 2) finishBlade(next.model, kind, finish, 'live', knifeItem)
    if(slot===2 && kind===daggerKind){
      if(!this.paired){
        const root=node(this.root), hand=new Glove('blade')
        root.scale.x=-1
        root.add(hand)
        this.paired={root,hand,model:next.model.clone()}
      }
      const pair=this.paired
      pair.root.visible=true
      pair.hand.design(glove,gloveWear,gloveSeed)
      pair.root.remove(pair.model)
      pair.model=next.model.clone()
      pair.root.add(pair.model)
    }
    if (slot !== 2) {
      const craftKey=side+':'+id
      if(typeof window!=='undefined'&&next.model.userData.artKey!==craftKey+'/'+craftRevision){
        decorate(next.model,readCraft(craftKey));next.model.userData.artKey=craftKey+'/'+craftRevision
      }
      const print = [gunSkin, gunWear, gunSeed].join('/')
      if (this.current !== next || print !== this.selectedPrint) {
        coat(next.model, gunSkin, gunWear, gunSeed)
        this.selectedPrint = print
      }
    }
    if (this.current === next) {
      this.refreshWinding()
      return
    }
    if (this.current) {
      // A holstered mesh must not retain a retired finish canvas.
      if (this.slot < 2) coat(this.current.model, 0, 0, 0)
      else finishBlade(this.current.model, this.kind, this.finish, 'live')
      this.rig.remove(this.current.model)
    }
    this.current = next
    this.rig.add(next.model)
    this.slot = slot
    this.kind = kind
    this.finish = finish
    this.knifeMotion.reset()
    this.fan = this.twist = this.focus = this.roll = 0
    this.refreshWinding()
  }
  private connect(hand: Glove, index: number) {
    const arm = this.forearms[index],
      elbow = this.elbows[index],
      tip = this.scratch
    tip.copy(hand.wrist)
    let part: Group = hand
    while (part !== this.root) {
      tip.multiply(part.scale).applyQuaternion(part.quaternion).add(part.position)
      part = part.parent as Group
    }
    arm.position.copy(elbow)
    tip.sub(elbow)
    arm.reach(tip.length() - 0.005)
    arm.quaternion.setFromUnitVectors(yAxis, tip.normalize())
    arm.rotateY(Math.PI)
  }
  update(dt: number, t: number, state: State) {
    const { speed, land, kick, draw, inspect, reload, swing, aim } = state
    const blade = this.slot === 2,
      pistol = this.slot === 1,
      hook = blade && this.kind === 1,
      flip = blade && this.kind === 2
    this.elbows[0].x = 0.41
    this.trigger.position.set(0, 0, 0)
    this.trigger.rotation.x = 0
    this.rig.position.set(0, 0, 0)
    this.cradle.rotation.set(0, 0, 0)
    const { slide, mag, handle, blade: edge } = this.current
    const run = (this.gait += dt * speed * 10)
    const dx = sin(run) * 0.009 * speed,
      dy = sin(2 * run) * 0.005 * speed + 0.0015 * sin(t * 2)
    const heavy = !!state.heavy,
      w = hold(swing, heavy ? 0.43 : 0.38, heavy ? 0.46 : 0.43),
      lower = 0.16 * draw + 0.033 * land
    const f = (this.focus += (hold(inspect, 0.2, 0.79) - this.focus) * (1 - Math.exp(-dt * 27)))
    this.inspectLight(f, inspect)
    const r = hold(reload, 0.17, 0.74)
    const rollTarget = ease(inspect, 0.23, 0.42) - ease(inspect, 0.55, 0.75)
    const turn = (this.roll += (rollTarget - this.roll) * (1 - Math.exp(-dt * 28)))
    if (!blade) {
      animateFinish(this.current.model, t, kick)
      if (this.twin?.pose.visible) animateFinish(this.twin.gun.model, t, kick)
    }
    if (galaxy?.map) galaxy.map.offset.set(t * 0.016, t * 0.009)
    this.shell.visible = false
    this.flare.visible = !blade && kick > 0.67
    if (this.flare.visible) {
      this.flare.position.set(
        this.current.model.userData.tip ??
          (pistol ? (this.side ? -0.121 : -0.3) : [-0.58, -0.56, -0.81, -0.81][this.primary]),
        this.current.model.userData.muzzleY ?? 0.032,
        this.current.model.userData.muzzleZ ?? 0,
      )
      this.flare.scale.setScalar((pistol ? 0.44 : 0.94) * (kick + 0.1))
      this.flare.rotation.x = t * 211
    }
    this.free.visible = this.knifeHand.visible = blade
    this.trigger.visible = !blade
    this.cup.visible = pistol
    this.cradle.visible = !blade && !pistol
    if (blade) {
      // A sweep travels across the target. The alternate attack winds up,
      // drives the knuckles towards the reticle, then follows a longer recovery.
      const wind = hold(swing, 0.13, 0.14) * (1 - ease(swing, 0.14, 0.32))
      // Wind, contact at 38% and an extended follow-through across the reticle.
      const cut = ease(swing, .13, .60) * (1-ease(swing,.65,1))
      const slash = heavy ? 0 : w,
        thrust = heavy ? w : 0
      const upright = !hook && !flip ? f : 0
      // Keep the resting guard below the reticle and let the grip rise
      // with the wrist on inspection or contact, without changing reach.
      const guard = (1 - f) * (1 - w)
      this.free.pose(0.21 + 0.12 * sin(t * 1.7) + 0.44 * w + 0.19 * f)
      this.free.position.set(
        -0.248 + 0.061 * guard + dx + 0.015 * f - 0.049 * w,
        -0.161 - 0.033 * guard + dy - lower * 0.41 - 0.198 * f - 0.114 * w,
        -0.393 + 0.052 * w,
      )
      this.free.rotation.set(0.28 - 0.09 * f, -0.57 + 0.2 * w, -0.24 - 0.1 * w, 'YXZ')
      this.pose.position.set(
        0.195 -
          0.031 * guard +
          dx -
          0.19 * f +
          0.098 * upright -
          (hook ? 0.021 : 0) * (1 - f) -
          (0.110 * slash + (heavy ? 0 : 0.24 * cut)) -
          0.139 * thrust +
          0.032 * wind,
        -0.107 -
          (hook ? 0.021 : 0.042) * guard +
          dy -
          lower +
          (hook ? 0.141 : 0.106) * f -
          0.047 * upright +
          (hook ? 0.037 : 0) * (1 - f) +
          0.152 * slash - (heavy ? 0 : 0.068 * cut) +
          0.112 * thrust -
          0.028 * wind,
        -0.424 - (hook ? 0.123 : 0.082) * f - 0.126 * slash - 0.254 * thrust + 0.036 * wind,
      )
      const arc =
        ease(inspect, 0.12, 0.32) -
        ease(inspect, 0.33, 0.53) +
        0.75 * (ease(inspect, 0.6, 0.74) - ease(inspect, 0.75, 0.9))
      const damping = 1 - Math.exp(-dt * 38)
      const pivot = (this.fan += ((flip ? Math.min(1, arc + 0.7 * smooth(draw)) : 0) - this.fan) * damping)
      const twirl = (this.twist +=
        ((hook ? sin(2 * pi * ease(inspect, 0.19, 0.85)) : 0) - this.twist) * damping)
      this.pose.rotation.set(
        -0.13 - 0.045 * f + 0.2 * slash,
        -0.65 + 0.5 * f + 0.15 * slash + (heavy ? 0 : 0.75 * cut) - 0.44 * thrust + 0.24 * wind + 0.18 * twirl,
        -0.39 +
          (hook ? 0 : 0.11) * guard -
          0.53 * f -
          0.12 * upright +
          0.17 * turn * upright +
          0.54 * draw +
          (hook ? 0.22 : 0) * (1 - f) +
          0.31 * slash + (heavy ? 0 : 0.54 * cut) +
          0.3 * thrust -
          0.25 * wind +
          0.21 * twirl -
          0.15 * pivot,
        'YXZ',
      )
      // Carry the inspection with the forearm. The spin belongs to the
      // ring or hinge, never the entire hand.
      this.rig.rotation.set(
        -0.34 + 0.18*f + turn*(hook ? 0.16 : flip ? 0.22 : 0.46)
          + 0.12*twirl + 0.48*slash + 0.43*thrust, 0, 0)
      const motion =
        edge && handle
          ? this.knifeMotion.apply(this.current.model, edge, handle, this.kind, inspect, dt, draw)
          : 0
      if (hook) {
        this.pose.position.x += 0.036 * f
        this.pose.position.y += 0.003 * f
        this.pose.position.z -= 0.096 * motion
        this.pose.rotation.y += 0.12 * turn
      } else if (flip) {
        this.pose.position.x += 0.085 * f
        this.pose.position.y -= 0.049 * f
        this.pose.position.y += 0.03 * guard
        this.pose.rotation.z += 0.22 * motion
        this.pose.rotation.y += 0.08 * turn
      } else {
        this.pose.position.y -= 0.028 * f
        this.pose.position.x += 0.032 * f + 0.036 * motion
        this.pose.rotation.z += 0.34 * motion
        this.pose.rotation.y += 0.24 * motion
        this.rig.rotation.x += 0.19 * motion
      }
      this.knifeHand.pose(hook ? motion * 0.54 : flip ? 0.64 * motion : 0.1 * motion)
      this.knifeHand.position.set(hook ? -0.017 : 0, hook ? 0.007 : flip ? -0.009 * pivot : 0, 0)
      this.knifeHand.rotation.z = hook ? -0.075 : 0
      this.elbows[1].x = -0.37
      this.elbows[0].x = 0.41 - 0.12*f
      this.connect(this.knifeHand, 0)
      if(this.kind===daggerKind && this.paired){
        this.free.visible=false
        const {root, hand}=this.paired
        root.position.set(-.18+.025*f-.015*slash+dx,-.16+.08*f-.045*slash+dy-lower,-.44-.12*thrust-.047*f)
        root.rotation.set(-.19,.70-.27*f,-.26-.12*slash+.41*f,'YXZ')
        hand.pose(.09*f)
        this.connect(hand,1)
      } else this.connect(this.free, 1)
    } else {
      if (this.twin?.pose.visible) {
        // Alternate the recoil and flare. Keep the second muzzle clear of
        // the crosshair when the two wrists rise during inspection.
        if (kick > this.lastKick + 0.2) this.leftShot = !this.leftShot
        this.lastKick = kick
        this.cup.visible = false
        this.rig.rotation.set(0, 0, 0)
        const flash = this.flare.visible
        for (const left of [false, true]) {
          const sign = left ? -1 : 1,
            shot = left === this.leftShot ? kick : 0
          const pose = left ? this.twin.pose : this.pose
          const hand = left ? this.twin.hand : this.trigger
          const gun = left ? this.twin.gun : this.current
          const muzzle = left ? this.twin.flash : this.flare
          const swap = left ? clamp((reload - 0.43) / 0.57) : clamp(reload / 0.57)
          const tilt = hold(swap, 0.22, 0.72),
            out = ease(swap, 0.2, 0.46) * (1 - ease(swap, 0.57, 0.8))
          pose.position.set(
            sign * (0.224 - aim * 0.087 + f * 0.008) + dx,
            -0.179 +
              dy -
              lower +
              0.043 * shot +
              f * (0.131 + 0.043 * sign * sin(2 * pi * inspect)) +
              0.064 * tilt,
            -0.496 + 0.066 * shot - 0.064 * f,
          )
          pose.rotation.set(
            0.038 + 0.137 * shot,
            sign * (-1.32 - aim * 0.11 + f * 0.48 + tilt * 0.24),
            sign * (-0.25 * f - 0.48 * turn + tilt * 0.39),
            'YXZ',
          )
          hand.pose(shot)
          if (gun.mag) gun.mag.position.set(0.045 * out, -0.33 * out, 0)
          if (gun.slide) gun.slide.position.x = 0.04 * shot
          muzzle.visible = flash && shot > 0
          if (left) {
            muzzle.position.copy(this.flare.position)
            muzzle.rotation.copy(this.flare.rotation)
            muzzle.scale.copy(this.flare.scale)
          }
          this.elbows[+left].x = sign * 0.39
          this.connect(hand, +left)
        }
        this.elbows[0].x = 0.41
        return
      }
      const sniper = !pistol && this.primary >= 2
      const { factory, grabX = 0, grabY = 0, issued } = this.current.model.userData
      const tube = factory === 'shot_nova' || factory === 'shot_xm1014' || factory === 'shot_sawedoff'
      const top = factory === 'smg_p90'
      const cylinder = factory === 'pist_revolver'
      const rock = factory === 'rif_ak47' || factory === 'rif_galilar'
      const seat = hold(reload, 0.74, 0.76) * ease(reload, 0.68, 0.746) * (1 - ease(reload, 0.76, 0.842))
      const inspectYaw = sin(inspect * 2 * pi) * f
      const examine = sin(inspect * 4 * pi) * f
      // Inspect in two beats. Let the support hand fall clear, then tip the
      // receiver up into the light before the fingers close on the fore-end.
      const cradleDrop = !pistol && !sniper ? f * (1 - r) : 0
      const tilt = cradleDrop * (0.21 + 0.16 * turn)
      // Keep the shoulder impulse shorter on pistols and damp the return
      // of the stock while preserving simulated recoil and accuracy.
      const impulse = kick * (.64 + .36*kick)
      const depth = pistol ? -0.497 : sniper ? -0.479 : -0.448
      const centered = aim * (1 - r) * (1 - f) * (sniper ? 0.55 : 1)
      this.pose.position.set(
        (0.193 + dx) * (1 - centered) - f * (pistol ? 0.118 : sniper ? 0.016 : 0.062) + 0.019 * r,
        -0.186 -
          (sniper ? 0.032 : 0) +
          dy * (1 - centered) -
          lower +
          f * 0.157 -
          cradleDrop * 0.048 +
          r * (top ? 0.022 : 0.084) +
          0.012 * seat +
          0.008 * examine +
          (pistol ? .014 : .010) * impulse +
          centered * (pistol ? 0.125 : 0.075),
        depth - (pistol ? 0.022 : sniper ? 0.325 : 0.103) * f - 0.032 * r + (pistol ? .024 : .033) * impulse + 0.053 * centered,
      )
      this.pose.rotation.set(
        0.07 * (1 - centered) + (pistol ? .093 : .061) * impulse,
        -1.28 - 0.291 * centered + f * 0.94 + 0.36 * r + 0.13 * inspectYaw,
        -0.05 * f - tilt + 0.14 * draw + 0.21 * r,
        'YXZ',
      )
      this.rig.rotation.set(
        -0.07 * (1 - centered) - 0.36 * r + 0.19 * f + 0.68 * turn - 0.42 * cradleDrop,
        0,
        -0.11 * kick + 0.046 * seat + 0.042 * examine,
      )
      this.trigger.pose(impulse*.68)
      const support = pistol ? this.cup : this.cradle
      const grab = hold(reload, 0.255, 0.745)
      // Follow the magazine with the hand through unseating, withdrawal and
      // insertion. Tube-fed shotguns have a separate repeated shell motion.
      const extract = ease(reload, 0.25, 0.42) * (1 - ease(reload, 0.56, 0.74))
      const release = 4 * grab * (1 - grab)
      const cycle = (clamp((reload - 0.2) / 0.56) * 3) % 1
      const feed = tube ? hold(cycle, 0.38, 0.61) * grab : 0
      const dxMag = tube ? 0 : top ? -0.052 * extract : (rock ? -0.099 : -0.038) * extract
      const dyMag = tube ? 0 : (top ? 0.094 : rock ? -0.21 : -0.254) * extract
      const dzMag = tube ? 0 : (top ? 0.089 : 0.038) * extract
      const twist = tube ? 0 : (rock ? -0.38 : top ? 0.15 : -0.16) * extract
      support.pose(Math.min(1, release + cradleDrop), pistol ? 0 : grab)
      support.position.set(
        dxMag +
          (pistol ? 0.065 : tube ? 0.018 : top ? 0.092 : grabX) * grab -
          0.035 * feed +
          (!pistol ? Math.max(0, (this.current.model.userData.tip ?? -1) + 0.32) * (1 - grab) : 0),
        dyMag +
          (pistol ? -0.086 : top ? 0.17 : tube ? -0.012 : grabY) * grab +
          0.067 * feed -
          0.066 * release -
          0.48 * cradleDrop,
        dzMag + 0.111 * release + 0.072 * cradleDrop + (top ? 0.068 * grab : 0),
      )
      // Pack models vary in fore-end height relative to their grip. Return
      // to the unmodified hand anchors before the magazine transfer.
      const shellId = this.current.model.userData.kit
      if (!pistol && shellId !== undefined) {
        const travel = (1 - grab) * (1 - cradleDrop)
        support.position.y += (shellId === 21 || shellId === 28 ? .036 : shellId === 3 ? .016 : .006) * travel
        support.position.x += (shellId === 24 ? .047 : shellId === 21 ? .014 : 0) * travel
        if (shellId === 3 || shellId === 21) this.trigger.position.x += .012
        if (shellId === 104) {
          this.trigger.position.x += .006
          support.position.y += .014 * travel
          support.position.x += .009 * travel
        }
      }
      support.rotation.z = twist
      if (tube && reload > 0.2 && reload < 0.76) {
        this.shell.visible = cycle < 0.66
        this.shell.position.copy(support.position).add(this.scratch.set(-0.103, -0.056, 0.007))
        this.shell.rotation.z = -0.48 * (1 - feed)
      }
      if (mag) {
        mag.position.set(dxMag, dyMag, dzMag)
        mag.rotation.z = twist
        // On procedural pump guns the moving group is the fore-end.
        if (tube && !issued) mag.position.x = 0.055 * sin(pi * kick)
      }
      if (cylinder) support.position.set(-0.049 * grab, 0.081 * grab, 0.06 * grab + 0.089 * extract)
      if (slide)
        slide.position.x = 0.043 * kick + 0.032 * hold(reload, 0.85, 0.875) * ease(reload, 0.79, 0.85)
      if (mag && this.current.model.userData.kit === 99)
        sniperAction(this.rig, this.current.model, mag, this.trigger, support, state.actionTime ?? -1, reload)
      this.elbows[1].x = -0.37 + f * (pistol ? 0.245 : 0.093)
      this.connect(this.trigger, 0)
      this.connect(support, 1)
    }
  }
}
