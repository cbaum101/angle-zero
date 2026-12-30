import { Actor, type Match } from './sim.ts'
import { Field, distance } from './field.ts'
import { depotBoxes, perks, shopsAt, survivalGeometry, survivalSites, survivalScenes } from './depot.ts'
import { guns } from './firearms.ts'
const weapons = guns.filter((g) => g.slot === 0)

export const warehouseField = new Field(18, 22, depotBoxes)
const arenas = [warehouseField]
export class Horde {
  get title() {
    return survivalSites[this.site]
  }
  get scene() {
    return survivalScenes[this.site]
  }
  get endless() {
    return this.site !== 0
  }
  get maxHp() {
    return this.perks.has('jug') ? 250 : 100
  }
  get boxPhase() {
    return this.boxUntil
      ? Math.min(
          1,
          Math.max(0, (this.boxUntil - this.game.elapsed) * 4),
          Math.max(0, (this.game.elapsed - this.boxStarted) * 3),
        )
      : 0
  }
  perks = new Set<string>()
  selfRevives = 0
  peerAssist = false
  peerSpeed = false
  partnerJug = false
  partnerRevive = false
  rescue = 0
  assisting = false
  barricade = 0
  rebuild = 0
  private boxStarted = 0
  private boxUntil = 0
  private boxPick = 0
  readonly shops: ReturnType<typeof shopsAt>
  private get rolling() {
    return this.boxUntil && this.game.elapsed < this.boxStarted + 1.6
  }
  private get prize() {
    return weapons[this.boxPick]
  }
  get activePerks() {
    return perks
      .filter((q) => this.perks.has(q.id))
      .map((q) => q.label)
      .join(' · ')
  }
  isDog(id: number) {
    return this.wave > 0 && this.wave % 5 === 0 && id >= this.first && id !== this.boss
  }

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
    if (this.isDog(id)) return 'Hell Hound'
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
    public site = 0,
  ) {
    if (!survivalSites[site]) this.site = 0
    this.shops = shopsAt(this.site)
    this.field = arenas[this.site] ??= new Field(18, 22, survivalGeometry[this.site])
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
    this.reserves = Math.min(30, 2 * (this.wave - 1))
    this.nextSpawn = 1.2
    this.windup = this.charge = 0
    this.cooldown = 2
    this.boss = this.wave % 5 === 3 || this.wave === 5 ? this.first : 0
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
        if (a.id ? this.partnerJug : this.maxHp === 250) a.hp = 250
        a.yaw = 0
      } else a.hp = Math.min(a.id ? (this.partnerJug ? 250 : 100) : this.maxHp, a.hp + 25)
    }
    this.refill()
  }
  private spawn(a: Actor, live: Actor[]) {
    a.spawn(this.field.safest(live))
    a.eye = this.boss === a.id ? 2.06 : this.isDog(a.id) ? 0.84 : 1.61
    const type = this.kind(a.id)
    const hp =
      (42 + this.wave * 14) *
      (this.isDog(a.id) ? 0.62 : type === 'Runner' ? 0.75 : type === 'Armored' ? 1.45 : 1)
    a.hp = Math.round((a.id === this.boss ? (this.wave === 5 ? 820 : 420) : hp) * (this.coop ? 1.5 : 1))
    a.shield = 0
  }
  refill() {
    for (const i of [0, 1]) this.game.reserve[i] = this.game.spec(i).reserve
  }
  supplyKills = 0
  overdriveUntil = 0
  bountyUntil = 0
  get supplyStatus() {
    if (this.coop) return ''
    const left = Math.ceil(Math.max(this.overdriveUntil, this.bountyUntil) - this.game.elapsed)
    return left > 0 ? (this.overdriveUntil > this.game.elapsed ? '2× damage' : '2× cash') + ' · ' + left + 's'
      : (8 - this.supplyKills % 8) + ' to bonus'
  }
  reward(head: boolean, kill: boolean, boss: boolean) {
    const points = 10 + (kill ? (boss ? 500 : head ? 160 : 100) : 0)
    this.cash += points * (this.bountyUntil > this.game.elapsed ? 2 : 1)
    if (this.coop || !kill || ++this.supplyKills % 8) return
    switch ((this.supplyKills / 8) % 4) {
      case 1:
        this.bountyUntil = this.game.elapsed + 20
        this.say('Bounty · Double cash for 20s')
        break
      case 2:
        this.refill()
        this.say('Supply drop · Reserves full')
        break
      case 3:
        this.overdriveUntil = this.game.elapsed + 15
        this.say('Surge · Double damage for 15s')
        break
      default:
        this.power = Math.min(100, this.power + 25)
        this.game.player.hp = this.maxHp
        this.say('Recovery · Health restored and generator repaired')
    }
  }
  say(text: string) {
    this.notice = text
    this.until = this.game.elapsed + 1.6
  }
  get shop() {
    return this.shops.find(
      (s) =>
        distance(this.game.player, s) < 2.6 &&
        (this.game.player.x - s.x) * Math.sin(s.yaw) + (this.game.player.z - s.z) * Math.cos(s.yaw) > 0,
    )
  }
  private canHelp(p: Actor, b: Actor) {
    return !!(p.hp && !b.hp && distance(p, b) < 2.1 && this.game.visible(p, b))
  }
  get prompt() {
    const m = this.game
    if (!m.player.hp) return 'Down · Return next wave if your partner survives'
    if (this.partner && this.canHelp(m.player, this.partner))
      return 'Hold E  /  Revive partner   ' + Math.floor(this.rescue * 100) + '%'
    if (this.warning) return this.warning
    if (m.elapsed < this.until) return this.notice
    if (distance(m.player, this.station) < 2.2)
      return this.power < 100
        ? 'E  /  Repair +30  ·  $250'
        : this.barricade
          ? 'Generator protected · ' + this.barricade + ' boards'
          : 'Hold E  /  Rebuild barricade   ' + Math.floor(this.rebuild * 100) + '%'
    const s = this.shop
    if (!s) return ''
    if (s.id === 'box' && this.boxUntil) {
      if (this.rolling) return 'Rolling · ' + weapons[Math.floor(m.elapsed * 12) % weapons.length].name
      return 'E  /  Take ' + this.prize.name + '  ·  ' + Math.ceil(this.boxUntil - m.elapsed) + 's'
    }
    const perk = perks.find((q) => q.id === s.id)
    if (perk) {
      if (this.perks.has(s.id)) return perk.label + ' · Active'
      if (s.id === 'revive' && this.selfRevives >= 3) return 'Self-revives exhausted'
      return (
        'E  /  ' +
        s.label +
        '  ·  $' +
        (this.coop && s.id === 'revive' ? 1500 : s.price) +
        '  ·  ' +
        (this.coop && s.id === 'revive' ? 'Revive partner twice as fast' : perk.effect)
      )
    }
    if (s.id === 'forge' && (!this.hasPrimary || this.upgraded))
      return this.upgraded ? 'Overdrive active' : 'Buy a wall weapon first'
    if (this.hasPrimary && m.loadout[0]?.id === s.id) return 'E  /  Refill ' + s.label + '  ·  $200'
    return 'E  /  ' + (s.id === 'forge' ? 'Overdrive · 2× damage' : s.label) + '  ·  $' + s.price
  }
  use() {
    const m = this.game
    if (!m.player.hp || m.over || !m.netReady) return
    if (this.partner && this.canHelp(m.player, this.partner)) return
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
    if (s.id === 'box') {
      if (!this.boxUntil) {
        if (this.cash < s.price) return this.say('Need $' + (s.price - this.cash) + ' more')
        this.cash -= s.price
        this.boxStarted = m.elapsed
        this.boxUntil = m.elapsed + 12
        this.boxPick = Math.floor(Math.random() * weapons.length)
        this.until = 0
        return
      }
      if (this.rolling || !m.weapon(this.prize.id)) return
      this.boxUntil = 0
      this.hasPrimary = true
      this.upgraded = false
      m.switch(0)
      m.ammo[0] = this.prize.mag
      m.reserve[0] = this.prize.reserve
      return this.say(this.prize.name + ' equipped')
    }
    if (perks.some((q) => q.id === s.id)) {
      if (this.perks.has(s.id) || (s.id === 'revive' && this.selfRevives >= 3)) return
      const price = s.id === 'revive' && this.coop ? 1500 : s.price
      if (this.cash < price) return this.say('Need $' + (price - this.cash) + ' more')
      this.cash -= price
      this.perks.add(s.id)
      if (s.id === 'jug' && !this.guest) m.player.hp += 150
      this.say(s.label + ' active')
      return
    }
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
      m.switch(0)
      this.upgraded = false
      this.say(s.label + ' equipped')
    }
    m.ammo[0] = m.spec(0).mag
    m.reserve[0] = m.spec(0).reserve
    this.cash -= cost
    m.emit('switch', m.player)
  }
  tick(t: number) {
    const { player: p, keys, elapsed } = this.game
    if (this.boxUntil && elapsed >= this.boxUntil) this.boxUntil = 0
    this.assisting = !!(p.hp && keys.has('KeyE'))
    if (this.guest) return
    const b = this.partner
    if (b) {
      const byHost = this.assisting && this.canHelp(p, b)
      const byPeer = this.peerAssist && this.canHelp(b, p)
      if (byHost || byPeer) {
        const quick = byHost ? this.perks.has('revive') : this.partnerRevive
        this.rescue += t / (quick ? 1.5 : 3)
        if (this.rescue >= 1) {
          const down = byHost ? b : p
          down.dead = 0
          down.hp = byHost ? (this.partnerJug ? 250 : 100) : this.maxHp
          down.shield = 2
          this.rescue = 0
          this.say('Teammate revived')
        }
      } else this.rescue = 0
    } else if (!p.hp && this.power && this.perks.delete('revive')) {
      this.selfRevives++
      p.hp = this.maxHp
      p.dead = 0
      p.shield = 3
      this.game.clear()
      this.say('Back on your feet · ' + (3 - this.selfRevives) + ' self-revives available')
    }
    const localBuild = this.assisting && distance(p, this.station) < 2.2
    const peerBuild = b && this.peerAssist && b.hp && distance(b, this.station) < 2.2
    if (!this.barricade && this.power === 100 && (localBuild || peerBuild)) {
      this.rebuild +=
        (t / 3) * ((localBuild && this.perks.has('speed')) || (peerBuild && this.peerSpeed) ? 1.5 : 1)
      if (this.rebuild >= 1) {
        this.barricade = 3
        this.rebuild = 0
      }
    } else this.rebuild = 0
    this.underAttack = Math.max(0, this.underAttack - t)
    const m = this.game
    if (
      (!m.player.hp && !this.partner?.hp) ||
      !this.power ||
      (!this.endless && !this.left && this.wave === 5)
    ) {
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
        a.cool = this.isDog(a.id) ? 0.86 : 1.18
        if (target === this.station) {
          if (this.barricade) this.barricade--
          else this.power = Math.max(0, this.power - 4)
          this.underAttack = 1.3
        } else if (!target.shield && target.hp) m.bite(a, target, boss ? 24 : 12)
      }
    } else {
      const direct = seen && m.field.clear(a, goal)
      const x = direct ? dx : a.goal.x - a.x,
        z = direct ? dz : a.goal.z - a.z
      const speed = boss ? 0.84 : a.alias === 'Runner' ? 1.24 : a.alias === 'Armored' ? 0.79 : 1
      const pace =
        (this.isDog(a.id) ? 5.4 : Math.min(5, (1.9 + 0.36 * this.wave) * speed)) /
        Math.max(0.28, Math.hypot(x, z))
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
    // Face the path while rounding corners. Blend along the shortest turn
    // to avoid snapping when switching from pursuit to the bite animation.
    const heading = a.speed > 0.6 ? Math.atan2(-a.vx, -a.vz) : Math.atan2(-dx, -dz)
    a.yaw += Math.atan2(Math.sin(heading - a.yaw), Math.cos(heading - a.yaw)) * (1 - Math.exp(-t * 19))
    m.move(a, t)
  }
}
