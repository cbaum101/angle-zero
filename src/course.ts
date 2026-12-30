import * as THREE from 'three'
import { atmosphere } from './arena.ts'
import { finish, fitSun } from './surface.ts'

export type Pad = { x: number; z: number; w: number; d: number; h: number; level: number; start: boolean }


// Each checkpoint is both the landing for one run and the start of the next.
// The distance to the first tile is measured from the approach centreline.
export const runs = [
  { name: 'First light', color: 0x2280d1, w: 3.9, d: 3, pitch: 3.73, xs: [0, 0, 0, 0, 0, 0] },
  { name: 'Drift', color: 0x009b72, w: 3.4, d: 2.95, pitch: 3.88, xs: [0, -0.6, -1.2, 0, 1.2, 0.6, 0] },
  { name: 'Slalom', color: 0xeb9420, w: 3.1, d: 2.9, pitch: 3.95, xs: [0, -1.2, 0.6, -1.2, 0.6, 1.6, 0] },
  { name: 'High step', color: 0xd74478, w: 3.2, d: 3.1, pitch: 4.05, xs: [0, 0, 0, 0, 1.2, 0], walls: [2] },
  {
    name: 'Switchback',
    color: 0x6554d5,
    w: 2.85,
    d: 2.8,
    pitch: 4.15,
    xs: [0, 1.7, 2.35, 0, -2.35, -1.7, 0, 1.75],
  },
  {
    name: 'Chicane',
    color: 0x009ba8,
    w: 2.6,
    d: 2.65,
    pitch: 4.2,
    xs: [0, 1.9, 0, -1.9, 0, 1.9, 0, -1.9, 0],
  },
  {
    name: 'Double lift',
    color: 0xd7592d,
    w: 2.85,
    d: 2.9,
    pitch: 4.15,
    xs: [0, 0, 0, 0, -1, 0, 0, 0, 0],
    walls: [2, 6],
  },
  {
    name: 'Offset',
    color: 0x6a9935,
    w: 2.35,
    d: 2.55,
    pitch: 4.45,
    xs: [0, -1.9, -2.6, -0.6, 1.5, 2.6, 0.6, -1.5, 0],
  },
  {
    name: 'Pulse',
    color: 0xce3f45,
    w: 2.35,
    d: 2.6,
    pitch: 4.5,
    xs: [0, 1.6, 1.6, 1.6, 0, -2.1, -2.1, -2.1, 0],
    walls: [2, 6],
  },
  {
    name: 'Terminal',
    color: 0x3268cd,
    w: 2.2,
    d: 2.5,
    pitch: 4.6,
    xs: [0, 2, 0, -2, -2, -2, 0, 2.4, 0],
    walls: [4],
  },
]
function layout(runs: typeof stages) {
const pads: Pad[] = []
let z = 0
for (const [level, run] of runs.entries()) {
  pads.push({ x: 0, z, w: 10, d: level === 0 ? 4 : 6, h: 0, level, start: true })
  for (const [i, x] of run.xs.entries()) {
    const high = run.walls?.includes(i)
    z -= !i && level ? 4.95 : high ? 3.5 : run.walls?.includes(i - 1) ? 4.7 : run.pitch
    pads.push({ x, z, w: high ? 4.1 : run.w, d: high ? 3 : run.d, h: high ? 1.18 : 0, level, start: false })
  }
  z -= level === 9 ? 7 : 5.47
}
pads.push({ x: 0, z, w: 10, d: 9, h: 0, level: 10, start: true })
return pads
}
const stages = runs
export const pads = layout(runs)
const arcs = [
 [0,.8,1.6,1.6,.8,0,-.8,0],
 [0,-1,-2,-2,-1,0,1,2,1,0],
 [0,1.2,0,-1.2,0,1.2,0,-1.2,0],
 [0,0,0,0,1.3,2.2,1.3,0],
 [0,-1.3,-2.6,-2.6,-1.3,0,1.3,2.6,2.6,1.3,0],
 [0,1.5,1.5,1.5,0,-1.5,-1.5,-1.5,0],
 [0,-1.6,-1.6,0,1.6,1.6,0,-1.6,-1.6,0],
 [0,1.4,2.8,1.4,0,0,0,0,-1.4,-2.8,-1.4,0],
 [0,-1.7,0,1.7,0,-1.7,0,1.7,0],
 [0,1.5,2.7,2.7,2.7,1.5,0,-1.5,-2.7,-2.7,-2.7,-1.5,0]
]
export const nightRuns = arcs.map((xs,i)=>({
 name:['Ignition','Slipstream','Sine wave','Updraft','Orbit','Twin peaks','Echo','Skybridge','Switchblade','Afterburn'][i],
 color:[0x00dceb,0xff4190,0x816aff,0xff8344,0x00e4aa][i%5],
 w:3.45-.14*i,d:3.05-.05*i,pitch:3.72+.019*i,xs,
 walls:([[],[],[],[2],[],[2,6],[],[5],[],[3,9]])[i]
}))
export const nightPads = layout(nightRuns)
export const previewCamera = new THREE.Vector3(-2.45, 2.6, 1.15)
export const previewTarget = new THREE.Vector3(0, 0.26, -6)

type Canvas = CanvasRenderingContext2D
function canvas(width: number, height: number) {
  const image = document.createElement('canvas')
  image.width = width
  image.height = height
  return image.getContext('2d', { willReadFrequently: true })!
}
function texture(c: Canvas) {
  const map = new THREE.CanvasTexture(c.canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.anisotropy = 4
  return map
}

// Seamless mineral grain. Reuse a small source across all ten stone colours.
function aggregate(seed: () => number) {
  const c = canvas(512, 512)
  for (let k = 4; k <= 512; k *= 2) {
    const o = canvas(k, k)
    const data = o.createImageData(k, k)
    for (let i = 0; i < data.data.length; i += 4) {
      data.data[i] = data.data[i + 1] = data.data[i + 2] = seed() * 255
      data.data[i + 3] = 255
    }
    o.putImageData(data, 0, 0)
    c.globalAlpha = k === 4 ? 1 : k === 512 ? 0.34 : 0.22
    for (const x of [-256, 256]) for (const y of [-256, 256]) c.drawImage(o.canvas, x, y, 512, 512)
  }
  return c.canvas
}
function stone(grain: HTMLCanvasElement, accent: number, brick = false) {
  const c = canvas(512, 512)
  c.fillStyle = brick ? '#bbbdbd' : '#666f78'
  c.fillRect(0, 0, 512, 512)
  const w = brick ? 128 : 256,
    h = brick ? 64 : 256
  for (let i = 0; i < 512 / h; i++)
    for (let j = -1; j < 512 / w; j++) {
      const x = j * w + (brick && i % 2 ? w / 2 : 0),
        y = i * h
      c.fillStyle = '#f6f3e9'
      c.fillRect(x + 1, y + 1, w - 2, h - 2)
      c.fillStyle = brick
        ? ['#d8d8d4', '#d5d4cd', '#d9dad6', '#d4d4ce'][(i * 13 + j * 7 + i * j + 99) % 4]
        : (i + j) % 2
          ? '#' + accent.toString(16).padStart(6, '0')
          : '#d6dbe0'
      c.fillRect(x + 2, y + 3, w - 4, h - 5)
      c.fillStyle = '#2e2c2824'
      c.fillRect(x + 2, y + h - 3, w - 4, 2)
    }
  c.globalCompositeOperation = 'soft-light'
  c.globalAlpha = brick ? 0.88 : 1
  c.drawImage(grain, 0, 0)
  c.globalCompositeOperation = 'source-over'
  c.globalAlpha = brick ? 0.14 : 0.21
  c.drawImage(grain, 0, 0)
  const map = texture(c)
  return new THREE.MeshStandardMaterial({
    ...finish(map, brick ? 0.84 : 0.59, brick ? 0.004 : 0.002),
    vertexColors: true,
  })
}

// One draw per finish. Generate the exposed quads directly, with shade at
// changes of plane and world-space UVs to keep mortar and tile scale fixed.
class Batch {
  points: number[] = []
  uv: number[] = []
  indices: number[] = []
  colors: number[] = []
  // right and up, in the surface's own plane
  face(
    x: number,
    y: number,
    z: number,
    rx: number,
    ry: number,
    rz: number,
    ux: number,
    uy: number,
    uz: number,
    tint: number,
    texture: 'plain' | 'brick' | 'diamond' | number = 'plain',
    base = 1,
    top = 1,
  ) {
    const k = this.points.length / 3,
      color = new THREE.Color(tint)
    for (const [a, b] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]) {
      const X = x + (a - 0.5) * rx + (b - 0.5) * ux,
        Y = y + (a - 0.5) * ry + (b - 0.5) * uy,
        Z = z + (a - 0.5) * rz + (b - 0.5) * uz
      this.points.push(X, Y, Z)
      const ao = b ? top : base
      this.colors.push(color.r * ao, color.g * ao, color.b * ao)
      const u = rx ? X : Z,
        v = uy ? Y : Z
      if (texture === 'diamond') this.uv.push((u + v) * 0.48, (u - v) * 0.48)
      else if (texture === 'brick') this.uv.push(u / 1.92, v / 1.92)
      else if (typeof texture === 'number')
        this.uv.push(
          (1 + (texture === 13 && rz > 0 ? 1 - a : a) * 1022) / 1024,
          1 - (texture * 128 + 2 + (1 - b) * 124) / 2048,
        )
      else this.uv.push(a, b)
    }
    this.indices.push(k, k + 1, k + 2, k, k + 2, k + 3)
  }
  front(x: number, y: number, z: number, w: number, h: number, color: number, row?: number) {
    this.face(x, y, z, w, 0, 0, 0, h, 0, color, row)
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number, tile = false) {
    const style = tile ? 'diamond' : 'plain'
    this.face(x, y + h / 2, z, w, 0, 0, 0, 0, -d, color, style)
    this.face(x, y - h / 2, z, w, 0, 0, 0, 0, d, color, style, 0.58, 0.58)
    for (const side of [-1, 1]) {
      this.face(x, y, z + (side * d) / 2, side * w, 0, 0, 0, h, 0, color, style, 0.41, 0.81)
      this.face(x + (side * w) / 2, y, z, 0, 0, -side * d, 0, h, 0, color, style, 0.46, 0.83)
    }
  }
  emit(scene: THREE.Scene, material: THREE.Material, cast = false) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.points, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3))
    g.setIndex(this.indices)
    g.computeVertexNormals()
    const mesh = new THREE.Mesh(g, material)
    mesh.receiveShadow = material instanceof THREE.MeshStandardMaterial
    mesh.castShadow = cast
    scene.add(mesh)
  }
}

function lettering(runs:typeof stages) {
  const c = canvas(1024, 2048)
  const write = (y: number, text: string) => {
    c.font = '900 98px Arial,sans-serif'
    c.textAlign = 'center'
    c.fillStyle = 'white'
    c.fillText(text, 512, 128 * y + 100, 964)
  }
  for (const [i, r] of runs.entries())
    write(i, (i + 1).toString().padStart(2, '0') + '   /   ' + r.name.toUpperCase())
  write(10, 'FINISH   /   10')
  write(11, 'CROUCH + JUMP')
  write(12, 'ANGLE   /   ZERO')
  write(14, 'ALL SECTORS CLEAR')
  write(15, 'JUMP TRAINING')
  for (let i = 0; i < 6; i++) {
    c.fillStyle = 'rgba(255,255,255,' + (0.16 + i * 0.16) + ')'
    c.beginPath()
    const x = 170 + i * 140,
      y = 13 * 128 + 64
    c.moveTo(x - 48, y - 51)
    c.lineTo(x + 25, y - 51)
    c.lineTo(x + 73, y)
    c.lineTo(x + 25, y + 51)
    c.lineTo(x - 48, y + 51)
    c.lineTo(x, y)
    c.fill()
  }
  return new THREE.MeshBasicMaterial({
    map: texture(c),
    vertexColors: true,
    transparent: true,
    depthWrite: false,
  })
}

function shadow() {
  const c = canvas(128, 128)
  for (let i = 0; i < 12; i++) {
    c.fillStyle = 'rgba(19,36,54,.055)'
    c.fillRect(i, i, 128 - i * 2, 128 - i * 2)
  }
  return new THREE.MeshBasicMaterial({
    map: texture(c),
    transparent: true,
    depthWrite: false,
    vertexColors: true,
  })
}

export function buildCourse(scene: THREE.Scene, night=false) {
  const runs = night ? nightRuns : stages
  const track = night ? nightPads : pads
  let seed = 2602
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  atmosphere(scene, random, false)
  const key = scene.children.find((o): o is THREE.DirectionalLight => o instanceof THREE.DirectionalLight)!
  key.position.set(-9, 23, 8)
  fitSun(key, 5.1, 15, 5.5, 1024, 1.2, -2)
  key.shadow.intensity = 0.72
  scene.userData.courseLight = key
  scene.add(key.target)
  if (night) {
    key.color.setHex(0xa2dcff)
    key.intensity = 2.65
    const fill = scene.children.find((o) => o instanceof THREE.HemisphereLight)!
    fill.color.setHex(0xc7c1ff)
    fill.groundColor.setHex(0x8c5bc2)
    fill.intensity = 1.48
  }
  scene.fog = new THREE.Fog(0xd3e6ed, 19, 80)
  if (night) {
    scene.fog = new THREE.Fog(0x141638,9,62)
    scene.background = new THREE.Color(0x0b0e27)
    scene.children.find(x=>x instanceof THREE.Mesh && x.renderOrder===5)!.visible=false
  }
  const glow = new Batch()
  const grain = aggregate(random)
  const floor = new Batch(),
    wall = new Batch(),
    steel = new Batch(),
    print = new Batch(),
    shade = new Batch()
  const stations = track.filter((p) => p.start)
  const white = 0xffffff,
    ink = 0x243444,
    silver = 0xc0cbd3,
    gold = 0xffc53b
  const finishLine = stations.at(-1)!
  const end = finishLine.z - finishLine.d / 2
  // Floor well and the two closed ends. All decoration stays inside the
  // physical walls or clear above the player's highest jump.
  // The wall's projected stripe is baked into the lower well. The lane
  // stays legible without a shadow map spanning almost four hundred metres.
  floor.face(-2.54, -2, (end + 2) / 2, 4.92, 0, 0, 0, 0, end - 2, 0x6d809a, 'diamond')
  floor.face(2.46, -2, (end + 2) / 2, 5.08, 0, 0, 0, 0, end - 2, 0x97a3b2, 'diamond')
  for (const side of [-1, 1]) {
    const z = side > 0 ? end : 2
    wall.face(0, 1.65, z, side * 10, 0, 0, 0, 7.3, 0, white, 'brick', 0.48, 1)
    steel.box(0, 5.32, z, 10, 0.085, 0.15, ink)
  }
  // A photo finish and chequered border close the line of sight down the lane.
  steel.box(0, 2.2, end + 0.034, 8.1, 2.45, 0.066, ink)
  print.front(0, 2.45, end + 0.081, 7.25, 1.15, white, 12)
  print.front(0, 1.5, end + 0.083, 4.85, 0.6, gold, 14)
  print.face(0, 2.75, 1.984, -7, 0, 0, 0, 0.9, 0, ink, 15)
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 16; i++) {
      const x = (i - 7.5) * 0.5
      steel.box(x, 2.2 + sign * 1.33, end + 0.044, 0.5, 0.2, 0.069, i % 2 ? ink : gold)
    }
  }
  for (const [level, p] of stations.entries()) {
    const tiles = new Batch()
    const color = runs[level]?.color ?? gold
    const near = p.z + p.d / 2,
      far = stations[level + 1] ? stations[level + 1].z + stations[level + 1].d / 2 : end
    const mid = (near + far) * 0.5,
      length = near - far
    for (const s of [-1, 1]) {
      wall.face(s * 5, 1.65, mid, 0, 0, s * length, 0, 7.3, 0, night?0x172741:0xf3f7f8, 'brick', 0.48, 1)
      wall.face(s * 4.992, 4.44, mid, 0, 0, s * length, 0, 0.48, 0, color, 'brick')
      steel.box(s * 5, 5.3, mid, 0.16, 0.14, length, ink)
      steel.box(s * 4.97, -1.87, mid, 0.08, 0.26, length, ink)
      steel.box(s * 4.96, -0.85, mid, 0.08, 0.07, length, color)
      // Direction ribbon with separate route number and dashed pace markers.
      const span = Math.min(10, length - 1)
      const ribbon = length - 1.1
      steel.box(s * 4.987, 1.75, mid, 0.04, 1.45, ribbon, color)
      print.face(s * 4.957, 1.75, near - span / 2 - 0.4, 0, 0, s * span * 0.86, 0, 1.05, 0, white, level)
      const count = Math.floor((ribbon - span) / 5)
      for (let i = 0; i < count; i++) {
        const size = (ribbon - span) / count
        const at = near - span - 0.55 - (i + 0.5) * size
        print.face(s * 4.957, 1.75, at, 0, 0, s * size * 0.8, 0, 0.93, 0, white, 13)
      }
      // The thin upper course follows the seam in the blockwork.
      steel.box(s * 4.987, 4.05, mid, 0.036, 0.049, length, color)
      for (let j = 4; j < length; j += 8) {
        steel.box(s * 4.93, 5.25, near - j, 0.18, 0.23, 0.16, silver)
        steel.box(s * 4.93, 4.973, near - j, 0.18, 0.31, 0.14, ink)
        steel.box(s * 4.85, 4.95, near - j, 0.074, 0.1, 0.103, white)
      }
    }
    if(night) {
      for(let at=near-2;at>far;at-=7){
        glow.box(0,5.23,at,10,.06,.12,color)
        for(const sign of [-1,1])glow.box(4.91*sign,1.8,at,.06,6.8,.12,color)
      }
    }
    const gate = p.z + (level === 10 ? -3.1 : 1.35)
    // Overhead split timing gantry and luminous leading edge.
    steel.box(0, 5.33, gate, 10.1, 0.22, 0.45, ink)
    steel.box(0, 5.47, gate, 10.1, 0.079, 0.36, silver)
    steel.box(0, 5.05, gate, 5.56, 1.01, 0.28, ink)
    steel.front(0, 4.6, gate + 0.15, 5.54, 0.095, color)
    print.front(0, 5.02, gate + 0.244, 5.1, 0.71, white, level)
    for (const s of [-1, 1]) {
      steel.box(s * 4.946, 2.65, gate, 0.14, 5.31, 0.38, ink)
      steel.box(s * 4.925, 2.62, gate + 0.21, 0.13, 5.25, 0.056, color)
      steel.box(s * 3.85, 5.21, gate + 0.21, 1.71, 0.065, 0.051, color)
      for (let i = 0; i < 4; i++)
        steel.box(s * (3.1 + i * 0.46), 5.32, gate + 0.227, 0.29, 0.112, 0.019, white)
    }
    for (const tile of track.filter((t) => t.level === level)) {
      const { x, z, w, d, h, start } = tile
      const height = start || h > 0 ? h + 2 : 0.67
      // Checkerboard caps. A narrow ceramic rim and dark reveal separate
      // the landing surface from the pit, even at a shallow viewing angle.
      if(night) glow.box(x,h+.004,z+d/2-.1,w-.08,.008,.12,0xd6ffff)
      tiles.box(x, h - height / 2, z, w, height, d, white, true)
      if (!start && h === 0) {
        steel.box(x, -0.714, z, w - 0.15, 0.09, d - 0.15, ink)
        steel.box(x, -0.774, z, w - 0.27, 0.03, d - 0.27, color)
      }
      for (const s of [-1, 1]) {
        steel.box(x, h - 0.034, z + s * d * 0.5, w, 0.072, 0.024, white)
        steel.box(x + s * w * 0.5, h - 0.034, z, 0.024, 0.072, d, white)
        if (!h) {
          steel.face(x, h - 0.138, z + s * (d * 0.5 + 0.008), s * w, 0, 0, 0, 0.136, 0, ink)
          steel.face(x + s * (w * 0.5 + 0.008), h - 0.138, z, 0, 0, -s * d, 0, 0.136, 0, ink)
          for (const corner of [-1, 1])
            steel.face(
              x + corner * (w / 2 - 0.25),
              h - 0.133,
              z + s * (d * 0.5 + 0.014),
              s * 0.36,
              0,
              0,
              0,
              0.059,
              0,
              color,
            )
        }
      }
      if (h > 0) {
        steel.box(x, h - 0.48, z + d / 2, 3.32, 0.59, 0.054, ink)
        steel.box(x, h - 0.12, z + d / 2, w, 0.135, 0.034, gold)
        print.front(x, h - 0.463, z + d / 2 + 0.034, 3.17, 0.455, white, 11)
      }
      if (start && level !== 10) {
        const edge = z - d / 2 + 0.24
        steel.box(x, 0.004, edge, 10, 0.008, 0.21, ink)
        for (let i = -10; i < 10; i++) steel.box(x + (i + 0.5) * 0.5, 0.01, edge, 0.26, 0.006, 0.21, white)
      }
      shade.face(x + 0.89, -1.988, z - 0.5, w + 0.55, 0, 0, 0, 0, -d - 0.48, white)
    }
    tiles.emit(scene, stone(grain, color), true)
  }
  if(night) glow.emit(scene,new THREE.MeshBasicMaterial({vertexColors:true}))
  floor.emit(scene, stone(grain, night?0x14213b:0x92a3b1))
  wall.emit(scene, stone(grain, white, true))
  steel.emit(scene, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.59, metalness: 0.12 }), true)
  print.emit(scene, lettering(runs))
  shade.emit(scene, shadow())
}
