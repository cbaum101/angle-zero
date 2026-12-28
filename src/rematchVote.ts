import { api } from './account'
import { maps } from './field'
import { peers } from './transport'
import type { Match } from './sim'

const rules = ['Standard', 'AWP only', 'Deagle only']
type Result = { mine: number | null; other?: number; winner?: number }
const label = (id: number) => maps[id % 10] + ' · ' + rules[Math.floor(id / 10)]

// Only shown on the live debrief, never for saved matches or dedicated servers.
export function attachBallot(match: Match, again: (map: number, rule: number) => void) {
  const code = peers.get(match)?.duelCode
  if (!code || match.horde) return
  const vote = document.createElement('button')
  vote.id = 'voteNext'
  vote.textContent = 'Vote next'
  document.querySelector('#dialog #again')?.before(vote)
  vote.onclick = () => {
    const panel = document.getElementById('rooms') as HTMLDialogElement
    if (panel.open) return
    panel.innerHTML = `<small>PRIVATE DUEL　 /　 REMATCH</small><h2>Vote next</h2>
    <p>Each player picks one map and mode. Ties go to a coin flip. Vote within 3 minutes of the match ending.</p>
    <div class="roomCols">
      <label>Map<select id="ballotMap"></select></label>
      <label>Mode<select id="ballotMode"></select></label>
    </div>
    <button id="castBallot" disabled>Lock vote</button><button id="cancelBallot">Back</button>
    <output>Checking votes…</output>`
    const map = panel.querySelector<HTMLSelectElement>('#ballotMap')!
    const mode = panel.querySelector<HTMLSelectElement>('#ballotMode')!
    const action = panel.querySelector<HTMLButtonElement>('#castBallot')!
    const out = panel.querySelector('output')!
    maps.forEach((name, i) => map.add(new Option(name, String(i))))
    rules.forEach((name, i) => mode.add(new Option(name, String(i))))
    map.selectedIndex = (match.map + 1) % maps.length
    mode.selectedIndex = (match.duelRule + 1) % rules.length
    panel.querySelector<HTMLButtonElement>('#cancelBallot')!.onclick = () => panel.close()
    let timer = 0,
      accepted: number | undefined
    const end = Date.now() + 180000
    panel.addEventListener(
      'close',
      () => {
        clearTimeout(timer)
        if (accepted !== undefined) again(accepted % 10, Math.floor(accepted / 10))
      },
      { once: true },
    )
    const active = () => panel.open && out.isConnected
    async function check(cast = false) {
      if (!active()) return
      action.disabled = true
      map.disabled = mode.disabled = true
      try {
        const data: Result = await api(
          'ballot',
          cast ? { code, map: map.selectedIndex, rule: mode.selectedIndex } : { code },
        )
        if (!active()) return
        const { mine, other, winner } = data
        if (mine === null) {
          action.disabled = mode.disabled = map.disabled = false
          action.textContent = 'Lock vote'
          action.onclick = () => void check(true)
          out.textContent = 'Next in rotation selected. Change either option before voting.'
        } else {
          map.selectedIndex = mine % 10
          mode.selectedIndex = Math.floor(mine / 10)
          if (winner === undefined || other === undefined) {
            action.textContent = 'Vote locked'
            out.textContent = 'Waiting for the other player to choose Vote next…'
            if (Date.now() < end) timer = window.setTimeout(() => void check(), 2000)
            else out.textContent = 'Voting ended. Return to results for a regular rematch.'
            return
          }
          out.textContent =
            (other === mine ? 'Unanimous' : 'Rival chose ' + label(other) + ' · Coin flip') +
            ' → ' +
            label(winner)
          action.disabled = false
          action.textContent = 'Rematch · ' + label(winner)
          action.onclick = () => {
            accepted = winner
            panel.close()
          }
        }
      } catch (error) {
        if (!active()) return
        out.textContent = 'Vote unavailable or expired. A regular rematch is still available.'
        action.textContent = 'Retry'
        action.disabled = false
        action.onclick = () => void check()
      }
    }
    panel.showModal()
    void check()
  }
}
