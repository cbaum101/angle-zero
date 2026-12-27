import { Training } from './training.ts'
import type { Objective } from './objective.ts'
import { guns, type Gun } from './firearms.ts'
import { locomotion, gravity } from './locomotion.ts'
import { DamageHistory, leaveGun, salvage, retention, markCover, type GunMark, type GroundGun } from './combat.ts'
import { HopRun } from './bhop.ts'
export const HOP = 4
export const killTargets: readonly number[] = [25, 50, 75, 100]
import { fields, teams, primaryId, primaryNames, distance, box, type Point } from './field.ts'
export const modes = ['1v1 Duel', 'Deathmatch', 'Warm-up', '5v5 Team Deathmatch', 'Bunny Hop'],
  difficulties = ['Beginner', 'Easy', 'Normal', 'Hard', 'Expert']
export const names = ['AR-7', 'S-9 Silent', 'Bayonet', 'Karambit', 'Butterfly'],
  skins = ['Prism Shift', 'Ruby', 'Emerald', 'Sapphire']
export const step = 1 / 120
const specs = [
  { mag: 30, reserve: 90, interval: 0.097, damage: 26, reload: 2.05 },
  { mag: 12, reserve: 48, interval: 0.177, damage: 31, reload: 1.5 },
  { mag: 0, reserve: 0, interval: 0.41, damage: 65, reload: 0 },
]
export const clamp = (x: number, l: number, h: number) => Math.max(l, Math.min(h, x))
const sin = Math.sin,
  cos = Math.cos
export const sniperSpec = { mag: 5, reserve: 20, interval: 1.28, damage: 112, reload: 2.85 }
export const attacks = [
  { duration: 0.42, impact: 0.38, reach: 1.9, damage: 55, arc: 0.58 },
  { duration: 0.65, impact: 0.43, reach: 1.65, damage: 105, arc: 0.08 },
]
export class Actor {
  lastX = 0
  lastY = 0
  lastZ = 0
  x = 0
  y = 0
  z = 0
  yaw = 0
  pitch = 0
  vx = 0
  vz = 0
  vy = 0
  eye = 1.61
  ground = true
  hp = 100
  shield = 0
  kills = 0
  deaths = 0
  cool = 0
  dead = 0
  flash = 0
  foot = 0
  walk = 0
  seen = 0
  plan = 0
  strafe = 1
  target = -1
  goal: Point = { x: 4, z: 0 }
  side = 1
  constructor(public id: number) {}
  get name() {
    return this.id
      ? ['', 'Vector', 'Echo', 'Flux', 'Vesper', 'Rift', 'Cipher', 'Ash', 'Slate', 'Haze'][this.id]
      : teams[this.side]
  }
  get view() {
    return this.eye + this.y
  }
  get speed() {
    return Math.hypot(this.vx, this.vz)
  }
  spawn({ x, z }: Point) {
    const side = this.side
    Object.assign(this, new Actor(this.id), {
      x,
      z,
      side,
      lastX: x,
      lastZ: z,
      kills: this.kills,
      deaths: this.deaths,
      yaw: Math.atan2(x, z),
      shield: 0.92,
    })
  }
}
export type EventKind =
  | 'fire'
  | 'hit'
  | 'head'
  | 'streak'
  | 'down'
  | 'hurt'
  | 'reload'
  | 'switch'
  | 'inspect'
  | 'step'
  | 'land'
  | 'impact'
  | 'round'
type Emit = (kind: EventKind, who: Actor, x?: number, y?: number, z?: number) => void
export class Match {
  training = new Training()
  readonly killTarget: number
  actors: Actor[] = []
  get player() {
    return this.actors[0]
  }
  keys = new Set<string>()
  primary = false
  tap = false
  pressView?: [number, number]
  secondary = false
  slot = 0
  ammo = [30, 12, 0]
  reserve = [90, 48, 0]
  inspect = 0
  reload = 0
  swing = 0
  heavy = false
  altTap = false
  connected = false
  bladeYaw = 0
  bladePitch = 0
  sniper = false
  private magazines = [
    [30, 90],
    [5, 20],
  ]
  recap?: { killer: string; weapon: string; given: number; taken: number; head: boolean }
  drops: GroundGun[] = []
  marks: GunMark[] = []
  received = new DamageHistory()
  inflicted = new DamageHistory()
  medal = ''
  medalUntil = 0
  private lastKill = -Infinity
  private chain = 0
  private given = new Uint16Array(10)
  private taken = new Uint16Array(10)
  objective?: Objective
  hop?: HopRun
  get sceneId() {
    return this.hop ? 2 : this.map
  }
  get field() {
    return fields[this.map]
  }
  scavenged?: number
  loadout: (Gun | undefined)[] = []
  private magazinesById = new Map<string, number[]>()
  get primaryModel() {
    return this.scavenged ?? primaryId(this.side, this.sniper)
  }
  get primaryLabel() {
    return this.loadout[0]?.name ?? primaryNames[this.primaryModel]
  }
  get scoped() {
    return this.slot === 0 && this.sniper && this.aim > 0.66 && this.player.hp > 0
  }
  spec(slot: number) {
    return this.loadout[slot] ?? (this.sniper && slot === 0 ? sniperSpec : specs[slot])
  }
  weapon(id: string) {
    const next = guns.find((g) => g.id === id)
    return next ? this.selectGun(next.slot, next.category === 'Precision', next) : false
  }
  buy(sniper: boolean) {
    return this.selectGun(0, sniper)
  }
  sidearm() {
    return this.selectGun(1, false)
  }
  private selectGun(slot: number, sniper: boolean, next?: Gun) {
    if (this.hop || this.wait || this.over || !this.player.hp || this.swing) return false
    const prev = this.loadout[slot]
    if (!slot) this.scavenged = undefined
    if (prev === next && (slot || sniper === this.sniper)) {
      this.switch(slot)
      return true
    }
    const saved = [this.ammo[slot], this.reserve[slot]]
    if (!prev && !slot) this.magazines[+this.sniper] = saved
    else this.magazinesById.set(prev?.id ?? 'pistol', saved)
    this.loadout[slot] = next
    if (!slot) this.sniper = sniper
    const pool = !next && !slot ? this.magazines[+sniper] : this.magazinesById.get(next?.id ?? 'pistol')
    this.ammo[slot] = pool?.[0] ?? this.spec(slot).mag
    this.reserve[slot] = pool?.[1] ?? this.spec(slot).reserve
    this.clear()
    this.equip(slot)
    return true
  }
  draw = 0
  land = 0
  aim = 0
  recoil = 0
  kickX = 0
  burst = 0
  quiet = 0
  elapsed = 0
  clock = 0
  round = 1
  wait = 0
  banner = ''
  over = false
  shots = 0
  hits = 0
  heads = 0
  headKills = 0
  crouchKills = 0
  streak = 0
  bestStreak = 0
  feed: { killer: Actor; victim: Actor; head: boolean; label: string; icon: number; until: number }[] = []
  blood?: (attacker: Actor, victim: Actor, head: boolean, height: number) => void
  get pistolLabel() {
    return this.loadout[1]?.name ?? (this.side ? 'S-9 Compact' : names[1])
  }
  stairOffset = 0
  hurt = 0
  incoming = 0
  marker = 0
  xp = 0
  victory = false
  constructor(
    public mode: number,
    public difficulty: number,
    public instant: boolean,
    public moving: boolean,
    public emit: Emit = () => {},
    public map = 0,
    public side = 0,
    startSniper = false,
    killTarget = 100,
  ) {
    this.killTarget = mode === 3 && killTargets.includes(killTarget) ? killTarget : 100
    this.actors = Array.from(
      { length: mode === HOP ? 1 : mode === 3 ? 10 : mode === 1 ? 4 : 2 },
      (_, i) => new Actor(i),
    )
    this.sniper = startSniper
    this.actors.forEach((a) => (a.side = (mode === 3 ? a.id >= 5 : a.id) ? 1 - this.side : this.side))
    this.reset()
  }
  friendly(a: Actor, b: Actor) {
    return this.mode === 3 && a.side === b.side
  }
  total(side: number) {
    if (this.objective) return this.objective.score[side]
    return this.actors.reduce((sum, b) => sum + (b.side === side ? b.kills : 0), 0)
  }
  reset() {
    this.drops.length = 0
    this.marks.length = 0
    if (this.mode === HOP) {
      this.slot = 2
      this.fresh()
      this.hop = new HopRun(this.player)
      return
    }
    const sign = this.side ? -1 : 1
    const pair = this.field.pairs[Math.floor(Math.random() * this.field.pairs.length)]
    if (this.mode === 3) {
      // Start in mirrored pairs. Randomise which lane the human occupies.
      const pads = this.field.opening()
      for (let i = 0; i < 5; i++) {
        const q = pads[i]
        this.actors[i].spawn({ x: q.x * sign, z: q.z * sign })
        this.actors[i + 5].spawn({ x: -q.x * sign, z: -q.z * sign })
      }
    } else if (this.mode === 2) {
      // Keep stationary targets centered for aim drills, varying the starting distance.
      this.player.spawn({ x: 0, z: sign * (this.field.d - 2.95 + Math.random() * 1.25) })
      this.actors[1].spawn({ x: this.moving ? (Math.random() < 0.5 ? -4.5 : 4.5) : 0, z: sign * 3 })
    } else {
      this.player.spawn({ x: pair.x * sign, z: pair.z * sign })
      this.actors[1].spawn({ x: -pair.x * sign, z: -pair.z * sign })
      for (let i = 2; i < this.actors.length; i++) this.actors[i].spawn(this.field.safest(this.actors.slice(0, i)))
    }
    this.clock = this.mode === 0 ? 60 : this.mode === 1 ? 180 : 0
    this.wait = 0
    this.banner = ''
    this.fresh()
  }
  press() {
    this.primary = this.tap = true
    this.pressView = [this.player.yaw + this.kickX, this.player.pitch + this.recoil]
  }
  rightPress() {
    this.secondary = true
    if (this.slot === 2) {
      this.altTap = true
      this.pressView = [this.player.yaw + this.kickX, this.player.pitch + this.recoil]
    }
  }
  clear() {
    this.altTap = false
    this.keys.clear()
    this.pressView = undefined
    this.primary = this.tap = this.secondary = false
  }
  fresh() {
    this.scavenged = undefined
    this.magazinesById.clear()
    this.received.amounts.fill(0)
    this.inflicted.amounts.fill(0)
    this.lastKill = -Infinity
    this.medalUntil = 0
    this.given.fill(0)
    this.taken.fill(0)
    this.recap = undefined
    this.clear()
    this.magazines = [
      [specs[0].mag, specs[0].reserve],
      [sniperSpec.mag, sniperSpec.reserve],
    ]
    this.ammo = specs.map((_, i) => this.spec(i).mag)
    this.reserve = specs.map((_, i) => this.spec(i).reserve)
    this.pressView = undefined
    this.tap = false
    this.draw = 1
    this.stairOffset = 0
    this.swing =
      this.reload =
      this.inspect =
      this.recoil =
      this.kickX =
      this.burst =
      this.aim =
      this.hurt =
      this.land =
        0
  }
  switch(n: number) {
    if (this.hop || n === this.slot || this.player.hp <= 0 || this.wait) return
    this.equip(n)
  }
  private equip(n: number) {
    this.slot = n
    this.altTap = false
    this.reload = this.inspect = this.swing = this.aim = this.burst = 0
    this.draw = 1
    this.player.cool = Math.max(this.player.cool, 0.19)
    this.emit('switch', this.player)
  }
  action(code: string) {
    const a = this.player
    if (a.hp <= 0 || this.wait) return
    if (this.hop && code === 'KeyR') this.hop.reset(a)
    if (code === 'KeyE' && !this.objective?.canUse(a)) salvage(this)
    if (code === 'KeyT') this.training.cycle(this)
    if (code === 'KeyQ') this.switch(1)
    if (/^Digit[123]$/.test(code)) this.switch(Number(code.slice(-1)) - 1)
    if (
      code === 'KeyR' &&
      this.slot !== 2 &&
      !this.reload &&
      this.ammo[this.slot] < this.spec(this.slot).mag &&
      this.reserve[this.slot] > 0
    ) {
      this.inspect = 0
      this.reload = 0.001
      this.emit('reload', a)
    }
    if (code === 'KeyF' && !this.reload && !this.swing && !this.primary && !this.inspect) {
      this.inspect = 0.001
      this.emit('inspect', a)
    }
  }
  move(a: Actor, t: number) {
    a.lastX = a.x
    a.lastY = a.y
    a.lastZ = a.z
    const p = a === this.player
    // A grounded step can mount a stair tread, never a crate.
    const reach = a.y + (a.ground ? 0.225 : 0)
    const ok = (x: number, z: number) =>
      this.field.free(x, z, reach) &&
      !this.actors.some(
        (b) => a !== b && b.hp > 0 && Math.abs(a.y - b.y) < 1.8 && Math.hypot(x - b.x, z - b.z) < 0.65,
      )
    if (ok(a.x + a.vx * t, a.z)) a.x += a.vx * t
    else a.vx = 0
    if (ok(a.x, a.z + a.vz * t)) a.z += a.vz * t
    else a.vz = 0
    let floor = 0
    for (const o of this.field.boxes)
      if (o.h <= reach + 0.001 && Math.abs(a.x - o.x) < o.w * 0.5 + 0.33 && Math.abs(a.z - o.z) < o.d * 0.5 + 0.33)
        floor = Math.max(floor, o.h)
    if (p) this.stairOffset *= Math.exp(-22 * t)
    if (a.ground && Math.abs(floor - a.y) <= 0.226 && a.y !== floor) {
      if (p) this.stairOffset = clamp(this.stairOffset + a.y - floor, -0.31, 0.31)
      a.y = a.lastY = floor
    }
    a.vy -= gravity * t
    a.y += a.vy * t
    a.ground = a.y <= floor
    if (a.ground) {
      if (p && a.vy < -3) {
        this.land = 1
        this.emit('land', a)
      }
      a.y = floor
      a.vy = 0
      a.walk += a.speed * t
      if (a.walk > 2) {
        a.walk = 0
        if (!p || (!this.keys.has('ShiftLeft') && !this.keys.has('ShiftRight') && a.speed > 2.8)) {
          a.foot = 1 - a.foot
          this.emit('step', a)
        }
      }
    }
  }
  get runSpeed() {
    return this.loadout[this.slot]?.speed ?? (this.slot === 2 ? 6.7 : this.slot === 1 ? 6 : this.sniper ? 5.45 : 5)
  }
  get movementError() {
    if (!this.player.ground) return 1
    // A short stable firing window at the bottom of a counter-strafe.
    return clamp((this.player.speed / this.runSpeed - 0.24) / 0.76, 0, 1)
  }
  control(a: Actor, t: number) {
    locomotion(a, this.keys, t, this.runSpeed * (1 - 0.22 * this.aim))
    this.move(a, t)
    this.weaponInput(a, t)
  }
  private weaponInput(a: Actor, t: number) {
    if (this.secondary) this.inspect = 0
    this.aim +=
      ((this.secondary && (this.slot === 1 || (this.sniper && this.slot === 0)) && !this.reload ? 1 : 0) -
        this.aim) *
      (1 - Math.exp(-16 * t))
    if (
      this.slot === 2 &&
      (this.primary || this.tap || this.altTap || this.secondary) &&
      !this.swing &&
      a.cool <= 0
    ) {
      this.heavy = this.altTap || this.secondary
      const attack = attacks[+this.heavy]
      this.swing = 0.001
      this.inspect = 0
      this.connected = false
      this.bladeYaw = this.pressView?.[0] ?? a.yaw
      this.bladePitch = this.pressView?.[1] ?? a.pitch
      a.cool = attack.duration + 0.02
      a.shield = 0
      this.shots++
      this.emit('fire', a)
    } else if (
      this.slot !== 2 &&
      ((this.primary && this.loadout[this.slot]?.automatic !== false) || this.tap) &&
      !this.reload &&
      a.cool <= 0
    ) {
      if (this.slot !== 2 && !this.ammo[this.slot]) this.action('KeyR')
      else this.shoot(a)
    }
    this.altTap = this.tap = false
    this.pressView = undefined
  }
  shoot(a: Actor, target?: Actor) {
    if (this.over || a.hp <= 0) return
    const user = !a.id,
      slot = user ? this.slot : 0,
      s = user ? this.spec(slot) : specs[0]
    let yaw = a.yaw + this.kickX,
      pitch = a.pitch + this.recoil
    if (user) {
      if (this.pressView) {
        ;[yaw, pitch] = this.pressView
      }
      this.shots++
      this.inspect = 0
      this.quiet = 0
      const isScope = this.sniper && slot === 0
      if (slot < 2) {
        this.ammo[slot]--
        const spread = isScope
          ? a.ground
            ? 0.00012 + 0.022 * (1 - this.aim) + this.movementError * 0.027
            : 0.07
          : (a.ground
              ? (a.eye < 1.18 ? 0.00045 : 0.0007) +
                this.movementError * (slot === 1 ? 0.009 : 0.014) +
                0.008 * this.land
              : 0.037) *
              (1 - this.aim * 0.45) +
            this.burst * 0.00028
        yaw += spread * sin(this.shots * 32.11)
        pitch += spread * cos(this.shots * 8.66)
        this.recoil +=
          (this.loadout[slot]?.kick ?? 1) *
          (isScope ? 0.07 : slot ? 0.024 : Math.min(0.029, 0.011 + this.burst * 0.002))
        this.kickX += sin(this.burst * 0.76) * Math.min(0.012, this.burst * 0.0015)
        this.burst = Math.min(18, this.burst + 1)
      }
      a.cool = s.interval
    } else if (target) {
      const d = distance(a, target),
        error = [2.3, 1.35, 0.88, 0.54, 0.33][this.difficulty] * (0.68 + d * 0.026)
      yaw = Math.atan2(a.x - target.x, a.z - target.z) + Math.atan2((Math.random() * 2 - 1) * error, d)
      pitch = Math.atan2(target.y + target.eye * 0.77 - a.view + (Math.random() * 2 - 1) * error, d)
      a.cool = [0.68, 0.46, 0.32, 0.23, 0.17][this.difficulty] + Math.random() * 0.09
    }
    a.flash = 1
    a.shield = 0
    this.emit('fire', a)
    const dx = -sin(yaw) * cos(pitch),
      dy = sin(pitch),
      dz = -cos(yaw) * cos(pitch)
    const wall = this.field.cover(a.x, a.view, a.z, dx, dy, dz)
    let depth = Infinity,
      victim: Actor | undefined,
      head = false

    for (const b of this.actors) {
      if (b === a || this.friendly(a, b) || b.hp <= 0 || b.shield > 0) continue
      const wide = 0,
        x = b.x - a.x,
        z = b.z - a.z,
        y = b.y - a.view
      const h = box(x, y + b.eye + 0.045, z, dx, dy, dz, 0.164 + wide, 0.188 + wide, 0.164 + wide)
      const body = box(x, y + (b.eye - 0.14) / 2, z, dx, dy, dz, 0.294 + wide, (b.eye - 0.14) / 2, 0.235 + wide)
      if (Math.min(h, body) < depth) {
        depth = Math.min(h, body)
        head = h < body
        victim = b
      }
    }
    if (wall <= depth && wall < 70 && slot !== 2) {
      markCover(this, a, wall, dx, dy, dz)
      this.emit('impact', a, a.x + dx * (wall - 0.025), a.view + dy * (wall - 0.025), a.z + dz * (wall - 0.025))
    }
    if (user && this.training.mode) this.training.shot(this, yaw, pitch, !!victim && depth < wall)
    if (this.training.mode === 2 || !victim) return
    const scatter = user && this.loadout[slot]?.category === 'Shotguns'
    const power = !user ? 1 : slot === 1 ? 0.42 : scatter ? 0.52 : this.sniper ? 1.5 : 1
    const factor = wall <= depth ? retention(this.field, a, dx, dy, dz, depth, power) : 1
    const range = scatter ? clamp(1 - (depth - 4) * 0.055, 0.18, 1) : 1
    const amount = Math.round((user ? s.damage * (head ? 4 : 1) : head ? 45 : 19) * factor * range)
    if (amount > 0) this.damage(a, victim, head, amount, slot, a.view + dy * depth)
  }
  private slice() {
    // A fan of short rays samples the swept arc at contact. Each ray is shortened
    // against solid cover first. Resolve the closest target exactly once.
    const a = this.player,
      attack = attacks[+this.heavy]
    let nearest = attack.reach,
      victim: Actor | undefined
    const samples = this.heavy ? 2 : 10
    for (let i = -samples; i <= samples; i++) {
      const yaw = this.bladeYaw + (i / samples) * attack.arc,
        pitch = this.bladePitch
      const dx = -sin(yaw) * cos(pitch),
        dy = sin(pitch),
        dz = -cos(yaw) * cos(pitch)
      const wall = this.field.cover(a.x, a.view, a.z, dx, dy, dz)
      for (const b of this.actors) {
        if (!b.id || this.friendly(a, b) || b.hp <= 0 || b.shield > 0) continue
        const half = (b.eye + 0.203) / 2
        const t = box(b.x - a.x, b.y + half - a.view, b.z - a.z, dx, dy, dz, 0.28, half, 0.24)
        if (t < nearest && t < wall) {
          nearest = t
          victim = b
        }
      }
    }
    if (this.training.mode === 2) return this.training.shot(this, this.bladeYaw, this.bladePitch, !!victim)
    if (victim) this.damage(a, victim, false, attack.damage, 2)
  }
  private damage(a: Actor, b: Actor, head: boolean, amount: number, slot: number, height = b.view - 0.45) {
    const user = !a.id
    if (user) {
      this.hits++
      this.marker = head ? 0.23 : 0.13
      if (head) this.heads++
      this.emit(head ? 'head' : 'hit', a)
    }
    if (b.id) this.blood?.(a, b, head, height)
    if (user) this.inflicted.add(b.id, b, head, height, amount)
    if (!b.id) this.received.add(a.id, b, head, height, amount)
    if (user) this.given[b.id] += Math.min(amount, b.hp)
    if (!b.id) this.taken[a.id] += Math.min(amount, b.hp)
    b.hp = Math.max(0, b.hp - amount)
    if (!b.id) {
      this.incoming = Math.atan2(a.x - b.x, b.z - a.z)
      this.hurt = 0.56
      this.emit('hurt', b)
    }
    if (!b.hp) {
      if (this.mode !== 0) {
        const model = b.id ? primaryId(b.side, false) : this.primaryModel
        leaveGun(this, b, b.id ? primaryNames[model] : this.primaryLabel, model)
      }
      b.dead = 0.001
      b.deaths++
      if (!b.id) this.streak = 0
      if (user) {
        this.bestStreak = Math.max(this.bestStreak, ++this.streak)
        this.chain = this.elapsed - this.lastKill <= 3 ? this.chain + 1 : 1
        this.lastKill = this.elapsed
        const streak = this.streak === 3 || this.streak % 5 === 0
        if (this.chain >= 2 || streak) {
          const medal =
            ['', '', 'Double kill', 'Triple kill', 'Quad kill', 'Ace'][this.chain] ?? this.chain + '× Multi-kill'
          this.medal = [medal, streak ? this.streak + ' kill streak' : ''].filter(Boolean).join('  ·  ')
          this.medalUntil = this.elapsed + 1.9
          this.emit('streak', a)
        }
        if (head) this.headKills++
        if (a.eye < 1.18) this.crouchKills++
      }
      a.kills++
      const label =
        slot === 2
          ? this.heavy
            ? 'Thrust'
            : 'Slash'
          : slot === 1
            ? this.pistolLabel
            : user
              ? this.primaryLabel
              : primaryNames[primaryId(a.side, false)]
      if (!b.id)
        this.recap = { killer: a.name, weapon: label, given: this.given[a.id], taken: this.taken[a.id], head }
      this.feed.push({
        killer: a,
        victim: b,
        head,
        label,
        icon: user && !slot && this.sniper ? 3 : slot,
        until: this.elapsed + 5,
      })
      if (this.feed.length > 5) this.feed.shift()
      if (user) {
        this.xp = 0.8
        this.emit('down', a)
      }
      if (this.mode === 0) this.endRound(teams[a.side] + ' wins')
      if (this.mode === 1 && a.kills >= 15) this.finish()
      if (!this.objective && this.mode === 3 && this.total(a.side) >= this.killTarget) this.finish()
    }
  }
  endRound(text: string) {
    this.wait = 2.1
    this.banner = text
    this.emit('round', this.player)
  }
  finish() {
    this.over = true
    this.victory =
      this.mode === 3
        ? this.total(this.side) === this.killTarget
        : this.player.kills > Math.max(...this.actors.slice(1).map((b) => b.kills))
    this.clear()
  }
  ai(a: Actor, t: number) {
    const objectiveGoal = this.objective?.destination(a)
    a.plan -= t
    if (a.plan <= 0 || this.actors[a.target]?.hp === 0) {
      a.plan = 0.2
      let score = Infinity,
        next = -1
      for (const b of this.actors) {
        if (b === a || this.friendly(a, b) || b.hp <= 0) continue
        const d =
          distance(a, b) + (this.visible(a, b) ? 0 : 55) - (a.target === b.id ? 2 : 0) + (b.shield > 0 ? 6 : 0)
        if (d < score) {
          score = d
          next = b.id
        }
      }
      if (next !== a.target) a.seen = 0
      a.target = next
      const enemy = this.actors[a.target]
      if (objectiveGoal || enemy) a.goal = this.field.route(a, objectiveGoal ?? enemy)
    }
    const b = this.actors[a.target]
    if ((!b || b.hp === 0) && !objectiveGoal) return
    const seen = b && b.hp > 0 && this.visible(a, b),
      d = seen ? distance(a, b) : 0
    a.seen = seen ? a.seen + t : 0
    let x = a.goal.x - a.x,
      z = a.goal.z - a.z
    if (seen) {
      if (a.seen > 0 && a.seen <= t) a.strafe = Math.random() > 0.5 ? 1 : -1
      if (a.seen > [1.45, 1.02, 0.72, 0.48, 0.31][this.difficulty] && a.cool <= 0 && !b.shield && this.mode !== 2)
        this.shoot(a, b)
      const side = Math.sin(this.elapsed * 1.9 + a.id) * a.strafe,
        advance = d < 5 ? -0.65 : d > 15 ? 0.45 : 0
      x = ((b.x - a.x) * advance + (b.z - a.z) * side) / d
      z = ((b.z - a.z) * advance - (b.x - a.x) * side) / d
    }
    if (objectiveGoal) {
      x = a.goal.x - a.x
      z = a.goal.z - a.z
    }
    // Step to the right of an occupied path so opposing flows can pass.
    if ((!seen || objectiveGoal) && this.mode !== 2) {
      const length = Math.hypot(x, z) || 1
      const nx = x / length,
        nz = z / length
      for (const other of this.actors) {
        if (other === a || other.hp <= 0) continue
        const dx = other.x - a.x,
          dz = other.z - a.z,
          ahead = nx * dx + nz * dz
        if (ahead <= 0 || ahead > 1.18 || Math.abs(dx * nz - dz * nx) > 0.66) continue
        const turn = this.field.free(a.x - nz * 0.45, a.z + nx * 0.45) ? 1 : -1
        x = nx * 0.18 - nz * turn
        z = nz * 0.18 + nx * turn
        break
      }
    }
    const pace = this.mode === 2 && !this.moving ? 0 : (seen ? 2.1 : 4.1) / Math.max(1, Math.hypot(x, z))
    a.vx += (x * pace - a.vx) * 0.13
    a.vz += (z * pace - a.vz) * 0.13
    a.yaw = b ? Math.atan2(a.x - b.x, a.z - b.z) : Math.atan2(-x, -z)
    this.move(a, t)
  }
  visible(a: Actor, b: Actor) {
    return this.field.cover(a.x, a.view, a.z, b.x - a.x, b.view - 0.16 - a.view, b.z - a.z) >= 1
  }
  private respawnPad(actor: Actor, live: Actor[]) {
    const sign = this.mode === 3 ? (actor.side ? -1 : 1) : 0
    const initial = this.field.safest(live, sign)
    // The ground-plane ranking can miss a sightline from a raised gallery.
    // Prefer a screened alternative, but never trade it for a close spawn.
    const threats = live.filter((other) => !this.friendly(actor, other))
    const exposed = (p: Point) =>
      threats.some(
        (other) =>
          this.field.cover(other.x, other.view, other.z, p.x - other.x, 1.66 - other.view, p.z - other.z) >= 1,
      )
    if (!threats.some((other) => other.view > 1.75) || !exposed(initial)) return initial
    let pad = initial
    let best = -Infinity
    for (const p of this.field.pads) {
      if (sign && p.z * sign <= 0) continue
      if (live.some((other) => distance(p, other) < 1.1)) continue
      const nearest = Math.min(...threats.map((other) => distance(p, other)))
      if (nearest < 5 || exposed(p)) continue
      const score = nearest + Math.random() * 2.5
      if (score > best) {
        best = score
        pad = p
      }
    }
    return pad
  }
  tick(t = step) {
    if (this.over) return
    this.elapsed += t
    if (this.training.mode) this.training.tick(this)
    while (this.drops.length && this.drops[0].expires <= this.elapsed) this.drops.shift()
    while (this.feed.length && this.feed[0].until <= this.elapsed) this.feed.shift()
    for (const k of ['xp', 'marker', 'hurt', 'draw', 'land'] as const)
      this[k] = Math.max(0, this[k] - t * (k === 'draw' ? 4 : k === 'land' ? 5 : 1))
    for (const a of this.actors) {
      a.cool -= t
      a.flash = Math.max(0, a.flash - t * 7)
      a.shield = Math.max(0, a.shield - t)
      if (!a.hp) a.dead += t
    }
    if (this.wait > 0) {
      this.wait -= t
      if (this.wait <= 0) {
        if (this.objective) return this.objective.advance()
        if (this.actors.some((a) => a.kills >= 13)) this.finish()
        else {
          this.round++
          this.reset()
        }
      }
      return
    }
    if (this.objective) {
      this.objective.tick(t)
      if (this.wait > 0) return
    }
    if (this.mode < 2) {
      this.clock -= t
      if (this.clock <= 0) {
        if (!this.mode) this.endRound('Time expired')
        else this.finish()
        return
      }
    }
    this.quiet += t
    if (this.quiet > 0.24) this.burst = 0
    this.recoil *= Math.exp(-t * 5.5)
    this.kickX *= Math.exp(-t * 7)
    if (this.inspect && (this.inspect += t / [2.95, 2.45, 2.42][this.slot]) >= 1) this.inspect = 0
    if (this.swing && this.player.hp) {
      const motion = attacks[+this.heavy]
      this.swing += t / motion.duration
      if (this.swing >= motion.impact && !this.connected) {
        this.connected = true
        if (!this.hop) this.slice()
      }
      if (this.swing >= 1) this.swing = 0
      if (this.wait || this.over) return
    }
    if (this.hop) {
      const run = this.hop,
        level = run.level
      run.tick(this.player, this.keys, t)
      this.weaponInput(this.player, t)
      if (run.level > level) this.emit('round', this.player)
      else if (run.landed) {
        this.land = 0.38
        this.emit('land', this.player)
      }
      this.over = this.victory = run.finished
      return
    }
    if (this.reload && (this.reload += t / this.spec(this.slot).reload) >= 1) {
      const n = Math.min(this.reserve[this.slot], this.spec(this.slot).mag - this.ammo[this.slot])
      this.ammo[this.slot] += n
      this.reserve[this.slot] -= n
      this.reload = 0
    }
    for (const a of this.actors) {
      if (a.id && this.training.mode >= 2) continue
      if (this.objective?.using === a) continue
      if (a.hp <= 0) {
        if (this.objective) continue
        if (a.dead >= (this.instant && (this.mode === 1 || this.mode === 3) ? 0.08 : 1.48)) {
          const live = this.actors.filter((b) => b.hp > 0)
          if (this.mode === 2) {
            const z = this.side ? -3 : 3
            const pads = [
              { x: -4, z },
              { x: 0, z },
              { x: 4, z },
            ].filter((q) => this.field.free(q.x, z) && distance(q, this.player) > 2.5)
            a.spawn(pads[Math.floor(Math.random() * pads.length)])
          } else a.spawn(this.respawnPad(a, live))
          if (!a.id) this.fresh()
        }
      } else if (a.id) this.ai(a, t)
      else this.control(a, t)
      if (this.wait || this.over) break
    }
  }
}
