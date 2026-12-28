import type { Match } from './sim.ts'

// Only use after closing the transport. A disconnected player never controls
// a replacement, and practice results must not become online career results.
export function continueWithBot(m: Match) {
  if (!m.online || !m.netReady || m.mode !== 0 || m.horde || m.over ||
      m.actors.length !== 2 || m.actors.some(a => a.kills >= 13)) return false
  m.clear()
  m.online = m.relay = false
  m.practiceFill = true
  m.ping = m.rivalPing = 0
  m.netRound = m.netHit = m.netTick = undefined
  m.utility.peer = false
  m.utility.send = m.utility.blast = undefined
  m.actors[1].alias = undefined
  // Keep the series score. Replay an interrupted round from a fair start
  // and advance if the last point was already decided before disconnect.
  if (m.wait) ++m.round
  m.feed.length = 0
  m.reset()
  return true
}
