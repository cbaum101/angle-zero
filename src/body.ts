import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Guard } from './guard'
import { clamp, type Actor } from './sim'
import { type Field } from './field'

// The camera sits just ahead of the hips. A separate, capped waist connects
// the articulated legs while the full upper body casts shadows only.
function panel(
  color: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  r: number,
  angle = 0,
) {
  const g = new RoundedBoxGeometry(w, h, d, 1, r)
  g.rotateX(angle)
  g.translate(x, y, z)
  const c = new T.Color(color)
  const col = new Float32Array(g.attributes.position.count * 3)
  for (let i = 0; i < col.length; i += 3) c.toArray(col, i)
  g.setAttribute('color', new T.BufferAttribute(col, 3))
  // World-scale fabric UVs avoid a stretched atlas across the jacket cap.
  const p = g.attributes.position,
    uv = g.attributes.uv
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 410, (p.getZ(i) + p.getY(i) * 0.23) / 980 + 0.72)
  return g
}
function webbing() {
  const pieces: T.BufferGeometry[] = []
  const piece = (...args: Parameters<typeof panel>) => pieces.push(panel(...args))
  piece(0x303845, 0, 18, 0, 381, 178, 214, 64)
  piece(0x171a21, 0, 77, 2, 389, 73, 236, 32)
  piece(0x424c56, 0, 80, 119, 119, 67, 34, 8, 0.2)
  piece(0x19212c, 0, 113, 121, 84, 7, 19, 3, 0.16)
  piece(0x87939d, 0, 117, 124, 40, 5, 10, 2, 0.16)
  piece(0x161921, 0, 81, 135, 87, 49, 18, 5, 0.2)
  piece(0x82919d, 0, 90, 143, 49, 11, 8, 2, 0.2)
  for (const side of [-1, 1]) {
    piece(0x303846, side * 123, 70, 95, 83, 110, 74, 10, 0.18)
    piece(0x202633, side * 123, 109, 105, 91, 46, 73, 8, 0.18)
    piece(0x475160, side * 123, 86, 140, 22, 67, 11, 3, 0.18)
  }
  piece(0x263040, 0, 157, -46, 361, 169, 254, 53, -0.12)
  piece(0x172131, 0, 207, -157, 369, 120, 184, 38)
  for (const s of [-1, 1]) piece(0x161c24, 104 * s, 174, 81, 39, 130, 22, 8, -0.15)
  piece(0x171c25, 0, 149, 102, 227, 49, 17, 6, -0.2)
  return mergeGeometries(pieces)
}

// The camera looks across the instep at close range. Preserve the original
// sole height, narrowing the toe and stitching a tongue into the boot upper.
function detailBoot(source: T.BufferGeometry) {
  const base = source.toNonIndexed()
  const pos = base.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const t = clamp((pos.getZ(i) - 95) / 103, 0, 1)
    const x = pos.getX(i)
    pos.setX(i, x * (1 - 0.17 * t * t))
    pos.setZ(i, pos.getZ(i) - t * t * x * x * 0.0034)
  }
  const parts = [base, panel(0x1b222e, 0, 41, 106, 95, 20, 98, 8, 0.62)]
  for (let i = 0; i < 4; i++) {
    const g = panel(0x556072, 0, 0, 0, 77, 6, 7, 2)
    g.rotateY(i % 2 ? 0.1 : -0.1)
    g.rotateX(0.62)
    g.translate(0, 72 - i * 9, 86 + i * 13)
    parts.push(g)
  }
  return mergeGeometries(parts)
}

// Faint contact patch underneath the sole remains useful when shadows are off.
function contactPatch() {
  const p = new Uint8Array(32 * 32 * 4)
  for (let y = 0; y < 32; y++)
    for (let x = 0; x < 32; x++) {
      const d = Math.hypot(x - 15.5, y - 15.5)
      p[4 * (y * 32 + x) + 3] = Math.round(116 * clamp((16 - d) / 8, 0, 1))
    }
  const map = new T.DataTexture(p, 32, 32)
  map.magFilter = T.LinearFilter
  map.needsUpdate = true
  const patch = new T.Mesh(
    new T.PlaneGeometry(326, 457),
    new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
  )
  patch.rotation.x = -Math.PI / 2
  return patch
}

// Match the bind-pose vector of each leg segment to its target, keeping the
// calf and padded thigh joined as the knee flexes. Units are millimeters.
const from = new T.Vector3(),
  to = new T.Vector3()
function segment(
  mesh: T.Object3D,
  x: number,
  y: number,
  z: number,
  dx: number,
  dy: number,
  dz: number,
  side: number,
  thigh: boolean,
) {
  const bindY = thigh ? -409 : -394
  const bindX = side * (thigh ? 53 : 36)
  const bindZ = thigh ? (side < 0 ? 105 : -22) : -83
  const sy = Math.max(
    0.5,
    Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - bindX * bindX - bindZ * bindZ)) / -bindY,
  )
  mesh.position.set(x, y, z)
  mesh.scale.y = sy
  mesh.quaternion.setFromUnitVectors(
    from.set(bindX, bindY * sy, bindZ).normalize(),
    to.set(dx, dy, dz).normalize(),
  )
}

export class FirstPersonBody {
  root = new T.Group()
  private rig = new Guard().root.children[0]
  private legs = [-1, 1].map((side) => ({
    side,
    patch: contactPatch(),
    thigh: this.rig.getObjectByName('thigh' + side)!,
    shin: this.rig.getObjectByName('shin' + side)!,
    boot: this.rig.getObjectByName('boot' + side)!,
  }))
  private phase = 0
  private motion = 0
  private upper: T.Object3D[] = []
  private waist = new T.Mesh(webbing())
  private contact = 1
  constructor() {
    this.root.add(this.rig)
    const shadowOnly = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false })
    const kit = (this.legs[0].thigh as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>).material.clone()
    kit.color.setScalar(2.25)
    kit.emissive.setHex(0x191e29)
    kit.roughness = 0.87
    for (const mesh of this.rig.children) {
      if (!/^(shin|boot|thigh)/.test(mesh.name)) {
        this.upper.push(mesh)
        ;(mesh as T.Mesh).material = shadowOnly
      } else {
        ;(mesh as T.Mesh).material = kit
        ;(mesh as T.Mesh).receiveShadow = false
        if (mesh.name.startsWith('boot')) {
          const boot = mesh as T.Mesh
          boot.geometry = detailBoot(boot.geometry)
        }
      }
    }
    this.waist.material = kit
    this.rig.add(this.waist, ...this.legs.map((l) => l.patch))
  }
  update(p: Actor, dt: number, field: Field | undefined, x: number, y: number, z: number, shadow: boolean) {
    this.root.visible = !!p.hp && (p.pitch < -0.3 || shadow)
    if (!this.root.visible) return
    const crouch = clamp((1.61 - p.eye) / 0.59, 0, 1)
    this.root.position.set(x, y, z)
    this.root.rotation.y = p.yaw + Math.PI
    this.motion += ((p.ground ? clamp(p.speed / 4.5, 0, 1) : 0) - this.motion) * (1 - Math.exp(-22 * dt))
    const forward = -(Math.sin(p.yaw) * p.vx + Math.cos(p.yaw) * p.vz)
    this.phase += dt * p.speed * 4 * (forward < -0.1 ? -1 : 1)
    // Keep the visible kit inside the nearest wall. The collision radius
    // guarantees 330 mm of clearance, even during a running stride.
    let clearance = 0.57
    if (field && !field.free(x, z, y, clearance)) {
      let lo = 0.33,
        hi = clearance
      for (let i = 0; i < 4; i++) {
        const mid = (lo + hi) * 0.5
        if (field.free(x, z, y, mid)) lo = mid
        else hi = mid
      }
      clearance = lo
    }
    this.contact = Math.min(clearance / 0.57, 1 - (1 - this.contact) * Math.exp(-22 * dt))
    this.rig.scale.set(0.001 * this.contact, 0.001, 0.001 * this.contact)
    const drop = crouch * 332 + this.motion * 45
    for (const mesh of this.upper) {
      mesh.visible = shadow
      mesh.position.y = ({ head: 1537, visor: 1537, arms: 1424, rifle: 1424, torso: 0 }[mesh.name] ?? 0) - drop
    }
    const hy = 915 - drop,
      hz = -292 + crouch * 33
    this.waist.visible = p.pitch < -0.55
    this.waist.position.set(0, hy, hz)
    for (const { side, thigh, shin, boot, patch } of this.legs) {
      const lift = this.motion * Math.max(0, side * Math.cos(this.phase)) ** 2 * 98
      const stride = side * Math.sin(this.phase) * this.motion * 151
      const ax = side * (210 + 32 * crouch),
        ay = 108 + lift,
        az = 56 - side * 37 + stride
      const kx = side * (175 + 94 * crouch),
        ky = 505 - 57 * crouch + lift * 0.6,
        kz = -136 + 112 * crouch + stride * 0.55 - side * 27
      const hx = side * 101
      segment(thigh, hx, hy, hz, kx - hx, ky - hy, kz - hz, side, true)
      segment(shin, kx, ky, kz, ax - kx, ay - ky, az - kz, side, false)
      boot.position.set(ax, ay, az)
      boot.rotation.set(lift * 0.001, side * 0.035, 0)
      patch.visible = p.ground && p.pitch < -0.32
      patch.position.set(ax, 1.6, az + 48)
      patch.material.opacity = 1 - lift * 0.008
    }
  }
}
