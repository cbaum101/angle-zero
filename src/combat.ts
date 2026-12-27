import { crossCover, gallery, grade, galleryFloor } from './crossline.ts'
import { primaries } from './firearms.ts'
import type { Match, Actor } from './sim.ts'
import { box, distance, type Field } from './field.ts'
export type GroundGun = {
  x: number
  y: number
  z: number
  yaw: number
  expires: number
  label: string
  model: number
  custom?: string
  sniper: boolean
  mag: number
  reserve: number
}
export type GunMark = {
  x: number
  y: number
  z: number
  nx: number
  ny: number
  nz: number
  time: number
  surface: string
}

// Resolve only rays already intersecting cover. Trace backwards from the nearest
// body to measure thickness along the actual ray, including slanted grazing hits.
export function retention(
  field: Field,
  a: Actor,
  dx: number,
  dy: number,
  dz: number,
  end: number,
  power: number,
) {
  const ex = a.x + dx * end,
    ey = a.view + dy * end,
    ez = a.z + dz * end
  if (field.terrain ? field.terrain.cover(a.x, a.view, a.z, dx, dy, dz) <= end : ey < 0) return 0
  if (Math.abs(ex) >= field.w || Math.abs(ez) >= field.d) return 0
  if (field.galleryHit(a.x,a.view,a.z,dx,dy,dz) <= end) return 0
  let loss = 0
  for (const b of field.boxes) {
    const w = b.w / 2,
      h = b.h / 2,
      d = b.d / 2
    const enter = box(b.x - a.x, h - a.view, b.z - a.z, dx, dy, dz, w, h, d)
    if (enter >= end) continue
    const exit = end - box(b.x - ex, h - ey, b.z - ez, -dx, -dy, -dz, w, h, d)
    if (!Number.isFinite(exit)) return 0
    const thick = Math.max(0, exit - enter)
    const surface = field.surface(
      a.x + dx * (enter + 0.001),
      a.view + dy * (enter + 0.001),
      a.z + dz * (enter + 0.001),
    )
    if (surface === 'concrete') return 0
    loss += surface === 'wood' ? 0.12 + thick * 0.31 : 0.32 + thick * 1.05
    if (loss >= power) return 0
  }
  return loss ? 1 - loss / power : 0
}

export function leaveGun(m: Match, a: Actor, label: string, model: number) {
  const custom = !a.id ? m.loadout[0]?.id : undefined
  const weapon = {
    x: a.x,
    z: a.z,
    y: m.field.floor(a.x, a.z, a.y + 0.01, 0),
    yaw: a.yaw,
    expires: m.elapsed + 18,
    label,
    model,
    custom,
    sniper: !a.id && m.sniper,
    mag: a.id ? 20 : m.ammo[0],
    reserve: a.id ? 30 : m.reserve[0],
  }
  if (m.drops.length >= 16) m.drops.shift()
  m.drops.push(weapon)
}

export function nearby(m: Match) {
  const p = m.player
  if (!p.hp || m.over || m.wait || m.hop || m.objective?.canUse(p)) return
  let nearest = 2.05,
    choice: GroundGun | undefined
  for (const d of m.drops) {
    const range = distance(d, p)
    if (range >= nearest || Math.abs(d.y - p.y) > 1.05 || d.expires <= m.elapsed) continue
    if (m.field.cover(p.x, p.view, p.z, d.x - p.x, d.y + 0.12 - p.view, d.z - p.z) < 0.999) continue
    nearest = range
    choice = d
  }
  return choice
}

export function salvage(m: Match) {
  const gun = nearby(m)
  if (!gun || m.swing) return false
  const previous = {
    label: m.primaryLabel,
    model: m.primaryModel,
    custom: m.loadout[0]?.id,
    sniper: m.sniper,
    mag: m.ammo[0],
    reserve: m.reserve[0],
  }
  const held = Array.from(m.keys)
  if (gun.custom) m.weapon(gun.custom)
  else {
    m.weapon(primaries[gun.model].id)
    m.scavenged = gun.model
  }
  for (const k of held) m.keys.add(k)
  m.ammo[0] = gun.mag
  m.reserve[0] = gun.reserve
  m.reload = m.inspect = m.aim = 0
  m.player.cool = Math.max(m.player.cool, 0.19)
  m.draw = 1
  m.drops.splice(m.drops.indexOf(gun), 1)
  m.drops.push({ ...gun, ...previous, expires: m.elapsed + 18 })
  return true
}

export class DamageHistory {
  amounts = new Uint16Array(30)
  add(id: number, b: Actor, head: boolean, height: number, amount: number) {
    const site = head ? 0 : height - b.y < b.eye * 0.46 ? 2 : 1
    this.amounts[id * 3 + site] += Math.min(b.hp, amount)
  }
  summary(id: number) {
    return (
      ['Head', 'Torso', 'Legs']
        .map((k, i) => (this.amounts[3 * id + i] ? k + ' ' + this.amounts[3 * id + i] : ''))
        .filter(Boolean)
        .join(' · ') || '—'
    )
  }
}

export function markCover(m: Match, a: Actor, dist: number, dx: number, dy: number, dz: number) {
  const x = a.x + dist * dx,
    y = a.view + dist * dy,
    z = a.z + dist * dz
  let nx = 0,
    ny = 0,
    nz = 0
  const field = m.field
  const surface = field.surface(x, y, z)
  const normal = (field as Field & { impactNormal?: { x: number; y: number; z: number } }).impactNormal
  if (normal) {
    nx = normal.x
    ny = normal.y
    nz = normal.z
  } else if (y < 0.001) ny = 1
  else if (Math.abs(x) >= field.w - 0.001) nx = -Math.sign(x)
  else if (Math.abs(z) >= field.d - 0.001) nz = -Math.sign(z)
  else if (field.boxes === crossCover && y <= galleryFloor(x,z,0.001)+0.001) {
    if (x <= gallery.edge+0.001) nx = -1
    else {
      const slope = Math.abs(z)>gallery.flat ? grade*Math.sign(z) : 0
      ny = 1/Math.hypot(1,slope)
      nz = slope*ny
    }
  } else
    for (const b of field.boxes) {
      const X = Math.abs(x - b.x) - b.w / 2,
        Z = Math.abs(z - b.z) - b.d / 2
      if (X > 0.001 || Z > 0.001 || y > b.h + 0.001) continue
      if (y > b.h - 0.001) ny = 1
      else if (X > Z) nx = Math.sign(x - b.x)
      else nz = Math.sign(z - b.z)
      break
    }
  if (!nx && !ny && !nz) return
  if (m.marks.length >= 80) m.marks.shift()
  m.marks.push({
    x: x + 0.007 * nx,
    y: y + 0.007 * ny,
    z: z + 0.007 * nz,
    nx,
    ny,
    nz,
    time: m.elapsed,
    surface,
  })
}
