import type { Match } from './sim.ts'

// [player and target x, player z, target z] for NOVA and ROGUE.
// Each practice lane needs level footing and a clear shot from both edges.
const lanes = [
  [[0, 8.5, 2.5], [0, -8.5, -2.5]], // Crossline
  [[0, 9, 3], [0, -9, -3]], // Relay Yard
  [[-2, 8, 2], [2, -8, -2]], // City
  [[-4.5, 12.5, 6.5], [4.5, -12.5, -6.5]], // Jungle
  [[0, 14, 5], [-0.5, -11, -5]], // Winter
  [[4.5, 7.5, 2.5], [-6, -7, -1]], // Paradise
  [[-7, 20, 14.5], [7, -20, -15]], // Construction
  [[-0.5, 10, 4], [0, -9, -3]], // Dust II
  [[0, 9, 3], [0, -9, -3]], // Showdown
] as const

// A drill rep starts with an actual lateral run, never a key press against
// a wall. Sample after movement, just before the weapon tests its spread.
export class StrafeDrill {
  attempts = 0
  hits = 0
  streak = 0
  best = 0
  phase: 'start' | 'brake' | 'fire' = 'start'
  message = ''
  private until = 0
  private at = 0
  private direction = 0
  private blocked = 0
  private reversed = false

  place(m: Match) {
    const [x, z, targetZ] = lanes[m.map][m.side]
    const bot = m.actors[1]
    m.player.spawn({ x, z, y: m.field.floor(x, z) })
    bot.spawn({ x, z: targetZ, y: m.field.floor(x, targetZ) })
    bot.shield = 0
    m.player.yaw = Math.atan2(0, z - targetZ)
    bot.yaw = m.player.yaw + Math.PI
    if (m.slot === 2) m.switch(0)
    this.phase = 'start'
  }

  sample(m: Match) {
    const p = m.player
    if (m.elapsed >= this.until) this.message = ''
    if (m.slot === 2 || m.reload || !p.ground || p.ladder >= 0 || !p.hp) {
      this.phase = 'start'
      return
    }
    const lateral = (p.vx * Math.cos(p.yaw) - p.vz * Math.sin(p.yaw)) / m.runSpeed
    const input = +m.keys.has('KeyD') - +m.keys.has('KeyA')
    if (input !== this.blocked) this.blocked = 0
    if (this.phase === 'fire') {
      if (m.elapsed - this.at > 0.24 || m.movementError > 0) {
        this.score(m, false, 'Late')
      }
    }
    if (this.phase === 'brake') {
      if (input === -this.direction) this.reversed = true
      if (!m.movementError) {
        if (!this.reversed) this.score(m, false, 'Tap the opposite key')
        else {
          this.phase = 'fire'
          this.at = m.elapsed
        }
      }
    }
    if (input !== this.blocked && input * lateral >= 0.55 && this.phase === 'start') {
      this.reversed = false
      this.direction = input
      this.phase = 'brake'
    }
  }

  shot(m: Match, hit: boolean) {
    if (this.phase === 'brake') this.score(m, false, 'Early')
    else if (this.phase === 'fire') {
      const delay = Math.round((m.elapsed - this.at) * 1000)
      this.score(m, hit, hit ? 'Hit · +' + delay + ' ms' : 'Miss')
      return hit
    }
    return false
  }

  private score(m: Match, hit: boolean, message: string) {
    // Holding a key through a burst counts as one run, even for automatic weapons.
    this.blocked = this.direction
    this.attempts++
    if (hit) {
      this.hits++
      this.best = Math.max(this.best, ++this.streak)
    } else this.streak = 0
    this.phase = 'start'
    this.message = message
    this.until = m.elapsed + 1.25
  }
}
