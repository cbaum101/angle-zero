import { api, developer, playerName } from './account'
import { peers } from './transport'
import { maps } from './field'
import type { Match } from './sim'

const reasons = {
  cheating: 'Suspected cheating',
  abuse: 'Harassment',
  disruption: 'Match disruption',
  profile: 'Inappropriate profile',
}
const submitted = new WeakSet<Match>()

export function reportOpponent(dialog: HTMLElement, match: Match) {
  const peer = peers.get(match)
  if (!peer?.duelCode || !peer.rival || !playerName() || playerName() === peer.rival) return
  const box = document.createElement('details')
  const title = document.createElement('summary')
  title.textContent = submitted.has(match) ? 'Report sent' : 'Report opponent · ' + peer.rival
  title.style.cursor = 'pointer'
  box.append(title)
  dialog.append(box)
  if (submitted.has(match)) return
  const reason = document.createElement('select')
  reason.setAttribute('aria-label', 'Report reason')
  reason.add(new Option('Choose a reason', ''))
  for (const [key, label] of Object.entries(reasons)) reason.add(new Option(label, key))
  const button = document.createElement('button')
  button.className = 'secondary'
  button.textContent = 'Send report'
  button.disabled = true
  const note = document.createElement('p')
  note.setAttribute('role', 'status')
  note.textContent = 'Your username, opponent, match and reason go to the developer for review.'
  box.append(note, reason, button)
  reason.onchange = () => (button.disabled = !reason.value)
  button.onclick = async () => {
    if (button.disabled || !reason.value) return
    button.disabled = reason.disabled = true
    try {
      const response = await api('report', {
        code: peer.duelCode,
        opponent: peer.rival,
        reason: reason.value,
      })
      submitted.add(match)
      box.replaceChildren(note)
      note.textContent = response.submitted
        ? 'Report sent for review.'
        : 'Already reported in this match.'
    } catch (error) {
      note.textContent = (error as Error).message
      reason.disabled = button.disabled = false
    }
  }
}

type Report = {
  id: number
  reporter: string
  opponent: string
  reason: keyof typeof reasons
  map: number
  created: number
}

export async function reviewReports(
  panel: (id: string, title: string, contents: string, wide: boolean) => void,
  back: () => void,
) {
  if (!developer) return
  panel(
    'reportReview',
    'Player reports',
    '<button id="opsReturn" class="secondary">Back to dashboard</button><p>Latest 25 open reports. Reviewing a report does not suspend the player.</p><div id="openReports" role="status">Loading…</div>',
    true,
  )
  document.getElementById('opsReturn')!.onclick = back
  const box = document.getElementById('openReports')!
  try {
    const { rows }: { rows: Report[] } = await api('reports')
    box.textContent = rows.length ? '' : 'No reports awaiting review.'
    for (const item of rows) {
      const row = document.createElement('div')
      row.className = 'row'
      const summary = document.createElement('span')
      summary.textContent =
        item.reporter +
        ' reported ' +
        item.opponent +
        ' · ' +
        reasons[item.reason] +
        ' · ' +
        maps[item.map] +
        ' · ' +
        new Date(item.created).toLocaleString()
      const mark = document.createElement('button')
      mark.textContent = 'Mark reviewed'
      mark.onclick = async () => {
        mark.disabled = true
        try {
          await api('review', { id: item.id })
          row.remove()
          if (!box.childElementCount && box.isConnected) void reviewReports(panel, back)
        } catch (error) {
          mark.textContent = 'Retry review'
          mark.disabled = false
        }
      }
      row.append(summary, mark)
      box.append(row)
    }
  } catch (error) {
    box.textContent = (error as Error).message
  }
}
