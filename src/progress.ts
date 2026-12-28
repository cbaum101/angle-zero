import type { Match } from './sim.ts'
export const duration = 90 * 86400000
export const tier = (xp: number) => Math.min(100, Math.floor(xp / 100))
export const seasonOpen = (start: number, now = Date.now()) => now >= start && now - start < duration
const paid = new WeakSet<Match>()
export function settle(m: Match, profile: { points: number; passXP: number; season: number }, now = Date.now()) {
  if (!m.over || m.practiceFill || m.hop || m.mode === 2 || paid.has(m)) return { xp: 0, pass: 0 }
  paid.add(m)
  const xp = 10 + m.player.kills + (m.victory ? 5 : 0)
  const pass = seasonOpen(profile.season, now)
    ? Math.min(10000 - profile.passXP, 100 + 5 * m.player.kills + (m.victory ? 40 : 0))
    : 0
  profile.points += xp
  profile.passXP += pass
  return { xp, pass }
}
