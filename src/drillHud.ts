import type { Match } from './sim'
const label = document.createElement('div')
const plot = document.createElement('canvas')
label.id = 'drillPrompt'
plot.id = 'sprayChart'
plot.width = plot.height = 250
const ctx = plot.getContext('2d')!
const coach = document.createElement('div')
coach.id = 'strafeCoach'
coach.innerHTML = '<span></span><div><i></i></div><strong></strong>'
const prompt = coach.querySelector('span')!
const fill = coach.querySelector('i')!
const verdict = coach.querySelector('strong')!
let last: unknown,
  amount = -1
export function drillHud(m: Match) {
  if (!plot.parentNode) document.getElementById('board')!.after(plot, label, coach)
  const drill = m.training
  const show = drill.available(m)
  label.hidden = !show
  plot.hidden = !show || drill.mode !== 3
  const run = drill.strafe
  coach.hidden = !show || !run
  if (!show) return
  const text = run
    ? drill.label + '   ·   X exit'
    : drill.mode
      ? 'T   /   Change drill   ·   ' + drill.label
      : 'Warm-up   /   T drills   ·   X counter-strafe'
  if (run) {
    const state = m.slot === 2 ? 'weapon' : m.reload ? 'reload' : !m.player.ground ? 'air' : run.phase
    if (coach.dataset.phase !== state) {
      coach.dataset.phase = state
      prompt.textContent = {
        start: 'Strafe with A or D',
        brake: 'Brake · Tap the opposite key',
        fire: 'Fire now',
        air: 'Land before firing',
        weapon: 'Equip a gun',
        reload: 'Reloading',
      }[state]
    }
    // The centered band is the same ±24% window used by the simulation.
    const scale = Math.min(1, m.player.speed / m.runSpeed)
    fill.style.transform = 'scaleX(' + scale.toFixed(3) + ')'
    if (verdict.textContent !== run.message) {
      verdict.textContent = run.message
      verdict.classList.toggle('good', run.message.startsWith('Hit'))
    }
  }
  if (label.textContent !== text) label.textContent = text
  label.classList.toggle('go', drill.mode === 2 && drill.active)
  const hits = drill.plot
  if (plot.hidden || (last === hits && amount === m.shots)) return
  last = hits
  amount = m.shots
  ctx.fillStyle = '#0b1828'
  ctx.fillRect(0, 0, 250, 250)
  ctx.strokeStyle = '#304862'
  ctx.beginPath()
  ctx.moveTo(125, 5)
  ctx.lineTo(125, 218)
  ctx.moveTo(5, 168)
  ctx.lineTo(245, 168)
  ctx.stroke()
  ctx.strokeStyle = '#4e728c'
  for (const r of [25, 50, 100]) {
    ctx.beginPath()
    ctx.arc(125, 168, r, 0, Math.PI * 2)
    ctx.stroke()
  }
  for (let i = 0; i < hits.length; i++) {
    const [dx, dy] = hits[i],
      x = Math.min(245, Math.max(5, 125 + dx * 1200)),
      y = Math.min(214, Math.max(5, 168 - dy * 1200))
    ctx.fillStyle = i === 0 ? '#6fffce' : i === hits.length - 1 ? '#fff' : '#ff8a55'
    ctx.beginPath()
    ctx.arc(x, y, i === hits.length - 1 ? 5 : 3.5, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.fillStyle = '#07111f'
  ctx.fillRect(0, 218, 250, 32)
  ctx.font = 'bold 18px Barlow'
  ctx.textAlign = 'center'
  ctx.fillStyle = '#cfe6fa'
  ctx.fillText('SPRAY    /    ' + hits.length + ' SHOTS', 125, 241)
}
