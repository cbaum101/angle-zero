import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Match } from './sim'
import type { GunMark } from './combat'

// One pooled draw per effect type. The pickup proxy stays simple enough for a
// pile of rifles at a contested spawn and has an accent strip for visibility.
function dropped() {
  const parts = [
    [0, 0, 0.05, 0.4, 0.086, 0.08, 0x283342],
    [-0.3, 0, 0.06, 0.25, 0.074, 0.068, 0x202a34],
    [-0.414, 0, 0.045, 0.038, 0.09, 0.12, 0x111c27],
    [0.31, 0, 0.076, 0.24, 0.028, 0.027, 0x374557],
    [0.43, 0, 0.076, 0.083, 0.042, 0.043, 0x182432],
    [0.02, 0, -0.05, 0.068, 0.062, 0.16, 0x141c25],
    [-0.13, 0, -0.032, 0.052, 0.059, 0.116, 0x384252],
    [0.114, 0.044, 0.069, 0.149, 0.006, 0.02, 0xf9ac39],
    [0.114, -0.044, 0.069, 0.149, 0.006, 0.02, 0xf9ac39],
    [-0.051, 0, 0.116, 0.15, 0.041, 0.036, 0x252635],
    [0, 0, 0.14, 0.049, 0.041, 0.014, 0xc08028],
  ].map(([x, y, z, w, h, d, tint]) => {
    const g = new T.BoxGeometry(w, h, d)
    const c = new T.Color(tint),
      attr = new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3)
    for (let i = 0; i < attr.count; i++) attr.setXYZ(i, c.r, c.g, c.b)
    g.setAttribute('color', attr)
    return g.translate(x, y, z)
  })
  return mergeGeometries(parts)!
}
const group = new T.Group(),
  pose = new T.Object3D(),
  normal = new T.Vector3(),
  zAxis = new T.Vector3(0, 0, 1),
  color = new T.Color()
function instances(g: T.BufferGeometry, m: T.Material, n: number) {
  const batch = new T.InstancedMesh(g, m, n)
  batch.frustumCulled = false
  batch.count = 0
  batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
  group.add(batch)
  return batch
}
const guns = instances(dropped(), new T.MeshLambertMaterial({ vertexColors: true }), 16)
const holes = instances(new T.CircleGeometry(0.031, 9), new T.MeshBasicMaterial({ color: 0x19171a }), 80)
const chips = instances(new T.OctahedronGeometry(), new T.MeshBasicMaterial(), 32)
const brass = instances(
  new T.CylinderGeometry(0.009, 0.01, 0.042, 7),
  new T.MeshStandardMaterial({ color: 0xd29741, metalness: 0.46, roughness: 0.36 }),
  16,
)
const smoke = instances(
  new T.IcosahedronGeometry(1),
  new T.MeshBasicMaterial({ color: 0xbfcad4, transparent: true, opacity: 0.065, depthWrite: false }),
  8,
)
const shells: {
  x: number
  y: number
  z: number
  dx: number
  dz: number
  dy: number
  vx: number
  vz: number
  time: number
  hand: number
  floor: number
}[] = []
let previous: Match | undefined,
  previousMark: GunMark | undefined,
  shots = 0
function put(mesh: T.InstancedMesh) {
  pose.updateMatrix()
  mesh.setMatrixAt(mesh.count++, pose.matrix)
}
function flush(mesh: T.InstancedMesh) {
  mesh.visible = mesh.count > 0
  if (mesh.visible) mesh.instanceMatrix.needsUpdate = true
}
export function drawDrops(m: Match, actors: T.Group, left: boolean) {
  if (!group.parent) actors.add(group)
  if (previous !== m) {
    previous = m
    previousMark = undefined
    shots = 0
    shells.length = 0
    holes.count = 0
    holes.visible = false
  }
  group.visible = !m.hop
  if (m.hop) return
  guns.count = 0
  for (const d of m.drops) {
    pose.position.set(d.x, d.y + 0.05, d.z)
    pose.rotation.set(0, d.yaw, 0)
    pose.scale.set(d.sniper ? 1.25 : 1, 1, 1)
    put(guns)
  }
  flush(guns)
  const last = m.marks.at(-1)
  if (previousMark !== last) {
    previousMark = last
    holes.count = 0
    pose.scale.setScalar(1)
    for (const hit of m.marks) {
      pose.position.set(hit.x, hit.y, hit.z)
      pose.quaternion.setFromUnitVectors(zAxis, normal.set(hit.nx, hit.ny, hit.nz))
      put(holes)
    }
    flush(holes)
  }
  chips.count = 0
  for (let i = m.marks.length - 1; i >= 0 && chips.count < 32; i--) {
    const mark = m.marks[i],
      t = m.elapsed - mark.time
    if (t > 0.22) break
    const { x, y, z, nx, ny, nz, surface } = mark
    const spark = surface === 'metal'
    color.set(spark ? 0xffcb63 : surface === 'wood' ? 0xd08a46 : 0xc4bcb1)
    for (let j = 0; j < 4; j++) {
      const angle = i * 1.7 + j * 2.31,
        speed = spark ? 1.7 : 0.75
      pose.position.set(
        x + (nx + Math.cos(angle) * 0.61) * t * speed,
        y + (ny + 1.15 + Math.sin(angle)) * t - 5 * t * t,
        z + (nz + Math.sin(angle) * 0.61) * t * speed,
      )
      pose.rotation.set(angle, angle + t * 6, angle)
      const size = (1 - t / 0.22) * 0.014
      pose.scale.set(size, spark ? size * 3 : size, size)
      chips.setColorAt(chips.count, color)
      put(chips)
    }
  }
  flush(chips)
  if (chips.count && chips.instanceColor) chips.instanceColor.needsUpdate = true
  const a = m.player
  if (shots !== m.shots) {
    shots = m.shots
    if (m.slot !== 2 && a.hp) {
      const hand = left ? -1 : 1,
        dx = Math.cos(a.yaw) * hand,
        dz = -Math.sin(a.yaw) * hand,
        vx = -Math.sin(a.yaw) * Math.cos(a.pitch),
        vz = -Math.cos(a.yaw) * Math.cos(a.pitch)
      if (shells.length === 16) shells.shift()
      shells.push({
        x: a.x + vx * 0.49 + dx * 0.22,
        y: a.view - 0.145 + Math.sin(a.pitch) * 0.49,
        z: a.z + vz * 0.49 + dz * 0.22,
        dx,
        dz,
        dy: Math.sin(a.pitch),
        vx,
        vz,
        time: m.elapsed,
        hand,
        floor: a.y,
      })
    }
  }
  brass.count = smoke.count = 0
  for (const c of shells) {
    const t = m.elapsed - c.time
    if (t > 1.05) continue
    if (t < 0.37 && smoke.count < 8) {
      pose.position.set(
        c.x + c.vx * 0.4 - c.dx * 0.113,
        c.y + c.dy * 0.4 + t * 0.48,
        c.z + c.vz * 0.4 - c.dz * 0.113,
      )
      pose.scale.setScalar(0.036 + t * 0.225)
      put(smoke)
    }
    const y = c.y + 1.1 * t - 6 * t * t
    if (y < c.floor) continue
    pose.position.set(c.x + c.dx * t * 2.36, y, c.z + c.dz * t * 2.36)
    pose.rotation.set(t * 15, t * 6, c.hand * t * 33)
    pose.scale.setScalar(1)
    put(brass)
  }
  flush(brass)
  flush(smoke)
}
