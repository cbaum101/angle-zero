import { Match, step } from '../src/sim.ts'

const controls = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'KeyC',
  'ControlLeft',
  'ControlRight',
  'ShiftLeft',
  'ShiftRight',
  'Space',
])
// Each side retains the game's complete first-person weapon state. The second
// actor in each simulation is a mirror and never runs AI or client code.
export class Duel {
  tick = 0
  sequence = [0, 0]
  reloadHeld = [undefined, undefined]
  last = [0, 0]
  ping = [0, 0]
  // Last 150 ms at 120 Hz. Store positions only, never health or permissions.
  poses = [[], []]
  constructor(map, send) {
    this.games = [0, 1].map((side) => new Match(0, 2, false, false, undefined, map, side))
    for (const [side, m] of this.games.entries()) {
      m.online = true
      m.rewindTarget = () => {
        const delay = Math.min(18, Math.round(Math.max(0,this.ping[side]) * 0.06))
        return delay ? this.poses[1-side].at(-delay-1) : undefined
      }
      m.netHit = (head, amount, slot) => {
        if (this.games.some((g) => g.wait || g.over || !g.player.hp)) return
        m.applyHit(0, head, amount, slot)
        this.games[1 - side].applyHit(1, head, amount, slot)
        send({ type: 'hit', side, amount, head, slot, round: m.round })
      }
    }
    this.sync()
  }
  sync() {
    const [a, b] = this.games
    this.reloadHeld.fill(undefined)
    for(const history of this.poses)history.length=0
    b.player.spawn(a.actors[1])
    for (const m of this.games) m.clear()
    this.mirror()
  }
  mirror() {
    for (const [side, m] of this.games.entries()) {
      const p = this.games[1 - side].player
      Object.assign(m.actors[1], p, { id: 1 })
    }
  }
  input(side, d) {
    const m = this.games[side]
    if (
      m.over ||
      m.wait ||
      d.round !== m.round ||
      !Number.isSafeInteger(d.seq) ||
      d.seq <= this.sequence[side] ||
      !Number.isFinite(d.yaw) ||
      !Number.isFinite(d.pitch) ||
      !Array.isArray(d.keys) ||
      d.keys.length > 16 ||
      ![0, 1, 2].includes(d.slot)
    )
      return
    this.sequence[side] = d.seq
    this.last[side] = this.tick
    if (typeof d.weapon === 'string' && d.slot !== 2 && d.weapon !== m.loadout[d.slot]?.id) m.weapon(d.weapon)
    if (m.slot !== d.slot) m.switch(d.slot)
    m.keys = new Set(d.keys.filter((k) => controls.has(k)))
    if (m.player.hp && m.player.ground && (d.jump === 'stand' || d.jump === 'crouch'))
      m.player.jumpTap = d.jump
    else if (m.player.hp && m.player.ladder >= 0 && d.jump === 'drop')
      m.player.jumpTap = 'drop'
    m.player.yaw = d.yaw % (2 * Math.PI)
    m.player.pitch = Math.max(-1.49, Math.min(1.49, d.pitch))
    // Older clients send reload throughout the animation. Once the server
    // finishes, a delayed true must not reload an almost full magazine.
    const reloading = d.reload === true ? m.loadout[m.slot]?.id : undefined
    if (reloading && reloading !== this.reloadHeld[side]) m.action('KeyR')
    this.reloadHeld[side] = reloading
    if (d.tap === true) m.press()
    if (d.altTap === true) m.rightPress()
    m.primary = d.primary === true
    m.secondary = d.secondary === true
  }
  advance() {
    const [a, b] = this.games
    if (a.over) return
    this.tick++
    const prev = a.round
    if(!a.wait)for(const [side,m] of this.games.entries()){
      const {x,y,z,eye,shield}=m.player
      const history=this.poses[side]
      if(history.length>=19)history.shift()
      history.push({x,y,z,eye,shield})
    }
    this.mirror()
    for (const [i, m] of this.games.entries()) if (this.tick - this.last[i] > 60) m.clear()
    // Resolve both views against the same pre-tick geometry. A hit is applied
    // immediately, alternating the first mover for same-tick fire.
    const first = this.games[this.tick % 2],
      second = this.games[1 - (this.tick % 2)]
    first.tick(step)
    if (first.wait > 0 && !second.wait) second.endRound(first.banner)
    second.tick(step)
    if (second.wait > 0 && !first.wait) first.endRound(second.banner)
    b.clock = a.clock
    a.wait = b.wait = Math.max(0, a.wait, b.wait)
    if (a.round !== prev) this.sync()
  }
  state() {
    const { round, clock, wait, banner, over, elapsed } = this.games[0]
    const players = this.games.map((m, i) => {
      const { x, y, z, vx, vy, vz, yaw, pitch, eye, hp, shield, kills, deaths, flash, dead, ground } =
        m.player
      const { slot, ammo, reserve, shots, hits, headKills, bestStreak, reload } = m
      return {
        x,
        y,
        z,
        vx,
        vy,
        vz,
        yaw,
        pitch,
        eye,
        hp,
        shield,
        kills,
        deaths,
        flash,
        dead,
        ground,
        climbing:m.player.ladder>=0,
        ladder:m.player.ladder,
        ladderSign:m.player.ladderSign,
        slot,
        ammo,
        reserve,
        shots,
        hits,
        headKills,
        bestStreak,
        rifleKills: m.rifleKills,
        reload,
        ping: this.ping[i],
        seq: this.sequence[i],
      }
    })
    return { type: 'state', tick: this.tick, round, clock, wait, banner, over, elapsed, players }
  }
}
