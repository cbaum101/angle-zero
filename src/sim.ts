import {Utility} from './utility.ts'
import {patterns,impulse} from './recoil.ts'
import { rampView } from './stairView.ts'
import {climb} from './ladder.ts'
import { trainingLane, practiceTarget } from './combatLayout.ts'
import { Training } from './training.ts'
import type { Objective } from './objective.ts'
import { guns, primaries, pistols, type Gun } from './firearms.ts'
import { locomotion, gravity } from './locomotion.ts'
import {
  DamageHistory,
  leaveGun,
  salvage,
  retention,
  markCover,
  type GunMark,
  type GroundGun,
} from './combat.ts'
import { HopRun } from './bhop.ts'
// A guest can draw any primary from the chest. Each projectile can
// receive both the 4x headshot and 2x forge multiplier.
const maxPartnerDamage = 8 * Math.max(...guns.map(g => g.damage))
export const HOP = 4
export const deathRules = ['Standard', 'Gun Run', 'Headshots only']
export const ladderGuns = [
  'mach_m249', 'rif_ak47', 'rif_m4a1_s', 'rif_famas', 'smg_p90',
  'smg_mp5sd', 'smg_mac10', 'shot_xm1014', 'shot_nova', 'snip_awp',
  'snip_ssg08', 'pist_deagle', 'pist_p250', 'pist_223', 'pist_glock18',
]
// Scene slots 2–4 belong to Highline, the expedition and Depot 17.
// Saved combat map IDs stay compact and independent of those special scenes.
export const combatScene = (map: number) => (map < 2 ? map : map + 3)
export const killTargets: readonly number[] = [25, 50, 75, 100]
import { fields, teams, primaryId, primaryNames, distance, box, type Point } from './field.ts'
export const modes = ['1v1 Duel', 'Deathmatch', 'Warm-up', '5v5 Team Deathmatch', 'Bunny Hop'],
  difficulties = ['Beginner', 'Easy', 'Normal', 'Hard', 'Expert']
import { bladeNames } from './blades.ts'
export const names = [primaryNames[0], pistols[0].name, ...bladeNames],
  skins = ['Prism Shift', 'Ruby', 'Emerald', 'Sapphire']
export const step = 1 / 120
const specs = [primaries[0], pistols[0], { mag: 0, reserve: 0, interval: 0.41, damage: 65, reload: 0 }]
export const clamp = (x: number, l: number, h: number) => Math.max(l, Math.min(h, x))
const sin = Math.sin,
  cos = Math.cos
export const sniperSpec = primaries[2]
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
  jumpTap: 'stand' | 'crouch' | 'drop' | undefined = undefined
  ladder = -1
  ladderSign = 1
  hp = 100
  shield = 0
  // Per opposing life. Actor.spawn constructs a fresh actor, clearing
  // contributions on respawns and objective round resets.
  assistedDamage = 0
  kills = 0
  deaths = 0
  cool = 0
  dead = 0
  blind = 0
  flash = 0
  foot = 0
  walk = 0
  seen = 0
  plan = 0
  strafe = 1
  target = -1
  goal: Point = { x: 4, z: 0 }
  routeX = Infinity
  routeZ = Infinity
  side = 1
  constructor(public id: number) {}
  alias?: string
  get name() {
    if (this.alias) return this.alias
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
  spawn({ x, z, y = 0 }: Point) {
    const side = this.side
    Object.assign(this, new Actor(this.id), {
      x,
      z,
      side,
      lastX: x,
      y,
      lastY: y,
      lastZ: z,
      alias: this.alias,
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
  | 'blast' | 'hiss' | 'stun'
  | 'impact'
  | 'round'
type Emit = (kind: EventKind, who: Actor, x?: number, y?: number, z?: number) => void
export class Match {
  utility=new Utility()
  applyBlast(a:Actor,b:Actor,n:number){
    this.damage(a,b,false,n,4,undefined,true,false)
  }
  deathRule = 0
  setDeathRule(rule: number) {
    if (this.mode !== 1 || this.online || (rule !== 1 && rule !== 2)) return
    this.deathRule = rule
    if (rule === 1) this.advanceGun()
  }
  private advanceGun() {
    const next = guns.find(g => g.id === ladderGuns[this.player.kills])
    if (!next) return
    this.loadout[next.slot] = next
    this.sniper = next.category === 'Precision'
    this.ammo[next.slot] = next.mag
    this.reserve[next.slot] = next.reserve
    this.recoil = this.kickX = 0
    this.clearAttacks()
    this.equip(next.slot)
  }
  duelRule = 0
  restrictDuel(rule:number) {
    if (this.mode!==0 || (rule!==1 && rule!==2)) return
    this.weapon(rule===1?'snip_awp':'pist_deagle')
    this.duelRule=rule
    this.slot=rule-1
    this.fresh()
  }
  practiceFill = false
  online = false
  relay = false
  ping = 0
  rivalPing = 0
  netTick?: (dt: number) => void
  netReady = true
  // Dedicated duels sample held keys separately from local simulation ticks.
  netJump?: Actor['jumpTap']
  netPress?: { tap: boolean; altTap: boolean; reload: boolean }
  netHit?: (head: boolean, n: number, slot: number) => void
  netRound?: () => void
  // Only the dedicated host supplies a bounded historical target pose.
  rewindTarget?: () => Pick<Actor,'x'|'y'|'z'|'eye'|'shield'> | undefined
  applyHit(id: number, head: boolean, n: number, slot: number, rifle?: boolean) {
    this.damage(this.actors[id], this.actors[1 - id], head, n, slot, undefined, true, rifle)
  }
  training = new Training()
  readonly killTarget: number
  actors: Actor[] = []
  get player() {
    return this.actors[0]
  }
  keys = new Set<string>()
  primary = false
  tap = false
  private queuedTap = false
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
  horde?: import('./horde.ts').Horde
  bite(a: Actor, target = this.player, amount = 12) {
    if (this.horde && target.hp) this.damage(a, target, false, amount, 2)
  }
  partnerHit(id: number, head: boolean, amount: number, slot: number) {
    const h = this.horde
    if (
      !h?.partner?.hp ||
      h.guest ||
      !Number.isInteger(id) ||
      id < 2 ||
      !this.actors[id]?.hp ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      amount > maxPartnerDamage ||
      ![0, 1, 2].includes(slot)
    )
      return false
    this.damage(h.partner, this.actors[id], head, amount, slot, undefined, true)
    return true
  }
  objective?: Objective
  hop?: HopRun
  get sceneId() {
    return this.horde ? this.horde.scene : this.hop ? (this.hop.night ? 16 : 2) : combatScene(this.map)
  }
  get field() {
    return this.horde?.field ?? fields[this.map]
  }
  scavenged?: number
  loadout: (Gun | undefined)[] = []
  private magazinesById = new Map<string, number[]>()
  private readyAt = [0, 0, 0]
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
    if(!sniper&&!this.side&&this.silenced)return this.weapon("rif_m4a1_s")
    return this.selectGun(0, sniper, primaries[primaryId(this.side, sniper)])
  }
  sidearm() {
    return this.selectGun(1, false, pistols[this.side])
  }
  private selectGun(slot: number, sniper: boolean, next: Gun) {
    if (this.hop || this.wait || this.over || !this.player.hp || this.swing) return false
    if (this.duelRule || this.deathRule === 1) return false
    const prev = this.loadout[slot]!
    if (!slot) this.scavenged = undefined
    if (prev === next) {
      this.switch(slot)
      return true
    }
    this.magazinesById.set(prev.id, [this.ammo[slot], this.reserve[slot]])
    this.loadout[slot] = next
    if (!slot) this.sniper = sniper
    const pool = this.magazinesById.get(next.id)
    this.ammo[slot] = pool?.[0] ?? this.spec(slot).mag
    this.reserve[slot] = pool?.[1] ?? this.spec(slot).reserve
    if (this.horde) this.clearAttacks()
    else this.clear()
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
  assists = 0
  rifleKills = 0
  heads = 0
  headKills = 0
  crouchKills = 0
  streak = 0
  bestStreak = 0
  feed: { killer: Actor; victim: Actor; head: boolean; label: string; icon: number; until: number }[] = []
  blood?: (attacker: Actor, victim: Actor, head: boolean, height: number) => void
  get pistolLabel() {
    return this.loadout[1]?.name ?? pistols[this.side].name
  }
  stairOffset = 0
  lastStairOffset = 0
  private stairVelocity = 0
  // Exact critically damped response at the simulation rate. On known
  // flights follow a ramp. Isolated curbs and imported geometry ease in
  // over several frames instead. Leaving the ground keeps jump motion intact.
  smoothStep(rise:number,dt:number,ramp?:number) {
    this.lastStairOffset = this.stairOffset
    if (!rise && !this.stairOffset && !this.stairVelocity && !ramp) return
    const target = ramp ?? 0
    const omega = ramp===undefined?29:68
    const delta = this.stairOffset - rise - target
    const decay = Math.exp(-omega*dt)
    const slope = this.stairVelocity + omega*delta
    this.stairOffset = target + (delta + slope*dt)*decay
    this.stairVelocity = (this.stairVelocity - omega*slope*dt)*decay
    if(Math.abs(this.stairOffset)<1e-6 && Math.abs(this.stairVelocity)<1e-5)
      this.stairOffset=this.stairVelocity=0
  }
  hurt = 0
  incoming = 0
  marker = 0
  impactKind: 'body' | 'head' | 'kill' | 'headkill' = 'body'
  impactDamage = 0
  impactTime = -Infinity
  confirmImpact(head: boolean, fatal: boolean, damage = 0) {
    this.impactKind = head ? (fatal ? 'headkill' : 'head') : (fatal ? 'kill' : 'body')
    this.impactDamage = damage
    this.impactTime = this.elapsed
    this.marker = fatal ? 0.26 : head ? 0.23 : 0.13
    this.emit(head ? 'head' : 'hit', this.player)
  }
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
    public silenced = false,
    public nightCourse = false,
  ) {
    this.killTarget = mode === 3 && killTargets.includes(killTarget) ? killTarget : 100
    this.actors = Array.from(
      { length: mode === HOP ? 1 : mode === 3 ? 10 : mode === 1 ? 4 : 2 },
      (_, i) => new Actor(i),
    )
    this.sniper = startSniper
    this.loadout = [!side&&!startSniper&&silenced?guns.find(g=>g.id==="rif_m4a1_s")!:primaries[primaryId(side, startSniper)], pistols[side]]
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
    this.utility.reset()
    this.drops.length = 0
    this.marks.length = 0
    if (this.mode === HOP) {
      this.slot = 2
      this.fresh()
      this.hop = new HopRun(this.player,this.nightCourse)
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
        // Alternate the two sides over the first nine physics ticks, rather
        // than having every bot pathfind in the same frame throughout play.
        this.actors[i].plan = 2 * i * step
        this.actors[i + 5].plan = (2 * i + 1) * step
      }
    } else if (this.mode === 2 && this.map >= 2) {
      const { start, targets } = trainingLane(this.field, this.side)
      this.player.spawn(start)
      const target = this.moving ? practiceTarget(this.field, this.side, start, 2.5) : targets[0]
      this.actors[1].spawn(target)
      this.player.yaw = Math.atan2(start.x - target.x, start.z - target.z)
    } else if (this.mode === 2) {
      // Keep stationary targets centered for aim drills, varying the starting distance.
      this.player.spawn({ x: 0, z: sign * (this.field.d - 2.95 + Math.random() * 1.25) })
      this.actors[1].spawn({ x: this.moving ? (Math.random() < 0.5 ? -4.5 : 4.5) : 0, z: sign * 3 })
    } else {
      this.player.spawn({ x: pair.x * sign, z: pair.z * sign })
      this.actors[1].spawn({ x: -pair.x * sign, z: -pair.z * sign })
      for (let i = 2; i < this.actors.length; i++)
        this.actors[i].spawn(this.field.safest(this.actors.slice(0, i)))
    }
    if (this.field.terrain)
      for (const a of this.actors) a.y = a.lastY = this.field.floor(a.x, a.z, a.y + this.field.stepHeight)
    // Non-combat practice targets should be hittable as soon as they appear.
    if (this.training.available(this)) this.actors[1].shield = 0
    this.clock = this.mode === 0 ? 60 : this.mode === 1 ? 180 : 0
    this.wait = 0
    this.banner = ''
    this.fresh()
  }
  press() {
    this.primary = this.tap = true
    if (this.netPress) this.netPress.tap = true
    this.pressView = [this.player.yaw + this.kickX, this.player.pitch + this.recoil]
  }
  rightPress() {
    this.secondary = true
    if (this.netPress) this.netPress.altTap = true
    if (this.slot === 2) {
      this.altTap = true
      this.pressView = [this.player.yaw + this.kickX, this.player.pitch + this.recoil]
    }
  }
  clear() {
    this.keys.clear()
    this.player.jumpTap = this.netJump = undefined
    this.clearAttacks()
  }
  private clearTaps() {
    // Cancel unsent LAN clicks too, so pausing or swapping before the next
    // packet cannot fire a discarded click on the server.
    if (this.netPress) this.netPress.tap = this.netPress.altTap = this.netPress.reload = false
    this.tap = this.altTap = this.queuedTap = false
    this.pressView = undefined
  }
  private clearAttacks() {
    this.clearTaps()
    this.primary = this.secondary = false
  }
  fresh() {
    this.scavenged = undefined
    this.magazinesById.clear()
    this.readyAt.fill(0)
    this.received.amounts.fill(0)
    this.inflicted.amounts.fill(0)
    this.lastKill = -Infinity
    this.medalUntil = 0
    this.given.fill(0)
    this.taken.fill(0)
    this.marker = this.impactDamage = 0
    this.impactTime = -Infinity
    this.recap = undefined
    // The browser only sends one non-repeating keydown. Retain held movement
    // across spawns, but never carry a pending shot, plant or defuse forward.
    this.keys.delete('KeyE')
    this.player.jumpTap = this.netJump = undefined
    this.clearAttacks()
    this.ammo = specs.map((_, i) => this.spec(i).mag)
    this.reserve = specs.map((_, i) => this.spec(i).reserve)
    this.draw = 1
    this.stairOffset = this.lastStairOffset = this.stairVelocity = 0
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
    if(this.duelRule || this.deathRule === 1)return
    if (
      (this.horde && !this.horde.hasPrimary && n === 0) ||
      this.hop ||
      n === this.slot ||
      this.player.hp <= 0 ||
      this.wait
    )
      return
    this.equip(n)
  }
  private equip(n: number) {
    // A bolt, pump or slash recovers in its own slot while holstered. Switching
    // back (including a new buy in that slot) must not bypass the original delay.
    this.readyAt[this.slot] = this.elapsed + this.player.cool
    this.slot = n
    this.clearTaps()
    this.reload = this.inspect = this.swing = this.aim = this.burst = 0
    this.draw = 1
    this.player.cool = Math.max(this.readyAt[n] - this.elapsed, 0.19)
    this.emit('switch', this.player)
  }
  action(code: string) {
    const a = this.player
    if (a.hp <= 0 || this.wait) return
    if (code === 'Space' && (a.ground || a.ladder >= 0) && this.netReady && !this.over) {
      const duck = this.keys.has('KeyC') || this.keys.has('ControlLeft') || this.keys.has('ControlRight')
      a.jumpTap = a.ladder >= 0 ? 'drop' : duck ? 'crouch' : 'stand'
      if (this.online) this.netJump = a.jumpTap
    }
    if (/^Digit[456]$/.test(code) && !this.swing && !this.reload && this.objective?.using!==a)
      return this.utility.throw(this,Number(code.slice(-1))-4)
    if (this.hop && code === 'KeyR') {
      a.jumpTap = undefined
      this.hop.reset(a)
    }
    if (code === 'KeyE' && this.horde) return this.horde.use()
    if (code === 'KeyE' && !this.duelRule && this.deathRule !== 1 && !this.objective?.canUse(a)) salvage(this)
    if (code === 'KeyT') this.training.cycle(this)
    if (code === 'KeyX') this.training.toggleStrafe(this)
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
      if (this.netPress) this.netPress.reload = true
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
    const field = this.field
    const reach = a.y + (a.ground ? field.stepHeight : 0)
    // Test the actual standing height after the step, not the full step
    // allowance. This lets a player walk under a deck and onto its stairs.
    const ok = (x: number, z: number) => {
      const nextFloor = field.terrain ? field.floor(x, z, reach) : reach
      // The route graph only links walkable steps. A diagonal approach or
      // combat strafe mustn't take a bot over the steep side of a staircase.
      // Low props outside the graph still need an exit down to the floor.
      if (
        !p && !this.horde && a.ground && field.terrain &&
        nextFloor < a.y - field.stepHeight - 0.001 &&
        field.terrain.floor(a.x, a.z, a.y + 0.001, 0.33) >= a.y - 0.001
      ) return false
      const feet = Math.max(a.y, nextFloor)
      return (
        field.fits(x, z, feet, 0.33, a.eye + 0.17) &&
        !this.actors.some(
          (b) => a !== b && b.hp > 0 && Math.abs(a.y - b.y) < 1.8 && Math.hypot(x - b.x, z - b.z) < 0.65,
        )
      )
    }
    if (ok(a.x + a.vx * t, a.z)) a.x += a.vx * t
    else a.vx = 0
    if (ok(a.x, a.z + a.vz * t)) a.z += a.vz * t
    else a.vz = 0
    const floor = field.floor(a.x, a.z, reach)
    const stepping = a.ground && Math.abs(floor-a.y) <= field.stepHeight+.001
    if(p) {
      const ramp=stepping && !this.horde ? rampView(this.map,a.x,a.z,floor) : undefined
      this.smoothStep(stepping ? floor-a.y : 0,t,ramp===undefined ? undefined : (ramp-floor)*Math.min(1,a.speed))
    }
    if(stepping) a.y=floor
    a.vy -= gravity * t
    if (field.terrain) {
      const roof = field.terrain.ceiling(a.x, a.z, a.y, 0.33)
      // If the player releases crouch in a tunnel, keep their head below
      // its ceiling until there is room to stand. Stop upward jumps too.
      a.eye = Math.min(a.eye, Math.max(1.02, roof - a.y - 0.17))
      if (a.vy > 0 && a.y + a.vy * t + a.eye + 0.17 > roof) {
        a.y = Math.max(a.y, roof - a.eye - 0.17)
        a.vy = 0
      }
    }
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
    return (
      this.loadout[this.slot]?.speed ?? (this.slot === 2 ? 6.7 : this.slot === 1 ? 6 : this.sniper ? 5.45 : 5)
    )
  }
  get movementError() {
    if (!this.player.ground) return 1
    // A short stable firing window at the bottom of a counter-strafe.
    return clamp((this.player.speed / this.runSpeed - 0.24) / 0.76, 0, 1)
  }
  control(a: Actor, t: number) {
    if(climb(this,a,t)){this.smoothStep(0,t);this.weaponInput(a,t);return}
    locomotion(
      a, this.keys, t, this.runSpeed * (1 - 0.22 * this.aim),
      a.eye < 1.61 - 1e-6 && this.field.terrain
        ? this.field.terrain.ceiling(a.x, a.z, a.y, 0.33) - a.y
        : Infinity,
    )
    this.move(a, t)
    this.weaponInput(a, t)
  }
  private weaponInput(a: Actor, t: number) {
    this.training.strafe?.sample(this)
    // Exact tick boundaries (e.g. 600 or 800 RPM) can leave a tiny positive residue.
    if (a.cool > 0 && a.cool < 1e-9) a.cool = 0
    // The draw animation can outlast the first legal shot, notably on spawn.
    // A follow-up click must respect the normal buffer even during that animation.
    const drawing = !this.burst && this.draw > 0 && a.cool > 0
    const semi = this.loadout[this.slot]?.automatic === false
    // A fresh press can fit entirely between ticks. A delayed press still
    // requires the trigger to be held when the gun becomes ready.
    let trigger = this.tap || (this.primary && this.queuedTap)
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
      ((this.primary && !semi) || trigger) &&
      !this.reload &&
      a.cool <= 0
    ) {
      if (this.slot !== 2 && !this.ammo[this.slot]) this.action('KeyR')
      else {
        // Preserve fractional cooldown time for held automatic fire. Rounding
        // every bullet up to a whole tick slows high-RPM weapons appreciably.
        // Only a continuous burst can carry time. A draw or a reload starts
        // a new burst, even if the trigger stayed held.
        const carry = !trigger && this.burst && a.cool > -t ? -a.cool : 0
        this.shoot(a, undefined, carry)
        trigger = false
      }
    }
    this.altTap = false
    // The cooldown was already decremented this tick. Test its length at the
    // press, avoiding floating-point drift and network corrections to elapsed.
    // Retain only a held semi-auto press during draw or the last four ticks.
    const late = a.cool > 0 && a.cool + t <= 4 * step + 1e-9
    this.queuedTap =
      trigger && this.primary && semi && !this.reload && (drawing || late)
    this.tap = false
    this.pressView = undefined
  }
  shoot(a: Actor, target?: Actor, carry = 0) {
    if (this.over || a.hp <= 0) return
    const user = !a.id,
      slot = user || this.duelRule ? this.slot : 0,
      s = user || this.duelRule ? this.spec(slot) : specs[0]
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
            Math.min(18,this.burst) * 0.00028
        yaw += spread * sin(this.shots * 32.11)
        pitch += spread * cos(this.shots * 8.66)
        const [vertical,horizontal]=impulse(this.loadout[slot]!,this.burst++)
        this.recoil+=vertical
        this.kickX+=horizontal
      }
      a.cool = s.interval / (this.horde?.perks.has('tap') && slot < 2 ? 1.33 : 1) - carry
    } else if (target) {
      const d = distance(a, target),
        error = [2.3, 1.35, 0.88, 0.54, 0.33][this.difficulty] * (0.68 + d * 0.026)
      yaw = Math.atan2(a.x - target.x, a.z - target.z) + Math.atan2((Math.random() * 2 - 1) * error, d)
      pitch = Math.atan2(target.y + target.eye * (this.deathRule === 2 ? 1 : 0.77) - a.view + (Math.random() * 2 - 1) * error, d)
      a.cool = this.duelRule ? s.interval : [0.68, 0.46, 0.32, 0.23, 0.17][this.difficulty] + Math.random() * 0.09
    }
    a.flash = 1
    a.shield = 0
    this.emit('fire', a)
    this.traceShot(a,yaw,pitch,slot,user,s)
    if (user && slot<2 && this.horde?.perks.has('tap'))
      this.traceShot(a,yaw+0.002,pitch+0.001,slot,user,s)
  }
  private traceShot(a:Actor,yaw:number,pitch:number,slot:number,user:boolean,s:{damage:number}) {
    const dx = -sin(yaw) * cos(pitch),
      dy = sin(pitch),
      dz = -cos(yaw) * cos(pitch)
    const wall = this.field.cover(a.x, a.view, a.z, dx, dy, dz)
    if(this.utility.clouds.length)this.utility.perforate(this,a,dx,dy,dz,wall)
    let depth = Infinity,
      victim: Actor | undefined,
      head = false

    for (const b of this.actors) {
      if (b === a || this.friendly(a, b) || b.hp <= 0 || b.shield > 0) continue
      const pose = (user && b.id===1 && this.rewindTarget?.()) || b
      if(pose.shield>0)continue
      const wide = this.horde?.boss === b.id ? 0.095 : 0,
        x = pose.x - a.x,
        z = pose.z - a.z,
        y = pose.y - a.view
      let h: number, body: number
      if (this.horde?.isDog(b.id)) {
        // Rotate into the hound's frame. Its head is ahead of the pivot
        // and thrusts another 25 cm forward during the bite.
        const c = cos(b.yaw), s = sin(b.yaw)
        const side = c * x - s * z, forward = -s * x - c * z
        const across = c * dx - s * dz, along = -s * dx - c * dz
        const bite = clamp(1 - Math.abs(0.55 - b.cool) / 0.31, 0, 1)
        h = box(side, y + 0.72 - 0.1 * bite, forward + 0.67 + 0.25 * bite,
          across, dy, along, 0.17, 0.17, 0.21)
        body = box(side, y + 0.34, forward + 0.26 + 0.13 * bite,
          across, dy, along, 0.22, 0.32, 0.41)
      } else {
        h = box(x, y + pose.eye + 0.045, z, dx, dy, dz, 0.164 + wide, 0.188 + wide, 0.164 + wide)
        body = box(
          x,
          y + (pose.eye - 0.14) / 2,
          z,
          dx,
          dy,
          dz,
          0.294 + wide,
          (pose.eye - 0.14) / 2,
          0.235 + wide,
        )
      }
      if (Math.min(h, body) < depth) {
        depth = Math.min(h, body)
        head = h < body
        victim = b
      }
    }
    if (wall <= depth && wall < 70 && slot !== 2) {
      markCover(this, a, wall, dx, dy, dz)
      this.emit(
        'impact',
        a,
        a.x + dx * (wall - 0.025),
        a.view + dy * (wall - 0.025),
        a.z + dz * (wall - 0.025),
      )
    }
    if (user && this.training.mode) {
      const direct = !!victim && depth < wall
      const scored = this.training.shot(this, yaw, pitch, direct)
      if (this.training.mode === 2 || this.training.strafe) {
        if (direct && (!this.training.strafe || scored)) this.confirmImpact(head, false)
        return
      }
    }
    if (!victim) return
    const scatter = user && this.loadout[slot]?.category === 'Shotguns'
    const power = !user ? 1 : slot === 1 ? 0.42 : scatter ? 0.32 : this.sniper ? 1.5 : 1
    const factor = wall <= depth ? retention(this.field, a, dx, dy, dz, depth, power) : 1
    const range = scatter ? clamp(1 - (depth - 3) * 0.076, 0.08, 1) : 1
    const amount = Math.round((user || this.duelRule ? s.damage * (head ? scatter ? 1.65 : 4 : 1) : head ? 45 : 19) * factor * range)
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
    if (this.training.strafe) return
    if (this.training.mode === 2) return this.training.shot(this, this.bladeYaw, this.bladePitch, !!victim)
    if (victim) this.damage(a, victim, false, attack.damage, 2)
  }
  private damage(
    a: Actor,
    b: Actor,
    head: boolean,
    amount: number,
    slot: number,
    height = b.view - 0.45,
    confirmed = false,
    rifle = this.loadout[0]?.category === 'Rifles',
  ) {
    if (this.deathRule === 2 && !head) return
    if (this.horde && !a.id && b.id >= this.horde.first) {
      if (this.horde.overdriveUntil > this.elapsed) amount *= 2
      if (slot === 0 && this.horde.upgraded) amount *= 2
      if (this.horde.remoteShot) return this.horde.remoteShot(b.id, head, amount, slot)
      this.horde.reward(head, amount >= b.hp, b.id === this.horde.boss)
    }
    if (this.netHit && !confirmed) return this.netHit(head, amount, slot)
    const user = !a.id
    if (user) {
      if(slot!==4)this.hits++
      if (head) this.heads++
      this.confirmImpact(head, amount >= b.hp, Math.min(amount, b.hp))
    }
    if (b.id) this.blood?.(a, b, head, height)
    if (user) this.inflicted.add(b.id, b, head, height, amount)
    if (!b.id) this.received.add(a.id, b, head, height, amount)
    if (user) {
      this.given[b.id] += Math.min(amount, b.hp)
      if (this.mode === 3 && !this.horde && !this.friendly(a, b)) b.assistedDamage += Math.min(amount, b.hp)
    }
    if (!b.id) this.taken[a.id] += Math.min(amount, b.hp)
    b.hp = Math.max(0, b.hp - amount)
    if (!b.id) {
      this.incoming = Math.atan2(a.x - b.x, b.z - a.z)
      this.hurt = 0.56
      this.emit('hurt', b, a.x, a.view, a.z)
    }
    if (!b.hp) {
      if (!this.horde && this.mode !== 0 && this.deathRule !== 1) {
        const model = b.id ? primaryId(b.side, false) : this.primaryModel
        leaveGun(this, b, b.id ? primaryNames[model] : this.primaryLabel, model)
      }
      b.dead = 0.001
      b.deaths++
      if (!b.id) this.streak = 0
      if (!user && this.friendly(a, this.player) && b.assistedDamage >= 25) this.assists++
      if (user && slot === 0 && rifle) this.rifleKills++
      if (user) {
        this.bestStreak = Math.max(this.bestStreak, ++this.streak)
        this.chain = this.elapsed - this.lastKill <= 3 ? this.chain + 1 : 1
        this.lastKill = this.elapsed
        const streak = this.streak === 3 || this.streak % 5 === 0
        if (this.chain >= 2 || streak) {
          const medal =
            ['', '', 'Double kill', 'Triple kill', 'Quad kill', 'Ace'][this.chain] ??
            this.chain + '× Multi-kill'
          this.medal = [medal, streak ? this.streak + ' kill streak' : ''].filter(Boolean).join('  ·  ')
          this.medalUntil = this.elapsed + 1.9
          this.emit('streak', a)
        }
        if (head) this.headKills++
        if (a.eye < 1.18) this.crouchKills++
      }
      a.kills++
      const label =
        this.horde && !user
          ? 'Bite'
          : slot===4 ? 'HE grenade' : slot === 2
            ? this.heavy
              ? 'Thrust'
              : 'Slash'
            : slot === 1
              ? this.pistolLabel
              : user || this.duelRule
                ? this.primaryLabel
                : primaryNames[primaryId(a.side, false)]
      if (!b.id)
        this.recap = { killer: a.name, weapon: label, given: this.given[a.id], taken: this.taken[a.id], head }
      this.feed.push({
        killer: a,
        victim: b,
        head,
        label,
        icon: (user || this.duelRule) && !slot && this.sniper ? 3 : slot,
        until: this.elapsed + 5,
      })
      if (this.feed.length > 5) this.feed.shift()
      if (user) {
        this.xp = 0.8
        this.emit('down', a)
      }
      if (this.mode === 0) this.endRound(teams[a.side] + ' wins')
      if (user && this.deathRule === 1 && a.kills < ladderGuns.length) this.advanceGun()
      if (this.mode === 1 && a.kills >= 15) this.finish()
      if (!this.horde && !this.objective && this.mode === 3 && this.total(a.side) >= this.killTarget)
        this.finish()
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
  private chaseGoal(a: Actor, target: Point) {
    const goal = this.field.route(a, target)
    const stuck = Math.hypot(a.x - a.routeX, a.z - a.routeZ) < 0.08
    a.routeX = a.x
    a.routeZ = a.z
    if (!stuck || !this.field.terrain || distance(a, goal) < 0.25) return goal

    // A grid ray can skip the tip of an angled trench wall. Find a short
    // walkable sidestep without overriding collision or teleporting the bot.
    const angle = Math.atan2(goal.z - a.z, goal.x - a.x)
    for (const turn of [1, -1, 2, -2, 3, -3]) {
      const dir = angle + turn * Math.PI / 4
      const x = a.x + cos(dir) * 0.55, z = a.z + sin(dir) * 0.55
      const detour = { x, z, y: this.field.floor(x, z, a.y + this.field.stepHeight) }
      if (Number.isFinite(detour.y) && this.field.clear(a, detour)) return detour
    }
    return goal
  }
  ai(a: Actor, t: number) {
    const objectiveGoal = this.objective?.destination(a)
    a.plan -= t
    const due = a.plan < 1e-9
    const planning = due || this.actors[a.target]?.hp === 0
    if (a.target < 0 && !planning && a.routeX === Infinity) return
    if (planning) {
      if (due) a.plan = 0.2
      let score = Infinity,
        next = -1
      for (const b of this.actors) {
        if (b === a || this.friendly(a, b) || b.hp <= 0) continue
        const d =
          distance(a, b) +
          (this.visible(a, b) ? 0 : 55) -
          (a.target === b.id ? 2 : 0) +
          (b.shield > 0 ? 6 : 0)
        if (d < score) {
          score = d
          next = b.id
        }
      }
      if (next !== a.target) a.seen = 0
      a.target = next
    }
    const b = this.actors[a.target]
    if ((!b || b.hp === 0) && !objectiveGoal) return
    const seen = b && b.hp > 0 && this.visible(a, b),
      d = seen ? Math.max(0.001, distance(a, b)) : 0
    // Only a chasing bot follows a path. Don't run a graph search during
    // a firefight, but replan immediately upon losing line of sight.
    if (objectiveGoal ? planning : !seen && (planning || a.seen > 0))
      a.goal = this.chaseGoal(a, objectiveGoal ?? b)
    a.seen = seen ? a.seen + t : 0
    let x = a.goal.x - a.x,
      z = a.goal.z - a.z
    if (seen) {
      if (a.seen > 0 && a.seen <= t) a.strafe = Math.random() > 0.5 ? 1 : -1
      if (
        a.seen > [1.45, 1.02, 0.72, 0.48, 0.31][this.difficulty] &&
        a.cool <= 0 &&
        !b.shield &&
        this.mode !== 2
      )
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
        if (other === a || other.hp <= 0 || Math.abs(other.y - a.y) >= 1.8) continue
        const dx = other.x - a.x,
          dz = other.z - a.z,
          ahead = nx * dx + nz * dz
        if (ahead <= 0 || ahead > 1.18 || Math.abs(dx * nz - dz * nx) > 0.66) continue
        const turn = this.field.free(a.x - nz * 0.45, a.z + nx * 0.45, a.y) ? 1 : -1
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
    if(this.utility.obscured(a,b))return false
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
          this.field.cover(other.x, other.view, other.z, p.x - other.x, 1.66 - other.view, p.z - other.z) >=
          1,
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
    const a = this.player
    if (!a.jumpTap) return this.simulate(t)
    const tap = a.jumpTap
    a.jumpTap = undefined
    // A correction can move the player onto or off a ladder before the tick.
    // A released drop tap must never turn into a jump on the floor.
    const valid = tap === 'drop' ? a.ladder >= 0 && !a.ground : a.ground && a.ladder < 0
    if (!valid || !a.hp || this.wait) return this.simulate(t)
    // Preserve the takeoff modifier even if only crouch was released. Supply
    // missing keys for one step without deleting any continuing physical hold.
    const keys = this.keys
    const space = !keys.has('Space')
    const duck = tap === 'crouch' && !keys.has('KeyC')
    if (space) keys.add('Space')
    if (duck) keys.add('KeyC')
    try {
      this.simulate(t)
    } finally {
      if (space) keys.delete('Space')
      if (duck) keys.delete('KeyC')
    }
  }
  private simulate(t: number) {
    if (this.over || !this.netReady) return
    this.netTick?.(t)
    this.elapsed += t
    if (this.training.mode) this.training.tick(this)
    while (this.drops.length && this.drops[0].expires <= this.elapsed) this.drops.shift()
    while (this.feed.length && this.feed[0].until <= this.elapsed) this.feed.shift()
    for (const k of ['xp', 'marker', 'hurt', 'draw', 'land'] as const)
      this[k] = Math.max(0, this[k] - t * (k === 'draw' ? 4 : k === 'land' ? 5 : 1))
    for (const a of this.actors) {
      if(a.blind)a.blind=Math.max(0,a.blind-t)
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
        else if (this.netRound) {
          this.wait = 0.05
          this.netRound()
        } else {
          this.round++
          this.reset()
        }
      }
      return
    }
    this.utility.step(this,t)
    if(this.wait||this.over)return
    if (this.objective) {
      this.objective.tick(t)
      if (this.wait > 0) return
    }
    if (this.mode < 2 && !(this.online && this.side === 1)) {
      this.clock -= t
      if (this.clock <= 0) {
        if (!this.mode) this.endRound('Time expired')
        else this.finish()
        return
      }
    }
    this.quiet += t
    const held=this.loadout[this.slot]
    const recovery=held?patterns[held.id][4]:7
    if (this.quiet > Math.max(.24,(held?.interval??0)*1.25)) this.burst = 0
    this.recoil *= Math.exp(-t * recovery)
    this.kickX *= Math.exp(-t * (recovery+1.2))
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
    if (this.reload && (this.reload += t * (this.horde?.perks.has('speed') ? 1.5 : 1) / this.spec(this.slot).reload) >= 1) {
      const n = Math.min(this.reserve[this.slot], this.spec(this.slot).mag - this.ammo[this.slot])
      this.ammo[this.slot] += n
      if (!this.training.strafe) this.reserve[this.slot] -= n
      this.reload = 0
    }
    for (const a of this.actors) {
      if (
        a.id &&
        ((this.online && (!this.horde || this.horde.guest || a.id === 1)) || this.training.mode >= 2)
      )
        continue
      if (this.objective?.using === a) continue
      if (a.hp <= 0) {
        if (this.objective || this.horde) continue
        if (a.dead >= (this.instant && (this.mode === 1 || this.mode === 3) ? 0.08 : 1.48)) {
          const live = this.actors.filter((b) => b.hp > 0)
          if (this.mode === 2 && this.map >= 2) {
            a.spawn(practiceTarget(this.field, this.side, this.player, 2.5))
          } else if (this.mode === 2) {
            const z = this.side ? -3 : 3
            const pads = [
              { x: -4, z },
              { x: 0, z },
              { x: 4, z },
            ].filter((q) => this.field.free(q.x, z) && distance(q, this.player) > 2.5)
            a.spawn(pads[Math.floor(Math.random() * pads.length)])
          } else a.spawn(this.respawnPad(a, live))
          if (this.mode === 2 && a.id) a.shield = 0
          if (!a.id) this.fresh()
        }
      } else if (a.id) this.horde ? this.horde.chase(a, t) : this.ai(a, t)
      else this.control(a, t)
      if (this.wait || this.over) break
    }
    this.horde?.tick(t)
  }
}
