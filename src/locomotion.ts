// Independent fixed-step controller. Coordinates and velocities are in metres.
// The caller integrates gravity, collision, stair steps and floor contacts.
type Body = { vx: number; vz: number; vy: number; eye: number; yaw: number; ground: boolean }
export const gravity = 19
export const jumpImpulse = 6.95
const stopSpeed = 2.05
const friction = 5.6
const groundAccel = 7.4
const oppositeAccel = 14.0
const airAccel = 12
const airProjection = 0.76
const maxAirSpeed = 8.2
export function locomotion(a: Body, keys: ReadonlySet<string>, dt: number, run: number, headroom = Infinity) {
  if (!(dt > 0)) return
  const duck = keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('KeyC')
  const slow = keys.has('ShiftLeft') || keys.has('ShiftRight')
  a.eye += ((duck ? 1.02 : 1.61) - a.eye) * (1 - Math.exp(-18 * dt))
  // Clamp before horizontal collision checks. Otherwise releasing crouch
  // beneath a stair expands the head into the tread every tick, blocking escape.
  a.eye = Math.min(a.eye, Math.max(1.02, headroom - 0.17))
  const forward = +keys.has('KeyW') - +keys.has('KeyS')
  const right = +keys.has('KeyD') - +keys.has('KeyA')
  const mag = Math.hypot(forward, right)
  const forcedCrouch = a.ground && headroom < 1.78 - 0.001
  const max = run * (duck || forcedCrouch ? 0.37 : slow ? 0.48 : 1)
  // Resolve jumping before friction. Holding space at touchdown carries the
  // previous velocity through the contact rather than dropping a tick of speed.
  if (a.ground && keys.has('Space')) {
    a.ground = false
    a.vy = duck ? 7.45 : jumpImpulse
  }
  if (a.ground) {
    const speed = Math.hypot(a.vx, a.vz)
    const drag = speed ? Math.max(0, 1 - (friction * dt * Math.max(stopSpeed, speed)) / speed) : 0
    a.vx *= drag
    a.vz *= drag
  }
  if (!mag) return
  const c = Math.cos(a.yaw),
    s = Math.sin(a.yaw)
  const x = (right * c - forward * s) / mag,
    z = (-forward * c - right * s) / mag
  const projected = x * a.vx + z * a.vz
  // Faster active braking, then ordinary acceleration on the opposite side of
  // zero. Friction alone takes longer. No instantaneous reversal or aim assist.
  // Air acceleration caps only the component along the key direction.
  const air = !a.ground
  const available = (air ? airProjection : max) - projected
  // Roundoff at right angles must not trigger the stronger counter-strafe impulse.
  const braking = !air && projected < -1e-9
  const accel = air ? (right ? airAccel : 4) : braking ? oppositeAccel : groundAccel
  const impulse = Math.min(Math.max(0, available), accel * dt * (braking ? run : max))
  a.vx += impulse * x
  a.vz += impulse * z
  const speed = Math.hypot(a.vx, a.vz)
  // Walking, ducking or switching weapons must not instantly discard momentum.
  // Excess ground speed drops via friction instead.
  const cap = air ? maxAirSpeed : Math.max(max, Math.hypot(a.vx - impulse * x, a.vz - impulse * z))
  if (speed > cap) {
    a.vx *= cap / speed
    a.vz *= cap / speed
  }
}
