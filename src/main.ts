import {readSave,writeSave} from './account'
import { survey } from './survey'
import { balance, setUnlimited, unlimited } from './cash'
import { loadLevel, titles, type Expedition } from './expedition'
import { installExpedition } from './render'
import { Objective } from './objective'
import './fieldwork.css'
let tour: Expedition | undefined
let loading = 0
import { gunWheel } from './gunWheel'
import './style.css'
import { caseDesk } from './cases'
import nightShift from '../assets/night-shift.mp3'

import { maps, teams, primaryId, primaryNames, gloves } from './field'
import { performanceMode, prepareMap, thumbnails } from './render'
import { Actor, Match, clamp, difficulties, names, modes, skins, step } from './sim'
import { canvas, initialize, resize, preview, drawStudio, spin, draw, impact, gpu } from './render'
import { sound, unlock, volume } from './sound'
import { duration, tier } from './progress'
import {
  claimPin,
  bounty,
  goals,
  jobs,
  makeWallet,
  refresh,
  redeem,
  offers,
  payout,
  restore,
  profileProgress,
  wear,
  kits,
  price,
  colors,
  shopDay,
  type Item,
} from './vault'
import { cosmeticPic } from './render'
import './vault.css'
import './arsenal.css'
import './match.css'
import './run.css'
import './preferences.css'
import './cases.css'
import { HOP, killTargets } from './sim'
import './target.css'
import { Tape, report, readReport, type Report } from './report'
import { showDebrief } from './debrief'
import { lineupPhoto } from './render'
import './debrief.css'
import { runHUD, formatTime, runInfo, runSummary } from './runHud'
import { telemetry, scoreboard } from './telemetry'
import { briefing } from './briefing'
import { drawBriefing } from './render'
import { blood } from './splatter'
import pkg from '../package.json'
const $ = (id: string) => document.getElementById(id)!
function label(id: string, text: string) {
  const el = $(id)
  if (el.textContent !== text) el.textContent = text
}
function click(id: string, fn: () => void) {
  $(id).onclick = fn
}
const version = 'V' + pkg.version + ' ALPHA'
label('version', version)
const defaults = {
  map: 0,
  killTarget: 100,
  kit: true,
  competitive: false,
  devCash: false,
  bestRun: 0,
  combatMode: 3,
  side: 0,
  glove: 1,
  sniper: false,
  mode: 3,
  difficulty: 2,
  moving: true,
  instant: false,
  knife: 0,
  finish: 0,
  volume: 65,
  music: 24,
  instantCases: false,
  mute: false,
  sensitivity: 1,
  invert: false,
  fov: 70,
  scale: 1,
  shadows: true,
  lean: false,
  adaptive: true,
  bob: 0.8,
  left: false,
  stats: false,
  blood: true,
  cross: '#80ffbc',
  size: 19,
  gap: 3,
  thick: 2,
  markers: true,
  dynamic: false,
  xp: true,
  ratio: 'Native',
  points: 0,
  passXP: 0,
  season: Date.now(),
  wallet: makeWallet(),
  latest: null as Report | null,
}
type Options = typeof defaults
const options = { ...defaults }
function save() {
  try {
    writeSave(options)
  } catch {
    label('storage', 'Storage unavailable · Session only')
  }
}
try {
  const saved = readSave()
  for (const [k, v] of Object.entries(defaults))
    if (typeof v === typeof saved[k]) Object.assign(options, { [k]: saved[k] })
  options.wallet = restore(saved?.wallet)
  options.latest = readReport(saved?.latest)
} catch {
  options.wallet = makeWallet()
}
const o = options
setUnlimited(false)
if (!killTargets.includes(o.killTarget)) o.killTarget = 100
let autoFactor = 1,
  adjustAt = 0,
  rate = 0
for (const k of ['mode', 'combatMode', 'difficulty', 'knife', 'finish', 'map', 'side', 'glove'] as const)
  o[k] = clamp(
    Math.round(o[k]),
    0,
    { map: 1, side: 1, glove: 2, mode: HOP, combatMode: 3, difficulty: 4, knife: 2, finish: 3 }[k],
  )
for (const [key, lo, hi] of [
  ['volume', 0, 100],
  ['music', 0, 100],
  ['sensitivity', 0.1, 4],
  ['scale', 0.5, 1.25],
  ['fov', 55, 95],
  ['bob', 0, 1],
  ['size', 9, 42],
  ['thick', 1, 5],
  ['gap', 0, 8],
  ['passXP', 0, 10000],
  ['season', 0, Number.MAX_SAFE_INTEGER],
  ['bestRun', 0, Number.MAX_SAFE_INTEGER],
  ['points', 0, Number.MAX_SAFE_INTEGER],
] as const) {
  o[key] = Number.isFinite(o[key]) ? clamp(o[key], lo, hi) : defaults[key]
}
if (!/^#[a-f0-9]{6}$/i.test(o.cross)) o.cross = defaults.cross
const savedBlade = o.wallet.items[o.wallet.blade]
if (savedBlade) {
  o.knife = Math.floor((savedBlade.id - 12) / 4)
  o.finish = savedBlade.id % 4
}
const overlay = $('overlay'),
  dialog = $('dialog')
let page = 'home',
  modal = '',
  ready = false,
  paused = false,
  selection = 2 + o.knife,
  m: Match,
  lag = 0,
  frameTime = 0
let captureRetry = false
let unlocked = false,
  drag = false
const playing = () => page === 'game' && !paused && !m.over
const medals = ['Unit Zero', 'Switchyard', 'Long Wave', 'Century', 'First Light', 'Orbit 03']
const seals = [
  'M13 46L30 15H38L51 46H40L34 28L24 46ZM29 46L33 37L37 46Z',
  'M12 18H23L52 46H41ZM41 18H52L38 31L33 25ZM12 46L26 33L31 39L23 46Z',
  'M13 37H18L23 23L29 37L34 12L41 34L49 23L53 29L39 49L35 33L31 51L23 36L21 42H13Z',
  'M12 21L24 30L32 14L40 30L52 21L46 43H18ZM18 46H46V50H18Z',
  'M12 40H52V45H12ZM19 37A13 13 0 0 1 45 37ZM30 12H34V20H30ZM10 23L13 20L19 26L16 29ZM45 26L51 20L54 23L48 29Z',
  'M23 32A9 9 0 1 1 41 32A9 9 0 1 1 23 32ZM10 45Q7 31 43 17Q66 9 49 32L51 24Q31 24 10 45ZM15 47Q36 42 52 30Q40 49 15 47Z',
]
function enamel(i: number) {
  return (
    '<svg class="enamel" style="color:' +
    colors[i] +
    '" aria-hidden="true" viewBox="0 0 64 64"><path d="M32 2L58 17V47L32 62L6 47V17Z" fill="#182433" stroke="#8795a1" stroke-width="3"/><path d="M32 7L54 20V44L32 57L10 44V20Z" fill="#0f131e" stroke="currentColor" stroke-width="1.5"/><path fill="currentColor" stroke="none" d="' +
    seals[i] +
    '"/></svg>'
  )
}
function pinBoard(message = '') {
  const w = o.wallet
  const req = ['Starter', 'Finish Crossline', 'Finish Relay Yard', 'Win a 5v5', 'Enter code', 'Enter code']
  panel(
    'pins',
    'Pins & codes',
    '<div class="slot-line"><span>Profile pins</span><b>' +
      w.pins.filter(Boolean).length +
      ' / 6</b></div><div class="pinGrid">' +
      medals
        .map(
          (name, i) =>
            '<button class="loot" id="pin' +
            i +
            '" ' +
            (w.pins[i] ? '' : 'disabled') +
            '>' +
            enamel(i) +
            '<b>' +
            name +
            '</b><small>' +
            (w.pin === i ? 'Equipped' : w.pins[i] ? 'Equip' : req[i]) +
            '</small></button>',
        )
        .join('') +
      '</div><form id="codeForm"><input aria-label="Reward code" placeholder="ENTER REWARD CODE" id="code" maxlength="32" autocomplete="off"><button class="primary">Redeem</button></form><p role="status" id="codeStatus">' +
      (message ||
        'Pins appear on your local profile. Only completed matches count. Each code works once per local save.') +
      '</p>',
    true,
  )
  medals.forEach((name, i) =>
    click('pin' + i, () => {
      if (!w.pins[i]) return
      w.pin = i
      save()
      score()
      pinBoard(name + ' equipped')
    }),
  )
  $('codeForm').onsubmit = (e) => {
    e.preventDefault()
    const value = ($('code') as HTMLInputElement).value
    const status = claimPin(w, value)
    save()
    pinBoard(status)
  }
}
click('pins', () => pinBoard())
click('medal', () => pinBoard())

function score() {
  $('medal').innerHTML = enamel(o.wallet.pin)
  const { xp, lv } = profileProgress(o.points)
  document.querySelector('.level')!.textContent = String(lv)
  document.querySelector<HTMLElement>('.xpbar i')!.style.width =
    (lv === 50 ? 100 : (xp / (25 + 5 * lv)) * 100) + '%'
  document.querySelector<HTMLElement>('.profile')!.title = 'Level ' + lv + ' · ' + o.points + ' local XP'
}
const track = new Audio()
track.loop = true
function soundtrack() {
  track.volume = o.mute ? 0 : (o.music * o.volume) / 10000
  if (page !== 'cases' || !track.volume || document.hidden) track.pause()
  else if (track.paused) {
    if (!track.src) track.src = nightShift
    void track.play().catch(() => {})
  }
}
document.addEventListener('visibilitychange', soundtrack)
function audio() {
  soundtrack()
  volume(o.mute ? 0 : o.volume / 100)
  $('sound').innerHTML =
    '<svg viewBox="0 0 24 24"><path d="M3 9V15H7L12 19V5L7 9Z ' +
    (o.mute || !o.volume ? 'M16 9L22 15M16 15L22 9' : 'M16 8Q20 12 16 16M19 5Q26 12 19 19') +
    '"/></svg>'
}
function configure() {
  const course = o.mode === HOP
  if (o.mode !== 3) o.competitive = false
  if (!course) o.combatMode = o.mode
  const scene = course ? 2 : o.map
  $('combat').setAttribute('aria-pressed', String(!course))
  $('bhop').setAttribute('aria-pressed', String(course))
  if (ready) label('start', course ? 'Start run' : 'Play local')
  label(
    'chosen',
    o.competitive ? 'Competitive · C4' : o.mode === 3 ? '5v5 · First to ' + o.killTarget : modes[o.mode],
  )
  label('sideName', teams[o.side])
  label('arenaName', course ? 'Highline' : maps[o.map])
  label('ally', teams[o.side])
  $('hud').classList.toggle('rogue', o.side === 1)
  $('menu').classList.toggle('rogue', o.side === 1)
  if (ready) {
    performanceMode(o.lean)
    prepareMap(scene)
    $('thumb').style.backgroundImage = thumbnails[scene]
  }
  label(
    'chosenSub',
    course
      ? 'Highline  ·  Solo time trial'
      : maps[o.map] +
          '  ·  ' +
          (o.mode === 2
            ? (o.moving ? 'Moving' : 'Stationary') + ' target'
            : difficulties[o.difficulty] + ' bot' + (o.mode === 3 ? 's × 9' : o.mode === 1 ? 's' : '')),
  )
  score()
  audio()
  o.gap = Math.min(o.gap, Math.floor((o.size - 3) / 2))
  const c = $('cross')
  if (!o.blood) blood.reset()
  c.style.color = o.cross
  c.style.width = o.size + 'px'
  c.style.setProperty('--gap', o.gap + 'px')
  c.style.setProperty('--thick', o.thick + 'px')
  if (!o.stats) {
    label('fps', '')
    label('velocity', '')
  }
  if (ready)
    resize(o.scale * (o.adaptive && page === 'game' ? autoFactor : 1), o.ratio, o.shadows, page === 'game')
  save()
}
let cleanReport: (() => void) | undefined
function dismiss() {
  $('menu').inert = false
  $('hud').inert = false
  cleanReport?.()
  cleanReport = undefined
  overlay.classList.remove('reportOpen')
  dialog.removeAttribute('aria-label')

  overlay.hidden = true
  dialog.innerHTML = ''
  modal = ''
}
function go(target: string) {
  dismiss()
  scoreboard()
  $('briefing').hidden = true
  if (page === 'cases') desk.close()
  page = target
  $('caseDesk').hidden = target !== 'cases'
  $('casesTab').classList.toggle('active', target === 'cases')
  $('menu').hidden = target === 'game'
  $('hud').hidden = target !== 'game'
  $('front').hidden = target !== 'home'
  $('armory').hidden = target !== 'armory'
  $('lastMatch').hidden = !o.latest || target !== 'home'
  $('menu').inert = false
  $('hud').inert = false
  $('playTab').classList.toggle('active', target === 'home')
  $('arsenalTab').classList.toggle('active', target === 'armory')
  canvas.style.visibility = target === 'home' || target === 'cases' ? 'hidden' : 'visible'
  if (target !== 'game') {
    tour = undefined
    $('hud').classList.remove('exploring')
    label('velocity', '')
    document.exitPointerLock?.()
    label('fps', '')
  }
  configure()
}
function closePanel() {
  loading++
  if (modal === 'pause' || modal === 'buy') return resume()
  if (modal === 'results') return go('home')
  dismiss()
  if (page === 'game') pause()
}
function panel(id: string, title: string, inner: string, wide = false) {
  modal = id
  dialog.className = wide ? 'wide' : ''
  dialog.innerHTML =
    '<button class="close" aria-label="Close">×</button><div class="label">ANGLE ZERO &nbsp; / &nbsp; ' +
    version +
    '</div><h2>' +
    title +
    '</h2>' +
    inner
  dialog.querySelector('button')!.onclick = closePanel
  overlay.hidden = false
}
const button = (id: string, text: string, primary = false) =>
  '<button id="' + id + '" class="' + (primary ? 'primary' : 'secondary') + '">' + text + '</button>'
function setting(k: keyof Options, title: string, values?: string[] | [number, number, number]) {
  const value = o[k]
  let control: string
  if (typeof value === 'boolean') {
    control = `<input type="checkbox" ${value ? 'checked' : ''}>`
    if (k !== 'moving' && k !== 'instant')
      control = `<span class="switchBox">${control}<i aria-hidden="true"></i></span>`
  } else if (values && typeof values[0] === 'number') {
    control = `<span><input type="range" min="${values[0]}" max="${values[1]}" step="${values[2]}" value="${value}"><output aria-hidden="true"></output></span>`
  } else if (values) {
    control =
      '<select>' +
      values
        .map((text, i) => `<option ${value === i || text === value ? 'selected' : ''}>${text}</option>`)
        .join('') +
      '</select>'
  } else control = '<input type="color">'
  return `<label class="row" data-setting="${k}"><span>${title}</span>${control}</label>`
}

function syncSlider(input: HTMLInputElement) {
  const k = input.closest<HTMLElement>('[data-setting]')!.dataset.setting
  const v = input.valueAsNumber
  const unit = k === 'fov' ? '°' : k === 'music' || k === 'volume' ? '%' : ''
  const display = k === 'scale' || k === 'bob' ? Math.round(v * 100) + '%' : input.value + unit
  input.setAttribute('aria-valuetext', display)
  input.style.setProperty('--fill', ((v - +input.min) / (+input.max - +input.min)) * 100 + '%')
  input.parentElement!.querySelector('output')!.value = display
}

function crossPreview() {
  const preview = document.getElementById('crossPreview')
  if (!preview) return
  preview.style.color = o.cross
  preview.style.width = o.size + 'px'
  preview.style.setProperty('--gap', o.gap + 'px')
  preview.style.setProperty('--thick', o.thick + 'px')
  const gap = dialog.querySelector<HTMLInputElement>('[data-setting=gap] input')!
  gap.max = String(Math.min(8, Math.floor((o.size - 3) / 2)))
  gap.value = String(o.gap)
  syncSlider(gap)
}

function bind() {
  dialog.querySelectorAll<HTMLElement>('[data-setting]').forEach((row) => {
    const k = row.dataset.setting as keyof Options
    const el = row.querySelector<HTMLInputElement>('input,select')!
    if (el.type === 'color') el.value = o.cross
    if (el.type === 'range') syncSlider(el)
    el.oninput = () => {
      const v =
        el.type === 'checkbox'
          ? el.checked
          : typeof o[k] === 'number'
            ? el instanceof HTMLSelectElement
              ? el.selectedIndex
              : +el.value
            : el.value
      Object.assign(o, { [k]: v })
      if (el.type === 'range') syncSlider(el)
      if (k === 'volume') {
        o.mute = false
        dialog.querySelector<HTMLInputElement>('[data-setting=mute] input')!.checked = false
      }
      if (k === 'scale' || k === 'adaptive') autoFactor = 1
      configure()
      if (['gap', 'size', 'thick', 'cross'].includes(k)) crossPreview()
    }
  })
}
function settings() {
  const sections = [
    {
      title: 'Display',
      icon: 'M2 4H22V17H2ZM12 17V21M7 21H17',
      rows:
        setting('stats', 'Show FPS <kbd>I</kbd><small>Frame rate and movement speed during play</small>') +
        setting('fov', 'Vertical FOV', [55, 95, 1]) +
        setting('ratio', 'Aspect ratio', ['Native', '16:9', '4:3 stretch', '4:3 bars', '16:10']) +
        setting('scale', 'Render scale', [0.5, 1.25, 0.05]) +
        setting('adaptive', 'Adaptive resolution') +
        setting('shadows', 'Dynamic shadows') +
        setting('lean', 'Lightweight materials'),
    },
    {
      title: 'Controls',
      icon: 'M5 9A7 7 0 0 1 19 9V15A7 7 0 0 1 5 15ZM5 10H19M12 2V10',
      rows:
        setting('sensitivity', 'Mouse sensitivity', [0.1, 4, 0.05]) +
        setting('invert', 'Invert Y') +
        setting('left', 'Left hand <kbd>H</kbd>') +
        setting('bob', 'Weapon bob', [0, 1, 0.1]) +
        setting('blood', 'Blood effects') +
        setting('markers', 'Hit markers') +
        setting('xp', 'Kill XP popup'),
    },
    {
      title: 'Crosshair',
      icon: 'M3 12A9 9 0 1 0 21 12A9 9 0 1 0 3 12ZM1 12H8M16 12H23M12 1V8M12 16V23',
      rows:
        '<div class="aimSample" aria-label="Crosshair preview"><i id="crossPreview"></i></div>' +
        setting('cross', 'Crosshair color') +
        setting('size', 'Size', [9, 42, 1]) +
        setting('gap', 'Gap', [0, 8, 1]) +
        setting('thick', 'Thickness', [1, 5, 1]) +
        setting('dynamic', 'Movement gap'),
    },
    {
      title: 'Audio & cases',
      icon: 'M3 9H7L13 4V20L7 15H3ZM16 8Q20 12 16 16M19 5Q26 12 19 19',
      rows:
        setting('volume', 'Master volume<small>Controls game sounds and case music</small>', [0, 100, 1]) +
        setting('mute', 'Mute all audio') +
        setting('music', 'Case music<small>Set to 0% to listen to game sounds only</small>', [0, 100, 1]) +
        setting('instantCases', 'Instant reveals<small>Skip the case opening animation</small>'),
    },
  ]
  const tabs = sections
    .map(
      ({ title, icon }, i) =>
        `<button id="prefTab${i}" role="tab" aria-controls="prefs${i}"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="${icon}"/></svg>${title}</button>`,
    )
    .join('')
  const body = sections
    .map(({ rows }, i) => `<div id="prefs${i}" role="tabpanel" aria-labelledby="prefTab${i}" hidden>${rows}</div>`)
    .join('')
  panel(
    'options',
    'Settings',
    `<div role="tablist" aria-label="Settings categories">${tabs}</div>
     <div class="prefsBody">${body}</div>
     <div class="prefsFoot">
       <button id="reset">Reset settings</button>
       <small>Changes save on this device</small>
       <button id="done">Done</button>
     </div>`,
    true,
  )
  dialog.classList.add('preferences')
  const select = (active: number) => {
    sections.forEach((_, i) => {
      const tab = $('prefTab' + i)
      tab.setAttribute('aria-selected', String(i === active))
      tab.tabIndex = i === active ? 0 : -1
      $('prefs' + i).hidden = i !== active
    })
    dialog.querySelector('.prefsBody')!.scrollTop = 0
  }
  sections.forEach((_, i) => {
    const tab = $('prefTab' + i)
    click(tab.id, () => select(i))
    tab.onkeydown = (e) => {
      const offset = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
      if (!offset) return
      e.preventDefault()
      const next = (i + offset + sections.length) % sections.length
      select(next)
      $('prefTab' + next).focus()
    }
  })
  select(0)
  bind()
  crossPreview()
  click('reset', () => {
    for (const key of Object.keys(defaults).slice(
      Object.keys(defaults).indexOf('volume'),
      Object.keys(defaults).indexOf('points'),
    ) as (keyof Options)[])
      Object.assign(o, { [key]: defaults[key] })
    autoFactor = 1
    configure()
    settings()
  })
  click('done', closePanel)
  const close = dialog.querySelector<HTMLButtonElement>('.close')!
  close.onkeydown = (e) => {
    if (e.key === 'Tab' && e.shiftKey) {
      e.preventDefault()
      $('done').focus()
    }
  }
  $('done').onkeydown = (e) => {
    if (e.key === 'Tab' && !e.shiftKey) {
      e.preventDefault()
      close.focus()
    }
  }
  $('prefTab0').focus()
}
function selectMode(i: number) {
  o.mode = i
  configure()
}
click('combat', () => {
  if (o.mode === HOP) selectMode(o.combatMode)
  else setup()
})
click('bhop', () => {
  selectMode(HOP)
  setup()
})
function targetControl() {
  return `<div class="targetPicker">
    <label for="killTarget">Team kill target</label>
    <output id="killTargetValue" for="killTarget">${o.killTarget}</output>
    <input type="range" id="killTarget" min="25" max="100" step="25" value="${o.killTarget}">
    <div aria-hidden="true"><span>25</span><span>50</span><span>75</span><span>100</span></div>
  </div>`
}
function setup() {
  if (!ready) return
  const course = o.mode === HOP
  if (!course) prepareMap(1)
  panel(
    'setup',
    'Local match',
    '<div class="config-grid"><div><div class="label">01 &nbsp; / &nbsp; ARENA</div>' +
      (course
        ? runInfo(thumbnails[2], o.bestRun)
        : maps
            .map(
              (name, i) =>
                '<button id="map' +
                i +
                '" class="location ' +
                (i === o.map ? 'selected' : '') +
                '"><span><b>' +
                name +
                '</b><small>' +
                ['Indoor · 33 × 40 m', 'Outdoor · 36 × 48 m'][i] +
                '</small></span></button>',
            )
            .join('')) +
      (o.competitive
        ? '<p>First to 3 rounds · Hold E to plant or defuse. NOVA kits cut 10 seconds to 5.</p>' +
          setting('kit', 'NOVA defuse kit')
        : o.mode === 3
          ? targetControl()
          : '') +
      '</div><div><div class="label">02 &nbsp; / &nbsp; RULES</div>' +
      modes
        .map(
          (name, i) =>
            '<button id="mode' +
            i +
            '" class="pick ' +
            (i === o.mode && !o.competitive ? 'active' : '') +
            '">' +
            name +
            '<small>' +
            [
              'First to 13 · 60s rounds',
              '3 bots · 15 kills or 3 min',
              'No return fire · Unlimited time',
              '9 bots · First to ' + o.killTarget,
              'Solo · 10 levels',
            ][i] +
            '</small></button>',
        )
        .join('') +
      '<button id="bombMode" class="pick ' +
      (o.competitive ? 'active' : '') +
      '">Competitive C4<small>5v5 · Plant / Defuse</small></button>' +
      (course
        ? ''
        : o.mode === 2
          ? setting('moving', 'Moving target')
          : setting('difficulty', 'Bot skill', difficulties)) +
      (o.mode === 1 || (o.mode === 3 && !o.competitive) ? setting('instant', 'Instant respawn') : '') +
      '<div class="label">03 &nbsp; / &nbsp; YOUR SIDE</div><div class="sides">' +
      teams
        .map(
          (team, i) =>
            '<button id="side' +
            i +
            '" class="pick ' +
            (i === o.side ? 'selected' : '') +
            '"><span>' +
            team +
            '</span><small>' +
            ['Response', 'Raiders'][i] +
            '</small></button>',
        )
        .join('') +
      '</div>' +
      button('accept', course ? 'Start run' : 'Apply', true) +
      '</div></div>',
    true,
  )
  maps.forEach((_, i) => {
    if (!course) {
      $('map' + i).style.backgroundImage = thumbnails[i]
      click('map' + i, () => {
        o.map = i
        configure()
        setup()
      })
    }
    click('side' + i, () => {
      o.side = i
      configure()
      setup()
    })
  })
  modes.forEach((_, i) =>
    click('mode' + i, () => {
      o.competitive = false
      o.mode = i
      configure()
      setup()
    }),
  )
  bind()
  click('bombMode', () => {
    o.mode = 3
    o.competitive = true
    configure()
    setup()
  })
  if (o.mode === 3 && !o.competitive) {
    const slider = $('killTarget') as HTMLInputElement
    const updateTarget = () => {
      slider.setAttribute('aria-valuetext', o.killTarget + ' team kills')
      slider.style.setProperty('--progress', ((o.killTarget - 25) / 75) * 100 + '%')
      label('killTargetValue', String(o.killTarget))
      $('mode3').querySelector('small')!.textContent = '9 bots · First to ' + o.killTarget
    }
    slider.oninput = () => {
      o.killTarget = slider.valueAsNumber
      updateTarget()
      configure()
    }
    updateTarget()
  }
  click('accept', course ? start : dismiss)
}
function controls() {
  const pairs = [
    ['Move / Look', 'W A S D  /  Mouse'],
    ['Fire or slash / Scope or thrust', 'Left / Right mouse'],
    ['Buy primary / Cycle gloves', 'B / G'],
    ['Walk / Crouch', 'Shift / Ctrl or C'],
    ['Jump / Chain jumps', 'Space / Hold Space'],
    ['Rifle / Pistol / Knife', '1 / 2 / 3 or scroll'],
    ['Live scoreboard / Pistol', 'Hold Tab / Q'],
    ['Switch hands / Reset hop stage', 'H / R'],
    ['Toggle FPS and speed', 'I'],
    ['Reload / Inspect', 'R / F'],
    ['Cycle knife / Finish', 'K / V'],
    ['Pause or release cursor', 'Esc or P'],
  ]
  panel(
    'controls',
    'Controls',
    pairs.map(([a, b]) => '<div class="row">' + a + '<b>' + b + '</b></div>').join('') +
      button('done', 'Done', true),
  )
  click('done', closePanel)
}
const area = $('viewarea')
area.tabIndex = 0
area.setAttribute('aria-label', 'Rotate with arrow keys. Use plus and minus to zoom. Home resets the view.')
const sidebar = document.createElement('div')
sidebar.id = 'loadout'
$('armory').prepend(sidebar)
sidebar.append(...document.querySelectorAll('#armory > .label, #armory > h2, #armory > #list, #armory > #kit'))
area.insertAdjacentHTML(
  'afterend',
  '<div id="turntable"><button id="less" aria-label="Zoom out">−</button><button id="recenter">Reset view</button><button id="more" aria-label="Zoom in">+</button></div>',
)
function resetStudio() {
  spin.x = 0.1
  spin.y = -0.14
  spin.zoom = 1
}
function arsenal() {
  if (!ready) return
  go('armory')
  if (selection === 0 || selection === 5) selection = o.sniper ? 5 : 0
  resetStudio()
  updateStudio()
}
function updateStudio() {
  const focus = document.activeElement?.id
  const scroll = sidebar.scrollTop
  const items = [
    primaryNames[primaryId(o.side, false)],
    o.side ? 'S-9 Compact' : 'S-9 Silent',
    ...names.slice(2),
    primaryNames[primaryId(o.side, true)],
    'Sport gloves',
  ]
  const blade = selection >= 2 && selection <= 4
  const hands = selection === 6
  const item = hands ? handItem() : blade ? o.wallet.items[o.wallet.blade] : gunItem()
  sidebar.querySelector('.label')!.textContent = teams[o.side] + '  /  Loadout'
  $('list').innerHTML = [0, 5, 1, 2, 3, 4]
    .map((i) => {
      const equipped = i === 1 || (i === 0 && !o.sniper) || (i === 5 && o.sniper) || o.knife + 2 === i
      const section =
        i === 0 ? '01 &nbsp; Primary' : i === 1 ? '02 &nbsp; Sidearm' : i === 2 ? '03 &nbsp; Knife' : ''
      return (
        (section ? '<div class="label">' + section + '</div>' : '') +
        '<button id="item' +
        i +
        '" class="pick ' +
        (selection === i ? 'active' : '') +
        '" aria-pressed="' +
        equipped +
        '">' +
        items[i] +
        '<small>' +
        (equipped ? 'Equipped' : 'Equip') +
        '</small></button>'
      )
    })
    .join('')
  for (let i = 0; i < 6; i++)
    click('item' + i, () => {
      if (i === 0 || i === 5) o.sniper = i === 5
      else if (i >= 2) {
        if (i - 2 !== o.knife) o.wallet.blade = -1
        o.knife = i - 2
      }
      selectStudio(i)
    })
  $('kit').innerHTML =
    '<button id="item6" class="label ' +
    (hands ? 'active' : '') +
    '">04 &nbsp; Sport gloves &nbsp; ›</button><div class="samples">' +
    gloves
      .map(
        (g, i) =>
          '<button title="' +
          g +
          '" aria-label="' +
          g +
          '" id="glove' +
          i +
          '" class="' +
          (!handItem() && o.glove === i ? 'selected' : '') +
          '"></button>',
      )
      .join('') +
    '</div><small>' +
    handName() +
    '</small>'
  click('item6', () => selectStudio(6))
  gloves.forEach((_, i) =>
    click('glove' + i, () => {
      o.wallet.hands = -1
      o.glove = i
      selectStudio(6)
    }),
  )
  const swatches = blade
    ? ['#ae40ff,#283dc8', '#650924,#f44157', '#044836,#4df5c1', '#14297f,#329aff']
    : hands
      ? []
      : ['#626b76,#141923', '#ee6cf9,#362597 48%,#392369,#81e3ff']
  const titles = blade ? skins : ['Carbon Black', 'Void Current']
  $('swatches').innerHTML =
    swatches
      .map((paint, i) => {
        const active = blade ? o.wallet.blade < 0 && i === o.finish : o.wallet.gun === -1 - i
        return (
          '<button id="gem' +
          i +
          '" title="' +
          titles[i] +
          '" aria-label="' +
          titles[i] +
          '" aria-pressed="' +
          active +
          '" style="background:linear-gradient(125deg,' +
          paint +
          ')" class="' +
          (active ? 'active' : '') +
          '"></button>'
        )
      })
      .join('') + '<button id="locker" class="access">Open locker &nbsp; ›</button>'
  click('locker', () => {
    shop(2)
  })
  swatches.forEach((_, i) =>
    click('gem' + i, () => {
      if (blade) {
        o.wallet.blade = -1
        o.finish = i
      } else o.wallet.gun = -1 - i
      selectStudio(selection)
    }),
  )
  label('itemName', items[selection])
  label(
    'finishName',
    (blade ? bladeName() : hands ? handName() : gunName()) +
      (item ? ' · ' + wear[item.wear] + ' / #' + item.seed : ''),
  )
  preview(
    selection === 5 ? 0 : selection,
    blade ? o.finish : 0,
    primaryId(o.side, selection === 5),
    item,
    o.wallet.gun === -2,
    hands ? o.glove : 0,
    o.wallet.items[o.wallet.blade],
  )
  if (focus && !modal) document.getElementById(focus)?.focus({ preventScroll: true })
  sidebar.scrollTop = scroll
}
function selectStudio(id: number) {
  if (selection !== id) resetStudio()
  selection = id
  save()
  updateStudio()
}
let startX = 0,
  startY = 0
function zoomStudio(delta: number) {
  spin.zoom = clamp(spin.zoom + delta, 0.55, 1.27)
}
function turnStudio(dx: number, dy: number) {
  spin.x = clamp(spin.x + dy, -Math.PI / 2, Math.PI / 2)
  spin.y = (spin.y + dx) % (2 * Math.PI)
}
click('recenter', resetStudio)
click('more', () => zoomStudio(0.1))
click('less', () => zoomStudio(-0.1))
area.ondblclick = resetStudio
area.onpointerdown = (e) => {
  if (e.button !== 0 || !e.isPrimary) return
  area.setPointerCapture(e.pointerId)
  drag = true
  startX = e.clientX
  startY = e.clientY
}
area.onpointerup = area.onpointercancel = area.onlostpointercapture = () => (drag = false)
area.onpointermove = (e) => {
  if (!drag || !area.hasPointerCapture(e.pointerId)) return
  turnStudio((e.clientX - startX) * 0.011, (e.clientY - startY) * 0.011)
  startX = e.clientX
  startY = e.clientY
}
area.onwheel = (e) => {
  if (e.ctrlKey || e.metaKey) return
  e.preventDefault()
  zoomStudio(clamp(-e.deltaY * (e.deltaMode ? 0.05 : 0.001), -0.2, 0.2))
}
area.onkeydown = (e) => {
  if (modal || e.ctrlKey || e.metaKey) return
  if (e.key === 'Home') resetStudio()
  else if (e.key === '+' || e.key === '=') zoomStudio(0.1)
  else if (e.key === '-') zoomStudio(-0.1)
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') turnStudio(e.key === 'ArrowLeft' ? -0.12 : 0.12, 0)
  else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') turnStudio(0, e.key === 'ArrowUp' ? -0.12 : 0.12)
  else return
  e.preventDefault()
}
click('sound', () => {
  o.mute = !o.mute
  configure()
})
click('full', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {
    panel('info', 'Fullscreen', 'Use F11 or open the game in its own browser window.')
  }
})
click('notes', () =>
  panel(
    'notes',
    'Patch notes',
    '<b>0.8 &nbsp; / &nbsp; FIELDWORK</b><p>Play Competitive C4. Open the wheel with B, collect a primary with E and cycle Warm-up drills with T. </p><b>0.7 &nbsp; / &nbsp; FINAL FRAME</b><p>Set a 5v5 target of 25, 50, 75 or 100. Review your squad, final elimination and profile XP from Last match on Play.</p><b>0.6 &nbsp; / &nbsp; NIGHT SHIFT</b><p>Visit Cases to collect daily rewards, see exact odds and open up to ten drops. Manage your locker and exchange spare items for earned AZ. Find the frame counter in Settings under Display. Change music volume or skip reels under Audio &amp; Cases.</p><b>0.5 &nbsp; / &nbsp; HIGHLINE</b><p>Run ten Bunny Hop stages. Hold Space and steer to chain jumps. Crouch for high steps. H swaps hands in every mode. Assault rifles now stay at hip fire.</p><b>0.4 &nbsp; / &nbsp; HIGH GROUND</b><p>Both arenas expanded. Take the stairs to the Crossline galleries. Hold Tab for live scores, Q for your pistol, I for frame rate. Select a faction before you deploy. Toggle impact effects in Settings.</p><p>Choose Crossline or Relay Yard, then play for NOVA or ROGUE. Both sides have matching weapon stats. In 5v5, you and four bots take on five opposing bots. First team to your chosen target wins.</p><p>Press B for your rifle or sniper. Hold right click to scope. With the knife, left click slashes and right click thrusts.</p><p>Press G to change sport gloves or F to inspect. Finish a match for XP and free pass rewards. Warm-up is unscored. Progress saves in this browser.</p>',
  ),
)
click('credits', () =>
  panel(
    'credits',
    'Asset credits',
    '<p>Original procedural arms and weapons</p><p>Three.js · MIT &nbsp; / &nbsp; Barlow · SIL OFL</p>',
  ),
)
click('controls', controls)
click('settingsTab', settings)
click('playTab', () => go('home'))
click('arsenalTab', arsenal)
click('config', setup)
overlay.onclick = (e) => {
  if (e.target === overlay && modal !== 'pause') closePanel()
}
let tape = new Tape()
function debrief(animate: boolean) {
  const r = o.latest
  if (!r) return
  dismiss()
  modal = 'results'
  $('menu').inert = true
  $('hud').inert = true
  document.exitPointerLock?.()
  overlay.hidden = false
  overlay.classList.add('reportOpen')
  dialog.className = 'debrief'
  dialog.setAttribute('aria-label', 'Match results')
  const reuse = () => {
    Object.assign(o, { map: r.map, mode: r.mode, side: r.side, difficulty: r.difficulty, instant: r.instant })
    o.competitive = !!r.objective
    if (r.objective) o.kit = r.objective.kit
    else if (r.mode === 3) o.killTarget = r.target
    go('home')
  }
  cleanReport = showDebrief(dialog, r, animate, lineupPhoto, {
    home: () => go('home'),
    setup: () => {
      reuse()
      setup()
    },
    rematch: () => {
      reuse()
      start()
    },
  })
}
click('lastMatch', () => debrief(false))
const bladeName = () => (o.wallet.blade >= 0 ? kits[o.wallet.items[o.wallet.blade].id] : skins[o.finish])
const gunItem = () => o.wallet.items[o.wallet.gun]
const handItem = () => o.wallet.items[o.wallet.hands]
const gunName = () => (gunItem() ? kits[gunItem().id] : o.wallet.gun === -2 ? 'Void Current' : 'Carbon Black')
const handName = () => (handItem() ? kits[handItem().id] : gloves[o.glove])
let activePage = 0,
  openedDay = -1
function pass(first = Math.min(9, Math.floor(tier(o.passXP) / 10))) {
  refresh(o.wallet)
  save()
  const level = tier(o.passXP),
    days = Math.max(0, Math.ceil((o.season + duration - Date.now()) / 86400000))
  activePage = first
  const cards = Array.from({ length: 10 }, (_, i) => {
    const n = 10 * first + i + 1
    return (
      '<div class="passCard ' +
      (n <= level ? 'owned' : n === level + 1 ? 'next' : '') +
      '"><small>TIER ' +
      String(n).padStart(2, '0') +
      '</small><b>' +
      (n === 100 ? 'GILT ABYSS' : n % 5 ? '$25' : '1 CASE') +
      '</b><small>' +
      (n <= level ? 'Earned' : n === 100 ? 'Gloves · #777' : n % 5 ? 'Credits' : 'Token') +
      '</small></div>'
    )
  }).join('')
  panel(
    'pass',
    'Operation Genesis',
    '<div class="slot-line"><span class="blue">Season 01 &nbsp; / &nbsp; Free pass &nbsp; · &nbsp; ' +
      (days ? days + ' days left' : 'Ended') +
      '</span><span>Tier ' +
      level +
      ' / 100 &nbsp; · &nbsp; ' +
      o.passXP +
      ' XP</span></div><div class="track"><i style="width:' +
      (level === 100 ? 100 : o.passXP % 100) +
      '%"></i></div><div class="passRow">' +
      cards +
      '</div><div class="vaultNav"><button id="prev">‹ Previous</button><span>' +
      (first + 1) +
      ' / 10</span><button id="next">Next ›</button></div><div class="slot-line"><b>Daily contracts</b><small>Refresh &nbsp; 7 PM ET</small></div><div class="jobs">' +
      jobs
        .map(
          (j, i) =>
            '<div><span>' +
            j +
            '</span><b>' +
            o.wallet.counts[i] +
            ' / ' +
            goals[i] +
            '</b><small>' +
            (o.wallet.counts[i] === goals[i] ? 'Paid' : '$' + bounty[i]) +
            '</small></div>',
        )
        .join('') +
      '</div><p>Complete a match for 100 pass XP, plus 5 per kill and 40 for a win. Every 100 pass XP unlocks a tier automatically. Tier 100 awards Gilt Abyss gloves in Mintline, pattern 777. Warm-up and early exits give no rewards.</p>' +
      button('wallet', 'Shop & cases  ·  ' + balance(o.wallet.credits), true),
    true,
  )
  ;($('prev') as HTMLButtonElement).disabled = first === 0
  ;($('next') as HTMLButtonElement).disabled = first === 9
  click('prev', () => pass(first - 1))
  click('next', () => pass(first + 1))
  click('wallet', () => shop())
}
const desk = caseDesk($('caseDesk'), o.wallet, {
  save,
  instant: () => o.instantCases,
  blade: (id: number) => {
    o.knife = Math.floor((id - 12) / 4)
    o.finish = (id - 12) % 4
    selection = o.knife + 2
  },
  preview: (id: number) => {
    selection = id >= 12 ? o.knife + 2 : id >= 6 ? 6 : o.sniper ? 5 : 0
    arsenal()
  },
  pass: () => pass(),
  exit: () => arsenal(),
  card: (it) => (ready ? cosmeticPic(it) : null),
})
function cases(locker = false, note = '') {
  const returnToArsenal = page === 'armory' && locker
  go('cases')
  desk.show(locker, note, returnToArsenal)
}
click('casesTab', () => cases())
function card(item: Item, action: string, id: string) {
  return (
    '<button class="loot" id="' +
    id +
    '" style="--glow:' +
    colors[item.id % 6] +
    '"><small>' +
    (item.id >= 6 ? 'Sport gloves' : 'Firearms') +
    ' &nbsp; / &nbsp; ' +
    wear[item.wear] +
    '</small><img src="' +
    cosmeticPic(item) +
    '" alt=""><b>' +
    kits[item.id] +
    '</b><small>' +
    action +
    '</small></button>'
  )
}
function shop(section = 0, note = '') {
  if (!ready) return
  const w = o.wallet
  openedDay = shopDay()
  refresh(w, openedDay)
  save()
  if (section) return cases(section === 2, note)
  const tabs = ['Rotation', 'Cases · ' + w.cases, 'Locker · ' + w.items.length]
  const head =
    '<div class="vaultNav">' +
    tabs
      .map(
        (t, i) => '<button id="pane' + i + '" class="' + (section === i ? 'active' : '') + '">' + t + '</button>',
      )
      .join('') +
    '<b>' +
    balance(w.credits) +
    '</b></div>'
  const binders: (() => void)[] = []
  const list = offers()
  const content =
    '<div class="lootGrid">' +
    list
      .map((id) => {
        const owned = w.items.some((x) => x.id === id && x.wear === 0)
        binders.push(() =>
          click('redeem' + id, () => {
            if (owned) return shop(2)
            if (shopDay() !== openedDay) return shop(0, 'Rotation refreshed')
            if (!unlimited() && w.credits < price(id))
              return shop(0, 'Earn ' + (price(id) - w.credits) + ' more credits to unlock ' + kits[id] + '.')
            confirmRedeem(id)
          }),
        )
        return card({ id, wear: 0, seed: 0 }, owned ? 'Owned · View' : '$' + price(id), 'redeem' + id)
      })
      .join('') +
    '</div><p>New rotation at 7 PM Eastern. Earn $2 per match XP plus contract bonuses. Each redemption guarantees the finish shown with its own pattern seed.</p>'
  panel(
    'shop',
    'Supply depot',
    head +
      content +
      '<div class="slot-line"><span class="blue" role="status">' +
      note +
      '</span><button id="contracts">Free pass & contracts ›</button></div>',
    true,
  )
  tabs.forEach((_, i) =>
    click('pane' + i, () => {
      shop(i)
    }),
  )
  binders.forEach((f) => f())
  click('contracts', () => pass())
  if (page === 'armory') {
    updateStudio()
  }
}
function confirmRedeem(id: number) {
  panel(
    'redeem',
    kits[id],
    '<img class="rewardPic" alt="" src="' +
      cosmeticPic({ id, wear: 0, seed: 0 }) +
      '"><p>Mintline · Pattern varies. Balance after redemption &nbsp; ' +
      balance(o.wallet.credits - price(id)) +
      '</p>' +
      button('confirm', 'Redeem for ' + '$' + price(id), true) +
      button('cancel', 'Back'),
  )
  click('cancel', () => shop())
  click('confirm', () => {
    const item = redeem(o.wallet, id)
    if (item) reveal(item)
    else shop(0, 'Rotation refreshed')
  })
}
function reveal(item: Item) {
  save()
  const idx = o.wallet.items.indexOf(item)
  panel(
    'reveal',
    kits[item.id],
    '<img class="rewardPic" alt="" src="' +
      cosmeticPic(item) +
      '"><p>' +
      (item.id >= 6 ? 'Sport gloves' : 'Firearm coating') +
      ' &nbsp; / &nbsp; ' +
      wear[item.wear] +
      ' &nbsp; / &nbsp; Pattern #' +
      item.seed +
      '<br>Added to locker</p>' +
      button('equipNow', 'Equip', true) +
      button('store', 'View locker'),
  )
  click('equipNow', () => {
    o.wallet[item.id >= 6 ? 'hands' : 'gun'] = idx
    shop(2, kits[item.id] + ' equipped')
  })
  click('store', () => shop(2))
}
click('shopTab', () => {
  shop()
})
click('passTab', () => {
  pass()
})
setInterval(() => {
  if (page === 'cases' && !modal) desk.refresh()
  if (modal === 'shop' && shopDay() !== openedDay) shop(0, 'Rotation refreshed')
  if (modal === 'pass' && shopDay() !== o.wallet.day) pass(activePage)
}, 1000)

function equipPrimary(sniper: boolean) {
  if (!m.buy(sniper)) return
  o.sniper = sniper
  save()
  resume()
}
function buy() {
  if (m.wait || !m.player.hp || m.swing) return
  paused = true
  scoreboard()
  m.clear()
  document.exitPointerLock?.()
  panel('buy', 'Loadout', '', true)
  gunWheel(dialog, m, resume, equipPrimary)
}
function pause() {
  if (page !== 'game' || m.over) return
  paused = true
  scoreboard()
  m.clear()
  document.exitPointerLock?.()
  panel(
    'pause',
    'Paused',
    `<div class="pauseScene" style="background-image:${thumbnails[m.sceneId] ?? 'none'}"><b>${tour ? titles[tour.id] : m.hop ? 'Highline' : maps[o.map]}</b><small>${modes[m.mode]} · Local</small></div>
    <div class="actions">${button('resume', 'Resume', true)}${button('options', 'Settings')}${button('help', 'Controls')}${m.hop ? button('restartRun', 'Restart run') : ''}${button('quit', m.hop ? 'Leave course' : 'Leave match')}</div>
    <p>${m.hop ? 'R resets this stage. Hold Tab for split times.' : 'Hold Tab during play to see the scoreboard.'}</p>`,
  )
  if (m.hop) click('restartRun', start)
  click('resume', resume)
  click('quit', () => go('home'))
  click('options', settings)
  click('help', controls)
}
function resume() {
  dismiss()
  paused = false
  unlocked = false
  captureRetry = false
  frameTime = performance.now()
  lag = 0
  last = frameTime
  adjustAt = last
  frames = 0
  rate = 60
  unlock()
  audio()
  const fallback = () => {
    unlocked = true
  }
  try {
    canvas.requestPointerLock().catch(fallback)
  } catch {
    fallback()
  }
}
function start() {
  if (!ready) return
  if (matchMedia('(pointer:coarse)').matches && !matchMedia('(any-pointer:fine)').matches) {
    panel('info', 'Desktop required', 'Connect a keyboard and mouse to play.')
    return
  }
  if (o.mode === HOP) return deploy()
  choose(true)
}
function choose(picking: boolean) {
  go('briefing')
  $('menu').hidden = true
  const lobby = new Match(
    o.mode,
    o.difficulty,
    o.instant,
    o.moving,
    undefined,
    o.map,
    o.side,
    o.sniper,
    o.killTarget,
  )
  if (o.competitive) lobby.objective = new Objective(lobby, o.kit)
  briefing(
    lobby,
    picking,
    (side) => {
      o.side = side
      save()
      choose(false)
    },
    () => (picking ? go('home') : choose(true)),
    () => deploy(),
    (stage, camera, pick) => drawBriefing(o.map, stage, camera, pick),
  )
  $('briefing').dataset.step = picking ? 'side' : 'squad'
}
function deploy(level?: Expedition) {
  autoFactor = 1
  m = new Match(
    level ? 2 : o.mode,
    o.difficulty,
    o.instant,
    o.moving,
    (kind, a, x, y, z) => {
      if (kind === 'impact') impact(x!, y!, z!)
      const surface =
        !m.hop && (kind === 'impact' || kind === 'step' || kind === 'land')
          ? m.field.surface(x ?? a.x, y ?? a.y, z ?? a.z)
          : 'concrete'
      sound(
        kind,
        a,
        m.player,
        a.id ? 0 : m.slot,
        a.id ? primaryId(a.side, false) : m.primaryModel,
        m.heavy,
        surface,
        m.sceneId === 0,
        !!a.id && !m.visible(m.player, a),
        x,
        z,
      )
    },
    o.map,
    o.side,
    o.sniper,
    o.killTarget,
  )
  tour = level
  $('hud').classList.toggle('exploring', !!tour)
  if (tour) tour.bind(m)
  else if (o.competitive) m.objective = new Objective(m, o.kit)
  tape = new Tape()
  blood.reset()
  m.blood = (a, b, head, y) => {
    if (o.blood) blood.hit(m, a, b, head, y)
  }
  $('hud').classList.toggle('running', !!m.hop)
  $('runHud').hidden = !m.hop
  $('scope').hidden = true
  $('cross').hidden = false
  if (m.hop) runHUD(m, o.bestRun, false)
  go('game')
  resume()
}
click('start', start)
let cached: Expedition | undefined
function debug() {
  panel(
    'debug',
    'Developer tools',
    '<p>Public alpha</p><div class="devMoney">' +
      balance(o.wallet.credits) +
      '</div><p>Earned balance $' +
      o.wallet.credits +
      ' · Unlimited spending covers shop and case prices. Tokens stay separate.</p>' +
      setting('devCash', 'Unlimited cash') +
      setting('stats', 'Performance overlay') +
      setting('lean', 'Lightweight materials') +
      setting('shadows', 'Dynamic shadows') +
      button('devClose', 'Done', true),
  )
  bind()
  dialog.querySelector('[data-setting=devCash] input')!.addEventListener('input', () => {
    setUnlimited(false)
    debug()
  })
  click('devClose', closePanel)
}
$('debug').remove()
// A Chromium cursor warp may arrive on capture or the next click.
// Exclude only a jump exactly to the origin from the last unlocked click.
let anchorX = 0,
  anchorY = 0
window.addEventListener(
  'mousedown',
  (e) => {
    if (!document.pointerLockElement) {
      anchorX = e.clientX
      anchorY = e.clientY
    }
  },
  true,
)
document.onpointerlockerror = () => {
  unlocked = true
}
document.onpointerlockchange = () => {
  if (document.pointerLockElement === canvas) {
    if (playing()) unlocked = false
    else document.exitPointerLock?.()
  } else if (playing()) pause()
}
window.onblur = () => {
  if (playing()) pause()
}
window.onresize = () => (page === 'briefing' ? choose($('briefing').dataset.step === 'side') : configure())
window.onkeydown = (e) => {
  if (document.querySelector('#accountPanel[open]')) return
  if (page === 'briefing') {
    if (e.repeat) return
    if (e.code === 'Escape') $('stageBack').click()
    if (e.code === 'Enter' && document.activeElement === document.body) document.getElementById('deploy')?.click()
    return
  }
  if (modal === 'results' && cleanReport && e.code === 'Tab') {
    const buttons = [...dialog.querySelectorAll<HTMLButtonElement>('button')].filter(
      (b) => b.offsetHeight && !b.disabled,
    )
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement)
    e.preventDefault()
    buttons[(at + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length]?.focus()
    return
  }
  if (e.code === 'Escape') {
    if (!e.repeat) {
      if (modal === 'pause') return
      else if (modal) closePanel()
      else if (page === 'armory' || (page === 'cases' && !desk.back())) go('home')
      else if (playing()) pause()
    }
    return
  }
  if (modal === 'buy') {
    if (!e.repeat) {
      if (e.code === 'KeyB') resume()
      if (e.code === 'Digit1' || e.code === 'Digit2') equipPrimary(e.code === 'Digit2')
    }
    return
  }
  if (!playing()) return
  if (e.ctrlKey || ['Space', 'Tab', 'AltLeft'].includes(e.code)) e.preventDefault()
  if (e.repeat) return
  if (tour && (e.code === 'KeyV' || e.code === 'KeyN')) {
    if (e.code === 'KeyN') tour.reset(m.player, m.side)
    else tour.place(m.player, tour.checkpoint)
    return
  }
  if (e.code === 'Tab') {
    if (tour) return
    if (m.hop) return runHUD(m, o.bestRun, unlocked && !captureRetry, true)
    return scoreboard(m)
  }
  if (e.code === 'KeyH') {
    o.left = !o.left
    save()
    return
  }
  if (e.code === 'KeyI') {
    o.stats = !o.stats
    configure()
    return
  }
  if (e.code === 'KeyP') return pause()
  if (e.code === 'KeyB' && !m.hop) return buy()
  if (e.code === 'KeyG') {
    o.wallet.hands = -1
    o.glove = (o.glove + 1) % gloves.length
    save()
    return
  }
  if (e.code === 'KeyK' || e.code === 'KeyV') {
    o.wallet.blade = -1
    if (e.code === 'KeyK') o.knife = (o.knife + 1) % 3
    else o.finish = (o.finish + 1) % 4
    selection = o.knife + 2
    m.switch(2)
    save()
  }
  m.keys.add(e.code)
  m.action(e.code)
}
window.onkeyup = (e) => {
  if (e.code === 'Tab') scoreboard()
  m?.keys.delete(e.code)
}
window.onmousemove = (e) => {
  if (!playing() || !m.player.hp || m.wait || (!unlocked && document.pointerLockElement !== canvas)) return
  if (
    document.pointerLockElement === canvas &&
    e.isTrusted &&
    Math.abs(e.movementX + anchorX) < 2 &&
    Math.abs(e.movementY + anchorY) < 2 &&
    Math.hypot(anchorX, anchorY) > 120 &&
    ((e.clientX === 0 && e.clientY === 0) || (e.clientX === anchorX && e.clientY === anchorY))
  )
    return
  const d = 0.002 * o.sensitivity * (1 - m.aim * (m.sniper && m.slot === 0 ? 0.74 : 0.26))
  m.player.yaw -= e.movementX * d
  m.player.pitch = clamp(m.player.pitch - e.movementY * d * (o.invert ? -1 : 1), -1.49, 1.49)
}
canvas.onmousedown = (e) => {
  if (!playing() || !m.player.hp || m.wait) return
  if (unlocked && e.isTrusted && e.button === 0 && !captureRetry && canvas.requestPointerLock) {
    captureRetry = true
    try {
      canvas.requestPointerLock()?.catch(() => {})
    } catch {}
    return
  }
  if (e.button === 0) m.press()
  if (e.button === 2) m.rightPress()
}
window.onmouseup = (e) => {
  if (m) {
    if (e.button === 0) m.primary = false
    if (e.button === 2) m.secondary = false
  }
}
canvas.oncontextmenu = (e) => e.preventDefault()
canvas.onwheel = (e) => {
  if (playing()) {
    e.preventDefault()
    m.switch((m.slot + (e.deltaY > 0 ? 1 : 2)) % 3)
  }
}
function hud() {
  if (m.hop) return runHUD(m, o.bestRun, unlocked && !captureRetry)
  const a = m.player,
    other = m.actors.slice(1).sort((a, b) => b.kills - a.kills)[0]
  label(
    'mission',
    tour
      ? titles[tour.id] + '   /   ' + Math.round(a.speed / 0.0254) + ' u/s   ·   V reset   ·   N start'
      : (m.objective?.hud() ?? ''),
  )
  label(
    'mode',
    m.objective
      ? 'C4 · Round ' + m.round
      : (m.mode === 3 ? '5v5 · 9 BOTS' : modes[m.mode]) + (m.mode === 0 ? '  /  R' + m.round : ''),
  )
  const ownScore = m.mode === 3 ? m.total(m.side) : a.kills
  const rivalScore = m.mode === 3 ? m.total(1 - m.side) : (other?.kills ?? 0)
  label('aScore', String(ownScore))
  label('bScore', String(rivalScore))
  label('enemy', (m.mode === 1 ? other.name : teams[1 - o.side]) + (m.mode === 3 ? ' · BOTS' : ' · BOT'))
  const s = m.mode === 2 ? Math.floor(m.elapsed) : Math.ceil(Math.max(0, m.clock))
  label(
    'clock',
    m.mode === 3 && !m.objective
      ? 'TO ' + m.killTarget
      : Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'),
  )
  label('velocity', o.stats ? a.speed.toFixed(2) + ' m/s' : '')
  label('life', String(a.hp))
  document.querySelector<HTMLElement>('#hp i')!.style.width = a.hp + '%'
  label('gun', m.slot === 2 ? bladeName() : (m.slot === 0 ? m.primaryLabel : m.pistolLabel) + '  /  ' + gunName())
  if (o.dynamic) {
    const extra = m.slot === 2 ? 0 : Math.round(6 * m.movementError + 3 * m.land + Math.min(6, m.burst * 0.6))
    $('cross').style.setProperty('--gap', o.gap + extra + 'px')
    $('cross').style.width = o.size + extra * 2 + 'px'
  }
  $('scope').hidden = !m.scoped
  $('cross').hidden = m.scoped || !a.hp
  label('kitName', handName())
  const ammo = m.slot === 2 ? names[2 + o.knife] : m.ammo[m.slot] + ' <i>/ ' + m.reserve[m.slot] + '</i>'
  if ($('ammo').dataset.key !== ammo) {
    $('ammo').innerHTML = ammo
    $('ammo').dataset.key = ammo
  }
  telemetry(m, o.knife, o.wallet.credits, ownScore, rivalScore)
  label('banner', m.banner || (!a.hp ? (m.objective ? 'Eliminated' : 'Respawning') : ''))
  label('reward', m.xp && o.xp ? '+1' : '')
  $('reward').style.opacity = String(Math.min(1, m.xp * 3))
  $('reward').style.transform = 'translate(-50%,' + (40 * m.xp - 40) + 'px)'
  $('hit').style.opacity = String(o.markers ? Math.min(1, m.marker * 13) : 0)
  $('hurting').style.opacity = String(m.hurt)
  const arc = $('attackArc')
  arc.hidden = m.hurt <= 0 || !a.hp
  if (!arc.hidden) {
    arc.style.transform = 'translate(-50%,-50%) rotate(' + (m.incoming + a.yaw) + 'rad)'
    arc.style.opacity = String(Math.min(1, m.hurt * 3))
  }
  label(
    'hint',
    m.reload
      ? 'Reloading'
      : m.slot < 2 && !m.ammo[m.slot]
        ? m.reserve[m.slot]
          ? 'R   /   Reload'
          : 'Out of ammo   ·   Switch weapon'
        : '',
  )
  label(
    'tip',
    unlocked && !captureRetry
      ? 'Click to capture mouse   ·   P to pause'
      : m.elapsed < 5
        ? 'Tab   Score    /    Q   Pistol    /    B   Buy    /    F   Inspect'
        : m.slot === 2 && m.elapsed < 16
          ? 'K   Knife    /    V   Finish    /    G   Gloves'
          : '',
  )
}
let frames = 0,
  last = 0
function loop(now: number) {
  const dt = clamp((now - frameTime) / 1000, 0, 0.1)
  frameTime = now
  if (page === 'armory' && !modal) drawStudio(now * 0.001)
  if (playing()) {
    lag += dt
    while (lag >= step) {
      m.tick()
      if (!m.hop && m.mode !== 2) tape.sample(m)
      if (m.over) {
        lag = step
        break
      }
      lag -= step
    }
    if (m.over && !m.hop) {
      const before = o.points
      const award = payout(m, o)
      o.latest = report(m, tape, before, o.points, award, tier(o.passXP))
      save()
      score()
    }
    blood.update(m.elapsed, o.blood)
    draw(
      m,
      dt,
      lag / step,
      o.knife,
      o.finish,
      o.fov,
      o.bob,
      o.left,
      o.glove,
      gunItem(),
      handItem(),
      o.wallet.gun === -2,
      o.wallet.items[o.wallet.blade],
    )
    hud()
    if (o.adaptive && now - adjustAt > 1200 && m.elapsed > 1) {
      adjustAt = now
      const next = clamp(autoFactor + (rate < 49 ? -0.1 : rate > 58 ? 0.05 : 0), 0.6, 1)
      if (Math.abs(autoFactor - next) > 0.001) {
        autoFactor = next
        resize(o.scale * autoFactor, o.ratio, o.shadows, true)
      }
    }
    {
      frames++
      if (now - last > 700) {
        rate = (1000 * frames) / (now - last)
        if (o.stats)
          label(
            'fps',
            (rate < 10 ? rate.toFixed(1) : Math.round(rate)) +
              ' FPS · ' +
              (gpu ? 'WebGPU' : 'WebGL2') +
              ' · ' +
              canvas.width +
              '×' +
              canvas.height,
          )
        frames = 0
        last = now
      }
    }
    if (m.over) {
      label('fps', '')
      scoreboard()
      if (m.hop) {
        const best = !o.bestRun || m.hop.time < o.bestRun
        if (best) {
          o.bestRun = m.hop.time
          save()
        }
        document.exitPointerLock?.()
        panel(
          'results',
          best ? 'Personal best' : 'Course clear',
          '<div class="finalTime">' +
            formatTime(m.hop.time) +
            '</div>' +
            runSummary(m.hop) +
            button('again', 'Run again', true) +
            '<br>' +
            button('back', 'Main menu'),
        )
      } else {
        debrief(true)
      }
      if (m.hop) {
        click('again', start)
        click('back', () => go('home'))
      }
    }
  }
  requestAnimationFrame(loop)
}
function fail(e: unknown) {
  document.getElementById('azBoot')?.remove()
  console.error(e)
  $('error').hidden = false
  label(
    'error',
    'Rendering failed. Open in a desktop browser with graphics acceleration and WebGL 2 enabled. ' + String(e),
  )
}
canvas.addEventListener('webglcontextlost', () => fail('Graphics context lost. Reload the tab.'))
go('home')
initialize()
  .then(() => {
    ready = true
    ;($('config') as HTMLButtonElement).disabled = false
    configure()
    for (const id of ['combat', 'bhop']) ($(id) as HTMLButtonElement).disabled = false
    ;($('start') as HTMLButtonElement).disabled = false
    document.getElementById('azBoot')?.remove()
    requestAnimationFrame(loop)
  })
  .catch(fail)
