import { Actor, type Match } from './sim.ts'
import { Field, distance } from './field.ts'
import { depotBoxes, shops } from './depot.ts'
export const warehouseField = new Field(18, 22, depotBoxes)
export class Horde {
  field = warehouseField
  wave = 0
  power = 100
  rest = 0
  station = new Actor(10)
  underAttack = 0
  cash = 500
  hasPrimary = false
  upgraded = false
  notice = ''
  until = 0
  boss = 0
  reserves = 0
  nextSpawn = 0
  windup = 0
  private cooldown = 0
  private charge = 0
  private rushX = 0
  private rushZ = 0
  kind(id: number) {
    if (id === this.boss) return this.wave === 5 ? 'Warden' : 'Brute'
    return ['Walker', 'Runner', 'Armored'][id % 3]
  }
  get warning() {
    return this.windup > 0 && this.boss && this.game.actors[this.boss]?.hp
      ? this.wave === 5
        ? 'Shockwave · Back away!'
        : 'Charge · Sidestep!'
      : ''
  }
  remoteShot?: (id: number, head: boolean, amount: number, slot: number) => void
  repairRequest?: () => void
  final?: () => void
  constructor(
    public game: Match,
    public coop = false,
    public guest = false,
  ) {
    game.horde = this
    this.station.spawn({ x: 0, z: -5 })
    game.player.spawn({ x: guest ? 2 : -2, z: 3 })
    game.player.yaw = 0
    game.slot = 1
    if (coop) {
      const partner = game.actors[1]
      partner.side = game.side
      partner.spawn({ x: guest ? -2 : 2, z: 3 })
      partner.yaw = 0
    }
    this.start()
  }
  get first() {
    return this.coop ? 2 : 1
  }
  get partner() {
    return this.coop ? this.game.actors[1] : undefined
  }
  get left() {
    return this.reserves + this.game.actors.reduce((n, a) => n + Number(a.id >= this.first && a.hp > 0), 0)
  }
  start() {
    this.wave++
    this.reserves = 2 * (this.wave - 1)
    this.nextSpawn = 1.2
    this.windup = this.charge = 0
    this.cooldown = 2
    this.boss = this.wave === 3 || this.wave === 5 ? this.first : 0
    const m = this.game
    const live = [m.player, this.station]
    if (this.partner) live.push(this.partner)
    for (const a of m.actors.slice(this.first)) {
      a.side = 1 - m.side
      a.alias = this.kind(a.id)
      if (a.id > this.wave + 4 + (this.coop ? 2 : 0)) {
        a.hp = 0
        a.dead = 2
        continue
      }
      this.spawn(a, live)
      live.push(a)
    }
    for (const a of m.actors.slice(0, this.first)) {
      if (!a.hp) {
        if (!a.id) m.fresh()
        a.spawn({ x: a.id ? 2 : -2, z: 3 })
        a.yaw = 0
      } else a.hp = Math.min(100, a.hp + 25)
    }
    this.refill()
  }
  private spawn(a: Actor, live: Actor[]) {
    a.spawn(this.field.safest(live))
    a.eye = this.boss === a.id ? 2.06 : 1.61
    const type = this.kind(a.id)
    const hp = (42 + this.wave * 14) * (type === 'Runner' ? 0.75 : type === 'Armored' ? 1.45 : 1)
    a.hp = Math.round((a.id === this.boss ? (this.wave === 5 ? 820 : 420) : hp) * (this.coop ? 1.5 : 1))
    a.shield = 0
  }
  refill() {
    for (const i of [0, 1]) this.game.reserve[i] = this.game.spec(i).reserve
  }
  reward(head: boolean, kill: boolean, boss: boolean) {
    this.cash += 10 + (kill ? (boss ? 500 : head ? 160 : 100) : 0)
  }
  say(text: string) {
    this.notice = text
    this.until = this.game.elapsed + 1.6
  }
  get shop() {
    return shops.find(
      (s) =>
        distance(this.game.player, s) < 2.6 &&
        (this.game.player.x - s.x) * Math.sin(s.yaw) + (this.game.player.z - s.z) * Math.cos(s.yaw) > 0,
    )
  }
  get prompt() {
    const m = this.game
    if (!m.player.hp) return 'Down · Return next wave if your partner survives'
    if (this.warning) return this.warning
    if (m.elapsed < this.until) return this.notice
    if (distance(m.player, this.station) < 2.2)
      return this.power >= 100 ? 'Generator stable' : 'E  /  Repair +30  ·  $250'
    const s = this.shop
    if (!s) return ''
    if (s.id === 'forge' && (!this.hasPrimary || this.upgraded))
      return this.upgraded ? 'Overdrive active' : 'Buy a wall weapon first'
    if (this.hasPrimary && m.loadout[0]?.id === s.id) return 'E  /  Refill ' + s.label + '  ·  $200'
    return 'E  /  ' + (s.id === 'forge' ? 'Overdrive · 2× damage' : s.label) + '  ·  $' + s.price
  }
  use() {
    const m = this.game
    if (!m.player.hp || m.over || !m.netReady) return
    if (distance(m.player, this.station) < 2.2) {
      if (this.power === 100) return
      if (this.cash < 250) return this.say('Need $250')
      if (this.repairRequest) return this.repairRequest()
      this.power = Math.min(100, this.power + 30)
      this.cash -= 250
      this.say('Generator repaired')
      return
    }
    const s = this.shop
    if (!s) return this.say('Look for glowing wall outlines')
    const ammo = this.hasPrimary && s.id === m.loadout[0]?.id
    const cost = ammo ? 200 : s.price
    if (s.id === 'forge' && (!this.hasPrimary || this.upgraded)) return
    if (this.cash < cost) return this.say('Need $' + (cost - this.cash) + ' more')
    if (s.id === 'forge') {
      this.upgraded = true
      this.say('Overdrive · 2× damage')
    } else if (ammo) {
      if (m.ammo[0] === m.spec(0).mag && m.reserve[0] === m.spec(0).reserve) return this.say('Ammo full')
      this.say('Ammunition restored')
    } else {
      if (!m.weapon(s.id)) return
      this.hasPrimary = true
      this.upgraded = false
      this.say(s.label + ' equipped')
    }
    m.ammo[0] = m.spec(0).mag
    m.reserve[0] = m.spec(0).reserve
    this.cash -= cost
    m.emit('switch', m.player)
  }
  tick(t: number) {
    if (this.guest) return
    this.underAttack = Math.max(0, this.underAttack - t)
    const m = this.game
    if ((!m.player.hp && !this.partner?.hp) || !this.power || (!this.left && this.wave === 5)) {
      m.finish()
      m.victory = !!((m.player.hp || this.partner?.hp) && this.power)
      this.final?.()
    } else if (this.reserves && (this.nextSpawn -= t) <= 0) {
      // Reuse fallen regulars only after their death animation. Preserve
      // actor IDs and the fixed network/render budget, never reuse a boss.
      const slot = m.actors.find((a) => a.id >= this.first && a.id !== this.boss && !a.hp && a.dead >= 1.2)
      if (slot) {
        this.spawn(slot, [this.station, ...m.actors.filter((a) => a.hp)])
        this.reserves--
        this.nextSpawn = 1.2
      }
    } else if (!this.left) {
      if (!this.rest) this.rest = 5
      else if ((this.rest -= t) <= 0) {
        this.rest = 0
        this.start()
      }
    }
  }
  chase(a: Actor, t: number) {
    const m = this.game
    const p =
      this.partner?.hp && (!m.player.hp || distance(a, this.partner) < distance(a, m.player))
        ? this.partner
        : m.player
    const target = a.id !== this.boss && a.id % 4 === 0 && distance(a, p) > 6 ? this.station : p
    const dx = target.x - a.x,
      dz = target.z - a.z,
      d = Math.hypot(dx, dz)
    const seen = m.visible(a, target)
    const goal = target === this.station ? { x: 0, z: a.z < -5 ? -6.15 : -3.85 } : target
    if ((a.plan -= t) <= 0 || a.target !== target.id) {
      a.target = target.id
      a.goal = m.field.route(a, goal)
      a.plan = 0.2
    }
    const boss = a.id === this.boss
    if (boss) {
      const slam = this.wave === 5
      this.cooldown -= t
      if (this.charge > 0) {
        this.charge -= t
        a.vx = this.rushX * 9
        a.vz = this.rushZ * 9
        m.move(a, t)
        for (const survivor of m.actors.slice(0, this.first)) {
          if (survivor.hp && !survivor.shield && distance(a, survivor) < 1.55 && m.visible(a, survivor)) {
            m.bite(a, survivor, 30)
            this.charge = 0
            a.cool = 1.3
            break
          }
        }
        return
      }
      if (this.windup > 0) {
        this.windup = Math.max(0, this.windup - t)
        a.vx = a.vz = 0
        if (!this.windup) {
          if (slam) {
            for (const survivor of m.actors.slice(0, this.first))
              if (survivor.hp && !survivor.shield && distance(a, survivor) < 4.8 && m.visible(a, survivor))
                m.bite(a, survivor, 32)
          } else this.charge = 0.8
          a.cool = 1.18
          this.cooldown = 5
        }
        return
      }
      if (this.cooldown <= 0 && seen && (slam ? d < 4.2 : d > 3 && d < 9 && m.field.clear(a, p))) {
        this.windup = slam ? 1.15 : 0.75
        a.yaw = Math.atan2(-dx, -dz)
        this.rushX = dx / Math.max(0.01, d)
        this.rushZ = dz / Math.max(0.01, d)
        a.vx = a.vz = 0
        return
      }
    }
    if (d < (boss ? 1.88 : 1.52) && seen && Math.abs(target.y - a.y) < 1.3) {
      a.vx = a.vz = 0
      if (a.cool <= 0) {
        a.cool = 1.18
        if (target === this.station) {
          this.power = Math.max(0, this.power - 4)
          this.underAttack = 1.3
        } else if (!target.shield && target.hp) m.bite(a, target, boss ? 24 : 12)
      }
    } else {
      const direct = seen && m.field.clear(a, goal)
      const x = direct ? dx : a.goal.x - a.x,
        z = direct ? dz : a.goal.z - a.z
      const speed = boss ? 0.84 : a.alias === 'Runner' ? 1.24 : a.alias === 'Armored' ? 0.79 : 1
      const pace = ((1.9 + 0.36 * this.wave) * speed) / Math.max(0.28, Math.hypot(x, z))
      a.vx = x * pace
      a.vz = z * pace
      for (const b of m.actors) {
        if (b === a || !b.hp) continue
        const bx = b.x - a.x,
          bz = b.z - a.z
        if (Math.hypot(bx, bz) < 0.96) {
          a.vx -= bx * 3 + bz * 2
          a.vz -= bz * 3 - bx * 2
        }
      }
    }
    a.yaw = Math.atan2(-dx, -dz)
    m.move(a, t)
  }
}
