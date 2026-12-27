import type { Match } from './sim.ts'

export const emptyStats = () => ({
  matches: 0,
  wins: 0,
  kills: 0,
  deaths: 0,
  assists: 0,
  headshots: 0,
  bestKills: 0,
  bestRifle: 0,
  rifleKills: 0,
  bestStreak: 0,
  highestLevel: 1,
})
export type CareerStats = ReturnType<typeof emptyStats>

export function readStats(saved?: Partial<CareerStats>): CareerStats {
  const stats = emptyStats()
  for (const k of Object.keys(stats) as (keyof CareerStats)[]) {
    const value = saved?.[k]
    if (value !== undefined && Number.isSafeInteger(value) && value >= 0) stats[k] = value
  }
  stats.highestLevel = Math.min(100, Math.max(1, stats.highestLevel))
  stats.wins = Math.min(stats.wins, stats.matches)
  return stats
}

// Settled combat matches only. Compute percentages at display time so
// that per-match averages never distort the player's lifetime ratios.
export function addMatch(stats: CareerStats, m: Match, level: number) {
  if (m.horde || m.hop || m.mode === 2 || !m.over) return
  stats.matches++
  if (m.victory) stats.wins++
  stats.kills += m.player.kills
  stats.deaths += m.player.deaths
  stats.assists += m.assists
  stats.headshots += m.headKills
  stats.rifleKills += m.rifleKills
  stats.bestKills = Math.max(stats.bestKills, m.player.kills)
  stats.bestRifle = Math.max(stats.bestRifle, m.rifleKills)
  stats.bestStreak = Math.max(stats.bestStreak, m.bestStreak)
  stats.highestLevel = Math.max(stats.highestLevel, level)
}
