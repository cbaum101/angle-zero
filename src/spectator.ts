import type { Actor, Match } from './sim.ts'

// No free camera or enemy POV. Keep the death recap for the first 1.85 seconds.
export class SquadView {
  private match?: Match
  target?: Actor
  yaw = 0
  pitch = 0
  private eligible(m: Match) {
    return m.mode === 3 && !!m.objective && !m.player.hp && m.player.dead >= 1.85 && !m.over && !m.wait
  }
  private find(m: Match, direction: number) {
    const actors = m.actors
    const from = this.target?.id ?? 0
    this.target = undefined
    for (let i = 1; i <= actors.length; i++) {
      const a = actors[(from + direction * i + actors.length) % actors.length]
      if (a.id && a.hp > 0 && m.friendly(m.player, a)) {
        this.target = a
        this.yaw = a.yaw
        this.pitch = a.pitch
        break
      }
    }
  }
  cycle(code: string) {
    const m = this.match
    if (!m || !this.eligible(m)) return false
    if (code !== 'ArrowRight' && code !== 'ArrowLeft') return false
    this.find(m, code === 'ArrowLeft' ? -1 : 1)
    return true
  }
  update(m: Match, dt: number) {
    if (!this.eligible(m)) {
      this.match = this.target = undefined
      return
    }
    if (this.match !== m) {
      this.match = m
      this.target = undefined
      m.clear()
    }
    // Do not carry an attempted jump into the next round.
    m.keys.delete('Space')
    if (!this.target?.hp || !m.friendly(m.player, this.target)) this.find(m, 1)
    if (this.target) {
      const difference = this.target.yaw - this.yaw
      const rate = 1 - Math.exp(-dt * 18)
      this.yaw += Math.atan2(Math.sin(difference), Math.cos(difference)) * rate
      this.pitch += (this.target.pitch - this.pitch) * rate
    }
    return this.target
  }
}
