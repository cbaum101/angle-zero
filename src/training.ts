import { trainingLane, practiceTarget } from './combatLayout.ts'
import { StrafeDrill } from './strafeDrill.ts'
import type { Match } from './sim.ts'

// Warm-up only. Times are simulation milliseconds, so pausing never penalizes a drill.
export class Training {
  mode = 0
  strafe?: StrafeDrill
  active = false
  start = 0
  next = 0
  last = 0
  best = 0
  hits = 0
  attempts = 0
  feedback = ''
  plot: number[][] = []
  private anchor = [0, 0]
  private time = -10
  private initial = false
  available(m: Match) {
    return m.mode === 2 && m.actors.length === 2
  }
  cycle(m: Match) {
    this.enter(m, (this.mode + 1) % 4)
  }
  toggleStrafe(m: Match) {
    this.enter(m, this.strafe ? 0 : 4)
  }
  private enter(m: Match, mode: number) {
    if (!this.available(m)) return
    if (!this.mode) this.initial = m.moving
    this.mode = mode
    this.active = false
    this.strafe = mode === 4 ? new StrafeDrill() : undefined
    m.moving = this.mode === 1 || (!this.mode && this.initial)
    this.plot = []
    this.time = -10
    this.feedback = ''
    this.last = this.best = this.hits = this.attempts = 0
    m.reset()
    if (this.strafe) return this.strafe.place(m)
    if (this.mode) {
      const sign = m.side ? -1 : 1
      const lane = m.map >= 2 ? trainingLane(m.field, m.side) : undefined
      const bot = m.actors[1]
      m.player.spawn(lane?.start ?? { x: 0, z: sign * 9 })
      bot.spawn(lane?.targets[0] ?? { x: 0, z: sign * 3 })
      m.player.yaw = Math.atan2(m.player.x - bot.x, m.player.z - bot.z)
      bot.shield = 0
      bot.yaw = m.player.yaw + Math.PI
      if (this.mode === 2) this.delay(m, 'Wait for green')
      if (this.mode === 3) bot.hp = 0
    }
  }
  private delay(m: Match, message: string) {
    this.active = false
    this.feedback = message
    this.next = m.elapsed + 0.8 + Math.random() * 1.5
    m.actors[1].hp = 0
  }
  tick(m: Match) {
    if (this.mode !== 2) return
    if (this.active) {
      if (m.elapsed - this.start >= 1.6) {
        this.attempts++
        this.delay(m, 'Too slow')
      }
      return
    }
    if (m.elapsed < this.next) return
    const bot = m.actors[1],
      sign = m.side ? -1 : 1
    const pads = [-2.6, -1.3, 0, 1.3, 2.6].filter(
      (x) => Math.hypot(x - m.player.x, sign * 3 - m.player.z) > 1.15,
    )
    bot.spawn(
      m.map >= 2
        ? practiceTarget(m.field, m.side, m.player, 1.15)
        : { x: pads[Math.floor(Math.random() * pads.length)], z: sign * 3 },
    )
    bot.shield = 0
    this.active = true
    this.start = m.elapsed
  }
  shot(m: Match, yaw: number, pitch: number, hit: boolean) {
    if (this.strafe) return this.strafe.shot(m, hit)
    if (this.mode === 2) {
      this.attempts++
      if (this.active && hit) {
        this.hits++
        this.last = Math.round(1000 * (m.elapsed - this.start))
        this.best = this.best ? Math.min(this.best, this.last) : this.last
        this.delay(m, this.last + ' ms')
      } else this.delay(m, this.active ? 'Miss' : 'Early shot')
    } else if (this.mode === 3) {
      if (m.elapsed - this.time > 0.65 || !this.plot.length) {
        this.plot = []
        this.anchor = [yaw, pitch]
      }
      this.time = m.elapsed
      if (this.plot.length >= 60) this.plot.shift()
      const dx = this.anchor[0] - yaw
      this.plot.push([Math.atan2(Math.sin(dx), Math.cos(dx)), pitch - this.anchor[1]])
    }
  }
  get label() {
    if (this.mode === 2)
      return (
        (this.active ? 'SHOOT' : this.feedback) +
        '   ·   ' +
        this.hits +
        '/' +
        this.attempts +
        ' hits   ·   Best ' +
        (this.best ? this.best + ' ms' : '—')
      )
    if (this.strafe) {
      const drill = this.strafe
      return (
        'Counter-strafe   ·   ' +
        drill.hits +
        '/' +
        drill.attempts +
        '   ·   Streak ' +
        drill.streak +
        '   ·   Best ' +
        drill.best
      )
    }
    if (this.mode === 3) return 'Recoil   ·   Fire a burst   /   Pause to reset'
    return this.mode ? 'Moving target   ·   Track and fire' : 'Free practice'
  }
}
