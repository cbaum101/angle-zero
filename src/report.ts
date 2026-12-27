import { maps } from './field.ts'
import { killTargets, type Match } from './sim.ts'
import type { payout } from './vault.ts'

type Kill = Match['feed'][number]
type Grant = ReturnType<typeof payout>
type Frame = number[] // milliseconds, then x/z centimetres and HP for each actor

// Sample in simulation time, retaining just the action before the last elimination.
// No canvas reads, media encoder or per-frame allocations in the render path.
export class Tape {
  private next = 0
  private recent: Frame[] = []
  private event?: Kill
  clip?: { killer: number; victim: number; head: boolean; weapon: string; frames: Frame[] }
  sample(m: Match) {
    const e = m.feed.at(-1)
    const change = e && e !== this.event
    if (!change && m.elapsed < this.next) return
    const f = [Math.round(m.elapsed * 1000)]
    for (const a of m.actors) f.push(Math.round(a.x * 100), Math.round(a.z * 100), a.hp)
    this.recent.push(f)
    while (this.recent[0][0] < f[0] - 3200) this.recent.shift()
    this.next = m.elapsed + 0.08
    if (change) {
      this.event = e
      this.clip = {
        killer: e.killer.id,
        victim: e.victim.id,
        head: e.head,
        weapon: e.label,
        frames: this.recent.slice(),
      }
    }
  }
}
export function report(m: Match, tape: Tape, before: number, after: number, award: Grant, passTier: number) {
  const team = m.mode === 3
  const own = team ? m.total(m.side) : m.player.kills
  const rivals = m.actors.slice(1).sort((a, b) => b.kills - a.kills)
  const enemy = team ? m.total(1 - m.side) : (rivals[0]?.kills ?? 0)
  return {
    online: m.online,
    mode: m.mode,
    side: m.side,
    map: m.map,
    difficulty: m.difficulty,
    instant: m.instant,
    objective: m.objective ? { kit: m.objective.kit, reason: m.objective.reason } : undefined,
    target: m.objective ? 3 : team ? m.killTarget : m.mode === 0 ? 13 : 15,
    own,
    enemy,
    opponent: rivals[0]?.name ?? 'Opponent',
    outcome: m.victory ? 'Victory' : own === enemy ? 'Draw' : 'Defeat',
    seconds: Math.floor(m.elapsed),
    shots: m.shots,
    hits: m.hits,
    headKills: m.headKills,
    streak: m.bestStreak,
    players: m.actors.map((a) => ({
      id: a.id,
      name: a.name,
      side: a.side,
      kills: a.kills,
      deaths: a.deaths,
    })),
    before,
    after,
    award,
    passTier,
    clip: tape.clip,
  }
}
export type Report = ReturnType<typeof report>
const valid = (n: number) => Number.isSafeInteger(n) && n >= 0
const safe = (s: string) => typeof s === 'string' && /^[A-Za-z0-9 .·–_-]{1,36}$/.test(s)
// A recalled result is read-only. Never derive a new award from saved data.
export function readReport(r?: Report): Report | null {
  if (
    !r ||
    ![0, 1, 3].includes(r.mode) ||
    !valid(r.map) ||
    r.map >= maps.length ||
    ![0, 1].includes(r.side) ||
    typeof r.instant !== 'boolean' ||
    !valid(r.difficulty) ||
    r.difficulty > 4 ||
    !safe(r.opponent)
  )
    return null
  if (
    !['Victory', 'Draw', 'Defeat'].includes(r.outcome) ||
    !(r.objective !== undefined
      ? r.mode === 3 &&
        r.target === 3 &&
        !!r.objective &&
        typeof r.objective.kit === 'boolean' &&
        safe(r.objective.reason)
      : r.mode === 3
        ? killTargets.includes(r.target)
        : r.target === (r.mode === 0 ? 13 : 15))
  )
    return null
  const a = r.award
  if (
    !a ||
    ![
      a.xp,
      a.pass,
      a.credits,
      a.cases,
      a.bonus,
      a.levelBonus,
      r.before,
      r.after,
      r.own,
      r.enemy,
      r.seconds,
      r.shots,
      r.hits,
      r.headKills,
      r.streak,
      r.passTier,
    ].every(valid) ||
    r.after - r.before !== a.xp
  )
    return null
  if (
    !Array.isArray(r.players) ||
    !r.players.length ||
    r.players.length > 10 ||
    !r.players.every(
      (p, i) =>
        p && p.id === i && safe(p.name) && [0, 1].includes(p.side) && valid(p.kills) && valid(p.deaths),
    )
  )
    return null
  const c = r.clip
  if (
    c &&
    (!safe(c.weapon) ||
      !valid(c.killer) ||
      !valid(c.victim) ||
      !r.players[c.killer] ||
      !r.players[c.victim] ||
      !Array.isArray(c.frames) ||
      !c.frames.length ||
      c.frames.length > 140 ||
      !c.frames.every(
        (f) => Array.isArray(f) && f.length === r.players.length * 3 + 1 && f.every(Number.isSafeInteger),
      ))
  )
    return null
  return r
}
export function lineup(r: Report) {
  const team = r.players.filter((p) => r.mode !== 3 || p.side === r.side).slice(0, 5)
  const me = team.shift()!
  team.splice(Math.floor((team.length + 1) / 2), 0, me)
  return team
}
