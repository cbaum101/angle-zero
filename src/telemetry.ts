import { mirageRadar } from './mirageRadar'
import { balance } from './cash'
import { drillHud } from './drillHud'
import './recap.css'
import { nearby } from './combat'
import { maps, teams } from './field'
import { type Actor, type Match, modes, names } from './sim'
const el = (id: string) => document.getElementById(id)!
const board = el('board')
const card = document.createElement('aside')
card.id = 'recap'
card.hidden = true
card.setAttribute('role', 'status')
board.after(card)
const spawnGuard = document.createElement('div')
spawnGuard.id = 'spawnGuard'
spawnGuard.hidden = true
const progress = document.createElement('div')
progress.id = 'matchProgress'
progress.hidden = true
board.after(spawnGuard, progress)
const pickup = document.createElement('div'),
  award = document.createElement('div')
pickup.id = 'salvage'
award.id = 'chain'
award.setAttribute('role', 'status')
board.after(pickup, award)
let shown: Match['recap']
const ctx = (el('radar') as HTMLCanvasElement).getContext('2d')!
const hues = ['#81daff', '#ffae59']
const paths = [
  'M1 9h17l2-3h10V4h6v2h18v2h15v2H56v3H36l3 7-6 1-3-8h-6l-2 6h-4l1-7L2 16Z',
  'M19 5h31v7H34l-3 5h-5l-1 4h-8l4-11h-2Z M34 12h-6l-1 3h4Z',
  'M8 10h17V7h3v2h34q-4 6-14 6H28v3h-3v-3H8Z',
  'M1 11h18V9h7V6h-5V3h19v4h-7v2h12v2h24v2H45v2H34v4h-6v-4h-5l-3 5h-4l2-6L1 18Z',
]
const icon = (i: number, label: string) =>
  `<svg viewBox="0 0 70 24" aria-label="${label}"><title>${label}</title><path fill-rule="evenodd" d="${paths[i]}"/></svg>`
function portrait(a: Actor) {
  const mask = a.side
    ? 'M11 3H21L25 9V17L22 22L25 27H7L10 22L7 17V9Z'
    : 'M6 14V7L10 3H22L26 7V14L24 15V21L19 26H13L8 21V15Z'
  const detail = a.side ? 'M9 11H23L22 16H10Z M13 20H19V22H13Z' : 'M7 10H25V15H7Z M10 17L16 16L22 17L19 23H13Z'
  return `<svg viewBox="0 0 32 32"><path d="M0 32V29L12 23H20L32 29V32ZM0 0"/><path d="${mask}"/><path d="${detail}" fill="#07111a"/><path d="M11 12H15V13H11Z M17 12H21V13H17Z" fill="#f8fbff"/></svg>`
}
const who = (a: Actor) => `<b style="color:${hues[a.side]}">${a.id ? 'BOT ' + a.name : 'You'}</b>`
let last: Match | undefined
let next = 0
function write(id: string, key: string, fn: () => string) {
  const e = el(id)
  if (e.dataset.cache === key) return
  e.dataset.cache = key
  e.innerHTML = fn()
}
function radar(m: Match) {
  if (m.sceneId === 3) return mirageRadar(ctx, m.player)
  const c = ctx,
    p = m.player,
    field = m.field
  const scale = 212 / Math.hypot(field.w, field.d)
  c.resetTransform()
  c.clearRect(0, 0, 440, 440)
  c.translate(220, 220)
  c.rotate(p.yaw)
  c.scale(scale, scale)
  c.fillStyle = m.map ? '#385366' : '#764838'
  c.fillRect(-field.w, -field.d, field.w * 2, field.d * 2)
  c.strokeStyle = '#fff6'
  c.lineWidth = 0.17
  c.strokeRect(-field.w, -field.d, field.w * 2, field.d * 2)
  for (const box of field.boxes) {
    c.fillStyle = box.h > 1.9 ? '#c5b9ad' : '#a99480'
    c.fillRect(box.x - box.w / 2, box.z - box.d / 2, box.w, box.d)
  }
  for (const a of m.actors.slice(1)) {
    const ally = m.friendly(p, a)
    if (!a.hp) continue
    if (
      !ally &&
      m.mode !== 2 &&
      !(
        a.flash > 0 ||
        m.actors.some(
          (t) =>
            (t === p || m.friendly(t, p)) &&
            t.hp &&
            m.visible(t, a) &&
            (t.x - a.x) * Math.sin(t.yaw) + (t.z - a.z) * Math.cos(t.yaw) > 0,
        )
      )
    )
      continue
    c.fillStyle = ally ? hues[a.side] : '#ff4138'
    c.beginPath()
    c.arc(a.x, a.z, 1.05, 0, Math.PI * 2)
    c.fill()
    c.lineWidth = 0.2
    c.strokeStyle = '#111a'
    c.stroke()
  }
  c.translate(p.x, p.z)
  c.rotate(-p.yaw)
  c.fillStyle = '#ffffff45'
  c.beginPath()
  c.moveTo(0, 0)
  c.lineTo(-4, -6)
  c.lineTo(4, -6)
  c.fill()
  c.fillStyle = '#fff'
  c.beginPath()
  c.moveTo(0, -2)
  c.lineTo(1.4, 1.2)
  c.lineTo(0, 0.6)
  c.lineTo(-1.4, 1.2)
  c.closePath()
  c.fill()
  c.stroke()
}
let recapUntil = 0,
  recapMatch: Match | undefined
function deathCard(m: Match) {
  const data = m.recap
  if (!data && shown && m.instant && m.elapsed < recapUntil && m === recapMatch) {
    card.classList.add('compact')
    return
  }
  if (shown === data) return
  shown = data
  card.hidden = !data
  if (!data) {
    card.replaceChildren()
    return
  }
  recapUntil = m.elapsed + 1.85
  recapMatch = m
  card.classList.remove('compact')
  const kill = m.feed
    .slice()
    .reverse()
    .find((event) => event.victim === m.player)
  const attacker = kill?.killer
  const bot = data.killer.replace(/^BOT[ ·]+/i, '')
  const ix = attacker?.id ?? 0
  card.innerHTML = `<div class="recapHeading">Eliminated by${data.head ? '<strong>Headshot</strong>' : ''}</div>
    <div class="recapOpponent">
      ${attacker ? `<div class="recapFace side${attacker.side}">${portrait(attacker)}</div>` : ''}
      <div><b></b><span></span></div>
      ${kill ? icon(kill.icon, kill.label) : ''}
    </div>
    <div class="recapDamage"><span>Damage taken <b>${data.taken}</b><small>${m.received.summary(ix)}</small></span><span>Damage given <b>${data.given}</b><small>${m.inflicted.summary(ix)}</small></span></div>`
  card.querySelector('.recapOpponent b')!.textContent = 'BOT · ' + bot
  card.querySelector('.recapOpponent span')!.textContent = data.weapon
}
export function scoreboard(m?: Match) {
  board.hidden = !m
  if (!m) {
    // The course splits panel uses this same element while Tab is held.
    delete board.dataset.snapshot
    return
  }
  const pin = el('medal').querySelector('svg')?.outerHTML ?? ''
  const sorted = m.actors.slice().sort((a, b) => b.kills - a.kills || a.deaths - b.deaths || a.id - b.id)
  const group = (n: number) => {
    const players = sorted.filter((a) => n === -1 || a.side === n)
    const target = m.mode === 3 ? ' / ' + (m.objective ? 3 : m.killTarget) : ''
    const title = n === -1 ? 'Free for all' : teams[n] + ' &nbsp; ' + m.total(n) + target
    return `<section style="--team:${hues[n] || '#f6f6ef'}"><h3>${title}</h3><div class="line"><span>Player</span><span>Status</span><span>K</span><span>D</span><span>K/D</span></div>${players.map((a) => `<div class="line ${a.id ? '' : 'self'}"><b>${a.id ? 'BOT · ' + a.name : pin + 'YOU · ' + a.name}</b><span>${a.hp ? 'Active' : m.mode ? 'Respawn' : 'Down'}</span><b>${a.kills}</b><b>${a.deaths}</b><span>${(a.kills / Math.max(1, a.deaths)).toFixed(2)}</span></div>`).join('')}</section>`
  }
  const rules = m.objective
    ? 'Competitive C4 · First to 3'
    : m.mode === 3
      ? '5v5 · First to ' + m.killTarget + ' team kills'
      : modes[m.mode]
  const html = `<div class="boardTitle"><b>${maps[m.map]}</b> ${rules} &nbsp; / &nbsp; LOCAL</div><div class="sides">${m.mode === 1 ? group(-1) : group(m.side) + group(1 - m.side)}</div><div class="boardFoot">${m.hits} hits &nbsp; / &nbsp; ${m.headKills} headshot kills &nbsp; / &nbsp; ${m.bestStreak} best streak</div>`
  if (board.dataset.snapshot !== html || !board.firstElementChild?.classList.contains('boardTitle')) {
    board.innerHTML = html
    board.dataset.snapshot = html
  }
}
export function telemetry(m: Match, knife: number, credits: number, ownScore: number, rivalScore: number) {
  const actors = m.actors
  if (last !== m) {
    last = m
    next = 0
    progress.hidden = m.mode !== 3
    for (const k of ['feed', 'rack', 'roster', 'matchProgress']) delete el(k).dataset.cache
    el('emblem').innerHTML = el('menu').querySelector('.az')!.outerHTML
    el('cash').textContent = balance(credits)
  }
  deathCard(m)
  drillHud(m)
  const drop = nearby(m)
  const text = drop ? 'E   /   Swap   ·   ' + drop.label + '   ' + drop.mag + ' / ' + drop.reserve : ''
  if (pickup.textContent !== text) pickup.textContent = text
  const medal = m.medalUntil > m.elapsed && m.player.hp ? '◆   ' + m.medal : ''
  if (award.textContent !== medal) award.textContent = medal
  const shield = m.mode !== 2 && m.player.hp > 0 ? m.player.shield : 0
  if (spawnGuard.hidden !== !shield) spawnGuard.hidden = !shield
  if (shield) {
    const tenths = Math.ceil(shield * 10)
    const text = 'Spawn shield · ' + (tenths / 10).toFixed(1) + 's'
    if (spawnGuard.textContent !== text) spawnGuard.textContent = text
  }
  if (m.mode === 3) {
    write('matchProgress', ownScore + '/' + rivalScore, () =>
      [ownScore, rivalScore]
        .map((score) => `<i style="--progress:${(score / (m.objective ? 3 : m.killTarget)) * 100}%"></i>`)
        .join(''),
    )
  }
  if (next <= m.elapsed) {
    next = m.elapsed + 0.05
    radar(m)
    if (!board.hidden) scoreboard(m)
  }
  const side = m.side
  write('roster', actors.map((a) => +!!a.hp).join(''), () =>
    [side, 1 - side]
      .map(
        (n) =>
          `<div>${actors
            .filter((a) => a.side === n)
            .map(
              (a) =>
                `<span class="side${n} ${a.hp ? '' : 'fallen'}">${a.hp ? portrait(a) + (a.id ? 'B' + a.id : 'You') : '×'}</span>`,
            )
            .join('')}</div>`,
      )
      .join(''),
  )
  write('rack', [m.slot, knife, m.primaryModel, m.primaryLabel, m.pistolLabel].join('/'), () =>
    [m.primaryLabel, m.pistolLabel, names[2 + knife]]
      .map(
        (name, i) =>
          `<div class="${m.slot === i ? 'current' : ''}">${icon(!i && m.sniper ? 3 : i, name)}<b>${i + 1}</b>${m.slot === i ? '<small>' + name + '</small>' : ''}</div>`,
      )
      .join(''),
  )
  write('feed', m.feed.map((v) => v.until + ':' + v.victim.id).join('|'), () =>
    m.feed
      .map(
        (v) =>
          `<div class="${!v.killer.id || !v.victim.id ? 'own' : ''}">${who(v.killer)}${icon(v.icon, v.label)}${v.head ? '<i aria-label="Headshot">⊕</i>' : ''}${who(v.victim)}</div>`,
      )
      .join(''),
  )
  el('emblem').classList.toggle('flash', m.xp > 0.48)
}
