import { sitesFor } from './combatLayout.ts'
import { distance, teams, type Point } from './field.ts'
import type { Match, Actor } from './sim.ts'
const roundTime = 95
const fuse = 40
const plantTime = 3.2
export class Objective {
  readonly sites: Point[]
  readonly score = [0, 0]
  carrier!: Actor
  bomb?: Point
  drop?: Point
  reason = ''
  site = -1
  using?: Actor
  progress = 0
  constructor(
    private m: Match,
    public kit: boolean,
  ) {
    this.sites = sitesFor(m.field, m.map)
    this.reset()
  }
  reset() {
    this.bomb = this.drop = this.using = undefined
    this.progress = 0
    this.reason = ''
    this.site = -1
    this.m.clock = roundTime
    this.carrier = this.m.actors.find((a) => a.side === 1)!
    this.m.feed.length = 0
  }
  get planted() {
    return !!this.bomb
  }
  private zone(a: Actor) {
    return this.sites.findIndex((p) => distance(a, p) <= 1.95)
  }
  private near(a: Actor, p: Point) {
    return Math.abs(a.y-(p.y??0)) < 0.5 && distance(a, p) <= 1.85 && this.m.field.clear(a, p)
  }
  canUse(a: Actor) {
    if (!a.hp || !a.ground) return false
    if (this.bomb) return !a.side && this.near(a, this.bomb)
    if (this.drop) return !!a.side && this.near(a, this.drop)
    return Math.abs(a.y) <= 0.15 && a === this.carrier && this.zone(a) >= 0
  }
  private win(side: number, reason: string) {
    this.score[side]++
    this.reason = reason
    this.m.endRound(teams[side] + ' wins · ' + reason)
    this.using = undefined
    this.progress = 0
  }
  advance() {
    const m = this.m
    if (this.score.includes(3)) {
      m.victory = this.score[m.side] === 3
      m.over = true
      m.clear()
      return
    }
    m.round++
    m.reset()
    this.reset()
  }
  private hasKit(a: Actor) {
    return a.id ? a.id % 2 === 1 : this.kit
  }
  private duration(a: Actor) {
    return this.bomb ? (this.hasKit(a) ? 5 : 10) : plantTime
  }
  private point(p: Point) {
    return { x: p.x, z: p.z, y: p.y ?? 0 }
  }
  tick(t: number) {
    const m = this.m
    if (m.wait > 0 || m.over) return
    m.clock = Math.max(0, m.clock - t)
    if (!m.actors.some((a) => !a.side && a.hp)) return this.win(1, 'NOVA eliminated')
    if (!this.bomb && !m.actors.some((a) => a.side && a.hp)) return this.win(0, 'ROGUE eliminated')
    if (m.clock < 1e-7) return this.bomb ? this.win(1, 'C4 detonated') : this.win(0, 'Time expired')
    if (!this.bomb && !this.carrier.hp && !this.drop) {
      // If the carrier fell on the gallery, drop to the closest accessible pad.
      const c = this.carrier
      const floor = m.field.floor(c.x,c.z,c.y+0.02)
      const spot = {x:c.x,z:c.z,y:floor}
      const cost = (p: Point) => distance(p,c)+Math.abs((p.y??0)-c.y)
      this.drop = Number.isFinite(floor) && m.field.free(c.x,c.z,floor) &&
        (Math.abs(floor)<0.05 || m.field.nodes.some(p=>distance(p,spot)<1 && m.field.clear(p,spot)))
        ? spot
        : m.field.nodes.reduce((a,b)=>cost(a)<cost(b)?a:b)
    }
    const wants = (a: Actor) =>
      this.canUse(a) &&
      (a.id !== 0 ||
        (m.keys.has('KeyE') &&
          !m.keys.has('Space') &&
          !m.primary &&
          !m.secondary &&
          !m.tap &&
          !m.altTap &&
          !m.swing))
    if (this.drop) {
      const next = m.actors.find(wants)
      if (next) {
        this.carrier = next
        this.drop = undefined
      }
      this.using = undefined
      this.progress = 0
      return
    }
    const user = this.using && wants(this.using) ? this.using : m.actors.find(wants)
    if (this.using !== user) this.progress = 0
    this.using = user
    if (!user) return
    user.lastX = user.x
    user.lastY = user.y
    user.lastZ = user.z
    user.vx = user.vz = user.shield = 0
    if (!user.id) m.inspect = m.reload = m.aim = 0
    this.progress += t / this.duration(user)
    if (this.progress < 1 - 1e-7) return
    if (this.bomb) return this.win(0, 'C4 defused')
    this.site = this.zone(user)
    this.bomb = this.point(user)
    this.progress = 0
    this.using = undefined
    m.clock = fuse
    m.emit('round', user)
  }
  // A carrier or defender pursuing the device uses normal bot pathing and
  // attack checks. Other bots keep their usual combat behaviour.
  destination(a: Actor): Point | undefined {
    if (this.bomb) return !a.side ? this.bomb : undefined
    if (this.drop) return a.side ? this.drop : undefined
    if (a === this.carrier) return this.sites[this.m.round % 2]
    return undefined
  }
  hud() {
    const m = this.m,
      p = m.player
    if (m.wait > 0 || m.over) return m.banner
    const nav = (q: Point) => {
      const d = distance(q, p)
      const bearing = Math.atan2(q.x - p.x, p.z - q.z) + p.yaw
      return (
        ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'][((Math.round((bearing * 4) / Math.PI) % 8) + 8) % 8] +
        ' ' +
        Math.ceil(d) +
        'm'
      )
    }
    const kit = !m.side ? (this.kit ? ' · Kit 5s' : ' · No kit 10s') : ''
    const action = this.bomb ? 'Defuse' : 'Plant'
    if (this.using)
      return (
        (this.using.id ? 'BOT ' + this.using.name : 'Hold E') +
        ' · ' +
        action +
        ' ' +
        Math.floor(this.progress * 100) +
        '% · ' +
        ((1 - this.progress) * this.duration(this.using)).toFixed(1) +
        's'
      )
    if (this.bomb)
      return (
        'C4 live · ' +
        (this.site ? 'B' : 'A') +
        ' ' +
        nav(this.bomb) +
        ' · ' +
        (p.side ? 'Protect' : this.canUse(p) ? 'Hold E to defuse' : 'Defuse') +
        kit
      )
    if (this.drop && p.side) return 'C4 dropped ' + nav(this.drop) + (this.canUse(p) ? ' · E to recover' : '')
    if (this.canUse(p)) return 'Hold E to plant at ' + (this.zone(p) ? 'B' : 'A')
    const verb = !p.side ? 'Defend' : p === this.carrier ? 'Carry C4' : 'Escort ' + this.carrier.name
    return verb + ' · A ' + nav(this.sites[0]) + ' · B ' + nav(this.sites[1]) + kit
  }
}
