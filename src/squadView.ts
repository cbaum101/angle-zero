import type { Match } from './sim'
import { SquadView } from './spectator'
import './squadView.css'
export const observer = new SquadView()
let hud: HTMLElement
let panel: HTMLElement
let title: HTMLElement
let life: HTMLElement
function mount() {
  hud = document.getElementById('hud')!
  panel = document.createElement('aside')
  panel.id = 'squadView'
  panel.innerHTML =
    '<small>Spectating</small><strong></strong><b></b><span>← &nbsp; Switch teammate &nbsp; →</span>'
  title = panel.querySelector('strong')!
  life = panel.querySelector('b')!
  hud.append(panel)
  window.addEventListener(
    'keydown',
    (e) => {
      if (
        !observer.target ||
        hud.hidden ||
        !document.getElementById('overlay')?.hidden ||
        e.ctrlKey ||
        e.altKey ||
        e.metaKey
      )
        return
      if (e.code !== 'ArrowLeft' && e.code !== 'ArrowRight') return
      if (!e.repeat) observer.cycle(e.code)
      e.stopImmediatePropagation()
      e.preventDefault()
    },
    true,
  )
}
export function spectator(m: Match, dt: number) {
  const target = observer.update(m, dt)
  if (target) {
    if (!panel) mount()
    if (panel.hidden || !hud.classList.contains('watching')) {
      hud.classList.add('watching')
      panel.hidden = false
    }
    if (title.textContent !== target.name) title.textContent = target.name
    const health = target.hp + ' HP'
    if (life.textContent !== health) life.textContent = health
  } else if (panel && !panel.hidden) {
    panel.hidden = true
    hud.classList.remove('watching')
  }
  return target
}
