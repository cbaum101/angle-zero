import type { Actor, Match } from './sim.ts'

// x is the plane of the rungs. d is the direction from the player to the wall.
export const ladders = [
  { map: 2, x: 5.2, z: -14.6, d: 1, low: 0.12, high: 5.72, exit: 0.75 },
  { map: 2, x: -18.24, z: -14.8, d: 1, low: 0.12, high: 5.52, exit: 0.75 },
  { map: 4, x: 5.02, z: 2.4, d: -1, low: 0.02, high: 4.68, exit: 0.46 },
  { map: 4, x: -5.02, z: -2.4, d: 1, low: 0.02, high: 4.68, exit: 0.46 },
  { map: 5, x: -6.4, z: 0, d: -1, low: 0, high: 6.24, exit: 0.75 },
]
const grip = 0.42
function nearby(m: Match, a: Actor) {
  if (!m.field.terrain || !a.ground) return -1
  return ladders.findIndex((l) => {
    if (l.map !== m.map || Math.abs(a.z - l.z) > 0.42) return false
    const u = (a.x - l.x) * l.d
    return (
      (Math.abs(a.y - l.low) < 0.24 && u >= -0.74 && u < -0.22) ||
      (Math.abs(a.y - l.high) < 0.15 && u >= -0.1 && u < l.exit + 0.18)
    )
  })
}
export function ladderHint(m: Match) {
  const a = m.player
  if (!a.hp || m.wait || m.over || m.hop || m.horde || m.sceneId === 3) return ''
  if (a.ladder >= 0) return (a.ladderSign === 1 ? 'W up · S down' : 'W down · S up') + ' · Space to drop'
  const i = nearby(m, a)
  if (i < 0) return ''
  return a.y > ladders[i].high - 0.15
    ? 'Ladder · Walk toward the edge to descend'
    : 'Ladder · Face the rungs and hold W'
}
export function climb(m: Match, a: Actor, dt: number) {
  const input = Number(m.keys.has('KeyW')) - Number(m.keys.has('KeyS'))
  if (a.ladder < 0) {
    if (!input || m.keys.has('Space') || !a.ground || m.sceneId === 3 || m.horde) return false
    const i = nearby(m, a)
    if (i < 0) return false
    const l = ladders[i],
      toward = -Math.sin(a.yaw) * l.d
    const top = a.y > l.high - 0.15
    if ((top ? -1 : 1) * toward * input < 0.65) return false
    a.ladder = i
    a.ladderSign = Math.sign(toward)
  }
  const l = ladders[a.ladder]
  const u = (a.x - l.x) * l.d
  if (m.keys.has('Space')) {
    a.ladder = -1
    a.vx = 0
    a.vy = 0
    a.ground = false
    return false
  }
  a.lastX = a.x
  a.lastY = a.y
  a.lastZ = a.z
  a.vx = a.vy = a.vz = 0
  a.ground = false
  const dir = input * a.ladderSign
  if (!dir) return true
  // Move to the rungs before rising. Clear the edge before stepping off.
  const next = (a: number, b: number) => a + Math.max(-dt * 3.3, Math.min(dt * 3.3, b - a))
  const z = next(a.z, l.z)
  let y = a.y,
    v = u
  if (dir > 0 && a.y >= l.high - 0.0001) v = next(u, l.exit)
  else if (Math.abs(u + grip) > 0.0001 || Math.abs(a.z - l.z) > 0.0001) v = next(u, -grip)
  else y = next(a.y, dir > 0 ? l.high : l.low)
  const x = l.x + v * l.d
  if (!m.field.fits(x, z, y, 0.33, a.eye + 0.17)) return true
  if (
    m.actors.some((b) => b !== a && b.hp && Math.abs(b.y - y) < 1.78 && Math.hypot(b.x - x, b.z - z) < 0.65)
  )
    return true
  a.vy = (y - a.y) / dt
  a.x = x
  a.z = z
  a.y = y
  if (
    (dir > 0 && v >= l.exit - 0.0001 && y >= l.high - 0.0001) ||
    (dir < 0 && y <= l.low + 0.0001 && v <= -grip + 0.0001)
  ) {
    a.ladder = -1
    a.ground = true
    a.vy = 0
  }
  return true
}
