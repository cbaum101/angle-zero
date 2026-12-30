import { api, playerName } from './account'
import { formatTime } from './runHud'

type Rank = { rank: number; name: string; score: number }
export const drills = {
  bullseye: 'Bullseye',
  tiles: 'Tile Frenzy',
  sweep: 'Moving plates',
  micro: 'Micro Flick',
  pulse: 'Pulse',
  signal: 'Signal Lock',
}
export type Drill = keyof typeof drills
export const runBoards = { highline: 'Bunny Hop · Highline II', neon: 'Bunny Hop · Neon Drift', ...drills }
export type RunBoard = keyof typeof runBoards

export async function showRanks(box: HTMLElement, metric: RunBoard) {
  box.classList.add('runRanks')
  box.setAttribute('aria-live', 'polite')
  if (!playerName()) {
    box.textContent = 'Log in to view the top ten and post results.'
    return
  }
  box.textContent = 'Loading top ten…'
  try {
    const { rows }: { rows: Rank[] } = await api('boards', { metric })
    box.replaceChildren()
    if (!rows.length) {
      box.textContent = 'No submissions yet. Set the first score.'
      return
    }
    const entry = (position: string, name: string, result: string, rank = 0) => {
      const el = document.createElement('div')
      el.className = 'rankEntry' + (rank ? '' : ' rankHead')
      el.dataset.place = String(rank)
      const place = document.createElement('strong')
      place.textContent = position
      const handle = document.createElement('span')
      handle.textContent = name
      if (rank && name === playerName()) {
        const tag = document.createElement('label')
        tag.textContent = 'YOU'
        handle.append(tag)
      }
      const score = document.createElement('strong')
      score.textContent = result
      el.append(place, handle, score)
      box.append(el)
    }
    entry('Rank', 'Player', metric === 'highline' || metric === 'neon' ? 'Best time' : 'Best score')
    for (const { rank, name, score } of rows.slice(0, 10))
      entry(
        rank + (['', 'st', 'nd', 'rd'][rank] || 'th'),
        name,
        metric === 'highline' || metric === 'neon' ? formatTime(score) : score.toLocaleString(),
        rank,
      )
  } catch (error) {
    box.textContent = (error as Error).message
  }
}
