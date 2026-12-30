import { nightPads, pads, type Pad } from './course.ts'
import type { Actor } from './sim.ts'

export type Input = ReadonlySet<string>

const radius = 0.15
const wall = pads[0].w / 2 - radius
const back = pads[0].z + pads[0].d / 2 - radius

const baseSpeed = 6.4,
  maxSpeed = 12,
  flight = 70 / 120
const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(x, max))
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))
const over = (pad: Pad, x: number, z: number) =>
  Math.abs(x - pad.x) < pad.w / 2 + radius && Math.abs(z - pad.z) < pad.d / 2 + radius

// Keep the course independent from the arena floor and combat movement.
// Tick with the same fixed step and yaw convention as the normal controller.
export class HopRun {
  level = 0
  time = 0
  readonly splits: number[] = []
  falls = 0
  standing = 0
  dwell = 0
  resetReason: '' | 'fall' | 'timeout' | 'restart' = ''
  resetAge = Infinity
  started = false
  landed = false
  finished = false
  private previousYaw = 0
  private syncCarry = 0
  private tuck = false
  private tuckAmount = 0
  private launchHeight = 0
  private airTime = 0

  readonly track:Pad[]
  private starts:number[]
  private end:number
  constructor(p: Actor, public readonly night=false) {
    this.track=night?nightPads:pads
    this.starts=this.track.flatMap((p,i)=>p.start?[i]:[])
    const last=this.track[this.track.length-1]
    this.end=last.z-last.d/2+radius
    this.spawn(p, '')
  }

  practice = -1
  train(p: Actor, stage: number) {
    if (this.started || !Number.isInteger(stage) || stage < 0 || stage >= this.starts.length - 1) return
    this.level = this.practice = stage
    this.spawn(p, '')
  }
  reset(p: Actor) {
    if (!this.finished) this.spawn(p, 'restart')
  }

  private spawn(p: Actor, reason: HopRun['resetReason']) {
    this.standing = this.starts[this.level]
    const pad = this.track[this.standing]
    // Align the approach with the first tile on the deeper checkpoint pads.
    p.x = p.lastX = pad.x
    p.y = p.lastY = pad.h
    p.z = p.lastZ = pad.z - (this.level ? 1.1 : 0)
    p.yaw = this.previousYaw = p.pitch = p.vx = p.vy = p.vz = 0
    p.eye = 1.61
    p.ground = true
    this.airTime = this.dwell = this.tuckAmount = 0
    this.syncCarry = 0
    this.landed = this.tuck = false
    this.resetReason = reason
    this.resetAge = reason ? 0 : Infinity
    if (reason === 'fall' || reason === 'timeout') this.falls++
  }

  tick(p: Actor, input: Input, dt: number) {
    if (this.finished || dt <= 0) return
    const pads=this.track, end=this.end
    this.landed = false
    this.resetAge += dt
    p.lastX = p.x
    p.lastY = p.y
    p.lastZ = p.z
    const forward = +input.has('KeyW') - +input.has('KeyS')
    const side = +input.has('KeyD') - +input.has('KeyA')
    const duck = input.has('ControlLeft') || input.has('ControlRight') || input.has('KeyC')
    const slow = input.has('ShiftLeft') || input.has('ShiftRight')
    const jump = p.ground && input.has('Space')
    if (jump || forward || side) this.started = true
    if (this.started) this.time += dt
    if (!pads[this.standing].start) {
      this.dwell += dt
      if (this.dwell > 3 + 1e-7 && over(pads[this.standing], p.x, p.z)) return this.spawn(p, 'timeout')
    }
    const turn = wrap(p.yaw - this.previousYaw)
    this.previousYaw = p.yaw
    // Mouse events may arrive once for several simulation ticks. Spread that
    // turn over up to four ticks without altering the actual look direction.
    // Discard any excess on reversal, key release, braking or landing.
    if (!side || slow || (p.ground && !jump) || side * turn > 0 || side * this.syncCarry > 0) this.syncCarry = 0
    if (side * turn < 0 && !slow && (!p.ground || jump))
      this.syncCarry = clamp(this.syncCarry + turn, (-4 * 6 * dt) / 2.25, (4 * 6 * dt) / 2.25)
    let speed = p.speed
    let direction = Math.atan2(-p.vx, -p.vz)
    if (p.ground && !jump) {
      const groundTarget = forward || side ? baseSpeed * (slow ? 0.45 : duck ? 0.4 : 1) : 0
      speed += clamp(groundTarget - speed, -48 * dt, 40 * dt)
    } else if (slow) speed = Math.max(0, speed - 10 * dt)
    if (forward || side) {
      // The first jump from rest is useful even if W and Space share a tick.
      // Turning into a strafe pumps speed. Looking alone or alternating A/D
      // without turning only redirects the existing momentum.
      const running = speed > 0.1
      if (jump && !slow) speed = Math.max(speed, baseSpeed)
      else if (!p.ground && !slow && speed < baseSpeed) speed = Math.min(baseSpeed, speed + 20 * dt)
      if (this.syncCarry) {
        const applied = clamp(this.syncCarry, (-6 * dt) / 2.25, (6 * dt) / 2.25)
        speed = Math.min(maxSpeed, speed + 2.25 * Math.abs(applied))
        this.syncCarry -= applied
      }
      const wish = p.yaw - Math.atan2(side, forward)
      const arc = 4.8 * dt
      direction = !running || (p.ground && !jump) ? wish : direction + clamp(wrap(wish - direction), -arc, arc)
    }
    p.vx = -Math.sin(direction) * speed
    p.vz = -Math.cos(direction) * speed
    if (jump) {
      this.airTime = 0
      this.launchHeight = p.y
      this.tuck = false
      this.tuckAmount = 0
      p.ground = false
    }
    if (!p.ground) {
      this.airTime += dt
      // Crouching tucks the legs up during the rise. It raises the soles
      // by 45 cm while keeping the normal flat-to-flat rhythm.
      if (duck && this.airTime <= flight * 0.5) this.tuck = true
      const phase = this.airTime / flight
      if (this.tuck) this.tuckAmount = Math.min(1, this.tuckAmount + dt * 12)
      const lift = 0.9 + 0.45 * this.tuckAmount
      p.y = this.launchHeight + 4 * lift * phase * (1 - phase)
      p.vy = (4 * lift * (1 - 2 * phase)) / flight
    }
    p.eye += ((duck || this.tuck ? 1.02 : 1.61) - p.eye) * (1 - Math.exp(-18 * dt))

    p.x = clamp(p.x + p.vx * dt, -wall, wall)
    p.z = clamp(p.z + p.vz * dt, end, back)
    if (Math.abs(p.x) === wall) p.vx = 0
    if (p.z === back || p.z === end) p.vz = 0
    let contact = -1
    // Pad edges are sorted along -Z. Find the first possible contact,
    // including when returning to an earlier tile or resetting far ahead.
    let lo = 0, hi = pads.length
    while (lo < hi) {
      const mid = (lo + hi) >>> 1, pad = pads[mid]
      if (pad.z - pad.d / 2 - radius > p.z) lo = mid + 1
      else hi = mid
    }
    for (let i = lo; i < pads.length; i++) {
      const tile = pads[i]
      if (tile.z + tile.d/2 + radius < p.z) break
      if (!over(tile, p.x, p.z) || p.y > tile.h + 1e-7) continue
      if (p.lastY >= tile.h - 1e-7 && p.vy <= 0) {
        contact = i
        break
      }
      // Solid sides block a low jump; slide along the face until clear.
      if (!over(tile, p.lastX, p.z)) {
        p.x = p.lastX
        p.vx = 0
      } else {
        p.z = p.lastZ
        p.vz = 0
      }
    }
    if (contact !== -1) {
      const tile = pads[contact]
      this.landed = !p.ground
      p.ground = true
      p.y = tile.h
      p.vy = 0
      this.tuck = false
      this.tuckAmount = 0
      if (contact !== this.standing) this.dwell = 0
      this.standing = contact
      if (tile.start && tile.level === this.level + 1) {
        this.level = tile.level
        this.splits.push(this.time)
        this.finished = this.practice >= 0 || contact === pads.length - 1
        if (this.finished) p.vx = p.vz = 0
      }
      if (this.dwell > 3 + 1e-7) this.spawn(p, 'timeout')
    } else if (p.ground) {
      // A walk-off starts at the apex instead of generating a free jump.
      p.ground = false
      this.launchHeight = p.y - 0.9
      this.airTime = flight / 2
    } else if (p.y <= -1.8) this.spawn(p, 'fall')
  }
}
