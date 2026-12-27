import * as T from 'three'
import type { Match, Actor } from './sim'

// A shared ink atlas. Decals are clipped to a single face before placement.
function ink() {
  const sheet = document.createElement('canvas')
  sheet.width = sheet.height = 256
  const c = sheet.getContext('2d')!
  let seed = 8926
  const r = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  for (let i = 0; i < 330; i++) {
    const a = r() * Math.PI * 2,
      d = r() ** 2 * 111
    c.fillStyle = i % 4 ? '#7e0908' : '#b22319'
    c.beginPath()
    c.ellipse(
      128 + d * Math.cos(a),
      128 + d * Math.sin(a),
      1 + r() * 11 * (1 - d / 120),
      1 + r() * 4,
      a,
      0,
      Math.PI * 2,
    )
    c.fill()
  }
  const map = new T.CanvasTexture(sheet)
  map.colorSpace = T.SRGBColorSpace
  return map
}
const root = new T.Group(),
  map = ink(),
  quad = new T.PlaneGeometry()
const pool = Array.from({ length: 36 }, (_, i) => {
  const spray = i < 12
  const mesh = new T.Mesh(
    quad,
    new T.MeshBasicMaterial({
      map,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      side: T.DoubleSide,
      forceSinglePass: true,
    }),
  )
  root.add(mesh)
  mesh.visible = false
  return { mesh, spray, at: 0, size: 1 }
})
let spray = 0,
  stain = 0
const pos = new T.Vector3(),
  dir = new T.Vector3(),
  face = new T.Vector3(),
  up = new T.Vector3(0, 0, 1)
export const blood = {
  root,
  reset() {
    for (const v of pool) v.mesh.visible = false
  },
  hit(m: Match, a: Actor, b: Actor, head: boolean, y: number) {
    dir.set(b.x - a.x, y - a.view, b.z - a.z).normalize()
    pos.set(b.x, y, b.z)
    const burst = pool[spray++ % 12]
    burst.mesh.position.copy(pos).addScaledVector(dir, -0.36)
    burst.mesh.position.y += head ? 0.19 : 0.08
    burst.mesh.quaternion.setFromUnitVectors(up, dir)
    burst.mesh.rotateZ(Math.random() * 6.28)
    burst.mesh.visible = true
    burst.at = m.elapsed
    burst.size = head ? 1.5 : 1.04
    // Trace a short continuation into a nearby wall. Otherwise leave a floor mark.
    let t = m.field.cover(pos.x, y, pos.z, dir.x, dir.y, dir.z)
    if (t > 4.8) {
      dir.set(0, -1, 0)
      t = m.field.cover(pos.x, y, pos.z, 0, -1, 0)
    }
    if (!Number.isFinite(t) || t <= 0.01) return
    pos.addScaledVector(dir, t)
    let margin = 1
    const f = m.field
    face.set(0, 0, 0)
    if (pos.y < 0.001) face.y = 1
    else if (Math.abs(Math.abs(pos.x) - f.w) < 0.001) face.x = -Math.sign(pos.x)
    else if (Math.abs(Math.abs(pos.z) - f.d) < 0.001) face.z = -Math.sign(pos.z)
    else
      for (const o of f.boxes) {
        const dx = o.w * 0.5 - Math.abs(pos.x - o.x),
          dz = o.d * 0.5 - Math.abs(pos.z - o.z),
          dy = o.h - pos.y
        if (Math.min(dx, dy, dz) < -0.001) continue
        if (Math.abs(dx) < 0.001) {
          face.x = Math.sign(pos.x - o.x)
          margin = Math.min(dz, dy, pos.y)
        } else if (Math.abs(dz) < 0.001) {
          face.z = Math.sign(pos.z - o.z)
          margin = Math.min(dx, dy, pos.y)
        } else if (Math.abs(dy) < 0.001) {
          face.y = 1
          margin = Math.min(dx, dz)
        }
        if (face.lengthSq()) break
      }
    if (!face.lengthSq() || margin < 0.07) return
    const mark = pool[12 + (stain++ % 24)]
    mark.mesh.position.copy(pos).addScaledVector(face, 0.021)
    mark.mesh.quaternion.setFromUnitVectors(up, face)
    mark.mesh.rotateZ(Math.random() * 6.28)
    mark.mesh.scale.setScalar(Math.min(margin * 1.65, head ? 1.68 : 1.05))
    mark.mesh.visible = true
    mark.at = m.elapsed
  },
  update(now: number, enabled: boolean) {
    for (const v of pool)
      if (v.mesh.visible) {
        const age = now - v.at
        v.mesh.visible = enabled && age < (v.spray ? 0.31 : 16)
        if (v.spray) v.mesh.scale.setScalar(v.size * (0.55 + age * 2.85))
        v.mesh.material.opacity = v.spray
          ? Math.max(0, 1 - age / 0.31)
          : Math.min(0.85, Math.max(0, (16 - age) * 0.35))
      }
  },
}
