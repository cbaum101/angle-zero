import { runs as dayRuns, nightRuns } from './course'
import type { HopRun } from './bhop'
import type { Match } from './sim'
const el = (id: string) => document.getElementById(id)!
const digits = (v: number, n = 2) => String(v).padStart(n, '0')
const write = (id: string, value: string) => {
  const node = el(id)
  if (node.textContent !== value) node.textContent = value
}
export function formatTime(t: number) {
  const ms = Math.round(1000 * t)
  return Math.floor(ms / 60000) + ':' + digits(Math.floor(ms / 1000) % 60) + '.' + digits(ms % 1000, 3)
}
const record = (t: number) => (t ? formatTime(t) : '—')
export function runInfo(thumbnail: string, best: number, name="Highline II") {
  return `<div class="location selected" style="background-image:${thumbnail}"><span><b>${name}</b><small>10 stages · +1 level per finish · +2 total for beating the server record</small></span></div>
  <div class="runGuide"><b>Chain your jumps</b>
  <p>Hold <kbd>W</kbd> + <kbd>Space</kbd> to go. Steer with the mouse. Match a turn with <kbd>A</kbd> or <kbd>D</kbd> for speed.</p>
  <p>Hold <kbd>C</kbd> as you jump to clear high walls. Move off each tile within 3 seconds. Checkpoints are safe.</p>
  <p><kbd>R</kbd> retries the current level. Hold <kbd>Tab</kbd> to see your splits.</p>
  <b>Personal best &nbsp; ${record(best)}</b></div>`
}
export function runSummary(run: HopRun) {
  const runs=run.night?nightRuns:dayRuns
  if(run.practice>=0) return `<div class="runSheet"><b>Practice · ${runs[run.practice].name}</b><p>${run.falls} retries · Unranked</p></div>`
  return `<div class="runSheet"><div><b>Stage</b><span>Stage time</span><span>Split</span></div>${runs
    .map((stage, i) => {
      const end = run.splits[i]
      return `<div class="${i === run.level ? 'here' : ''}"><b>${digits(i + 1)} &nbsp; ${stage.name}</b><span>${end ? formatTime(end - (run.splits[i - 1] || 0)) : '—'}</span><span>${record(end)}</span></div>`
    })
    .join('')}<small>${run.falls} failed attempts &nbsp; · &nbsp; ${run.splits.length} / 10 cleared</small></div>`
}
export function runHUD(m: Match, best: number, unlocked: boolean, openBoard = false) {
  const run = m.hop!,
    hud = el('runHud'),
    board = el('board')
  const runs=run.night?nightRuns:dayRuns,pads=run.track
  const index = Math.min(run.level, runs.length - 1),
    stage = runs[index]
  if (hud.dataset.level !== String(index + 1) || hud.dataset.track!==stage.name) {
    hud.dataset.track=stage.name
    hud.dataset.level = String(index + 1)
    hud.style.setProperty('--tile', '#' + stage.color.toString(16).padStart(6, '0'))
    write('runLevel', (run.practice>=0?'Practice ':'Level ') + digits(index + 1) + ' / 10')
    write('runName', stage.name)
    el('runSteps').innerHTML = runs
      .map((_, i) => '<i class="' + (i < index ? 'done' : i === index ? 'live' : '') + '"></i>')
      .join('')
  }
  write('runTimer', formatTime(run.time))
  write('runSpeed', String(Math.round(m.player.speed / 0.01905)))
  write('runRecord', run.practice >= 0 ? '—' : record(best))
  write('runResets', run.falls + ' fails')
  write(
    'runToast',
    run.resetAge < 1.25
      ? run.resetReason === 'restart'
        ? 'Level restarted'
        : run.resetReason === 'timeout'
          ? 'Tile expired  /  Retry'
          : 'Missed  /  Retry'
      : run.dwell > 1.4
        ? 'Next tile  ·  ' + Math.max(0, 3 - run.dwell).toFixed(1) + 's'
        : '',
  )
  write(
    'runHint',
    unlocked
      ? 'Click to capture mouse'
      : !run.started || run.resetAge < 2
        ? 'W + Space   Jump     /     A D + Mouse   Steer     /     C   Tuck     /     R   Retry'
        : stage.walls?.length && (pads[run.standing].start || pads[run.standing + 1]?.h > 1)
          ? 'C + Space   Clear high walls'
          : '',
  )
  if (openBoard) board.hidden = false
  if (!board.hidden) {
    const stamp = 'hop' + run.splits.length + '-' + run.falls
    if (openBoard || board.dataset.snapshot !== stamp) {
      board.dataset.snapshot = stamp
      board.innerHTML = runSummary(run)
    }
  }
}
