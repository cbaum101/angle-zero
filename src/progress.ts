import type { Match } from './sim.ts'
export const duration = 90 * 86400000
export const tier = (xp: number) => Math.min(100, Math.floor(xp / 100))
export const seasonOpen = (start: number, now = Date.now()) => now >= start && now - start < duration
// Settle on the Eastern calendar, including both DST changes. Cache the
// current minute so HUD reads don't run Intl formatting on every frame.
const eastern = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'America/New_York' })
let minute = -Infinity, multiplier = 1
export function xpRate(now = Date.now()) {
  const key = Math.floor(now / 60000)
  if (minute !== key) {
    const day = eastern.format(now)
    multiplier = day === 'Sat' || day === 'Sun' ? 2 : 1
    minute = key
  }
  return multiplier
}
export function survivalGrant(kills: number, wave: number, victory: boolean, now = Date.now()) {
  const rate = xpRate(now)
  const base = kills * 2 + 5 * Math.max(0, wave - 1) + (victory ? 25 : 0)
  return { xp: base * rate, weekend: rate === 2 }
}
const paid = new WeakSet<Match>()
export function settle(m: Match, profile: { points: number; passXP: number; season: number }, now = Date.now()) {
  if (!m.over || m.practiceFill || m.hop || m.mode === 2 || paid.has(m)) return { xp: 0, pass: 0 }
  paid.add(m)
  const rate = xpRate(now)
  const xp = rate * (10 + m.player.kills + (m.victory ? 5 : 0))
  const pass = seasonOpen(profile.season, now)
    ? Math.min(10000 - profile.passXP, rate * (100 + 5 * m.player.kills + (m.victory ? 40 : 0)))
    : 0
  profile.points += xp
  profile.passXP += pass
  return { xp, pass }
}
