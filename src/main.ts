import { InputClock } from './inputClock'
import { bladeNames, bladeSlot, bladeKind } from './blades'
import {craftOwner,cancelCraft} from './craft'
import {customize as customizeGun} from './render'
import {ladderHint} from './ladder'
import {api} from './account'
import {runBoards, showRanks, type RunBoard} from './rankedRuns'
import {initRange} from './firingRange'
import {reportOpponent, reviewReports} from './playerReports'
import { attachBallot } from './rematchVote'
import { continueWithBot } from './duelFallback'
import { duelReplay } from './duelReplay'
import {hopLevel,levelMap,advance,insignia,giftTime} from './rank'
import './update.css'
import goldPin from '../assets/gold-special.webp'
import { connectHorde } from './coop'
import { playerName } from './account'
import { openCoop } from './duel'
import { guns, pistols } from './firearms'
import { developer, verify } from './account'
import { rematch, lobby, linkMatch, type Room } from './duel'
let unlink: (() => void) | undefined
import { readSave, writeSave } from './account'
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
import './outbreak.css'
import { editor, validPicture } from './avatar'
import { portraitPicture } from './telemetry'
import { Horde } from './horde'
import { survivalSites, survivalScenes } from './depot'
import { caseDesk } from './cases'
import { loot } from './caseArt'
import nightShift from '../assets/night-shift.mp3'

import { combatScene } from './sim'
import { maps, teams, primaryId, primaryNames, gloves } from './field'
import { performanceMode, prepareMap, thumbnails } from './render'
import { Actor, Match, clamp, difficulties, names, modes, skins, step } from './sim'
import { canvas, initialize, resize, preview, drawStudio, spin, draw, impact, gpu } from './render'
import { sound, unlock, volume, announce, previewVoice, stopReload } from './sound'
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
  slotFor, finishColor, caseCatalog,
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
import {runs, nightRuns} from './course'
import { HOP, killTargets, deathRules, ladderGuns } from './sim'
import './target.css'
import { Tape, report, readReport, type Report } from './report'
import { showDebrief } from './debrief'
import { lineupPhoto } from './render'
import './debrief.css'
import { runHUD, formatTime, runInfo, runSummary } from './runHud'
import { telemetry, scoreboard } from './telemetry'
import { briefing } from './briefing'
import { drawBriefing, warmLoadout, primeMatch } from './render'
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
  swat:false,operatorStyle:0,operatorUniform:0,operatorTrim:0,
  killTarget: 100,
  kit: true,
  competitive: false,
  duelRule: 0,
  deathRule: 0,
  devCash: false,
  bestRun: 0, // Preserve legacy course times outside the new standings.
  highlineBest: 0,
  nightBest: 0,
  nightCourse:false,
  combatMode: 3,
  side: 0,
  glove: 1,
  sniper: false,
  novaScope:false,rogueScope:false,silenced:false,commentator:0,
  mode: 3,
  difficulty: 2,
  moving: true,
  instant: false,
  knife: 0,
  finish: 0,
  volume: 65,
  music: 24,
  caseMotion: 0, // 0 follows the device, 1 always animates, 2 reveals instantly.
  mute: false,
  sensitivity: 1,
  invert: false,
  fov: 70,
  scale: 1,
  shadows: true,
  lean: true,
  graphicsRevision: 1,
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
  avatar: '',
  points: 0,prestige:0,banked:0,
  passXP: 0,
  season: Date.now(),
  wallet: makeWallet(),
  latest: null as Report | null,
}
type Options = typeof defaults
const options = { ...defaults }
function save() {
  try {
    options.wallet.stats.highestLevel=Math.max(options.wallet.stats.highestLevel,profileProgress(options.points).lv,options.prestige?100:1)
    writeSave(options)
  } catch {
    label('storage', 'Storage unavailable · Session only')
  }
}
try {
  const saved = readSave()
  for (const [k, v] of Object.entries(defaults))
    if (typeof v === typeof saved[k]) Object.assign(options, { [k]: saved[k] })
  // Preserve the old opt-out. A default false was not an explicit motion override.
  if (saved.caseMotion === undefined && saved.instantCases === true) options.caseMotion = 2
  if (![0, 1, 2].includes(options.caseMotion)) options.caseMotion = 0
  // Migrate legacy default-heavy saves once. Subsequent explicit selections persist.
  if(saved.graphicsRevision!==1){options.lean=true;options.graphicsRevision=1}
  if(saved.novaScope===undefined)options.novaScope=options.rogueScope=options.sniper
  options.wallet = restore(saved?.wallet)
  options.latest = readReport(saved?.latest)
} catch {
  options.wallet = makeWallet()
}
const o = options
if (![0,1,2].includes(o.deathRule)) o.deathRule=0
craftOwner(playerName())
function picture(url: string) {
  o.avatar = validPicture(url)
  portraitPicture(o.avatar)
  const img = document.getElementById('myPicture') as HTMLImageElement
  img.hidden = !o.avatar
  if (o.avatar) img.src = o.avatar
  else img.removeAttribute('src')
}
picture(o.avatar)
setUnlimited(developer && o.devCash)
if (!killTargets.includes(o.killTarget)) o.killTarget = 100
let autoFactor = 1,
  stableWindows = 0,
  adjustAt = 0,
  rate = 0
for (const k of ['mode', 'combatMode', 'difficulty', 'knife', 'finish', 'map', 'side', 'glove'] as const)
  o[k] = clamp(
    Math.round(o[k]),
    0,
    { map: maps.length-1, side: 1, glove: 2, mode: HOP, combatMode: 3, difficulty: 4, knife: bladeNames.length - 1, finish: 3 }[k],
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
  ['nightBest',0,Number.MAX_SAFE_INTEGER],
  ['highlineBest', 0, Number.MAX_SAFE_INTEGER],
  ['prestige',0,10],['banked',0,Number.MAX_SAFE_INTEGER],['points', 0, Number.MAX_SAFE_INTEGER],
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
let returnFromPreview: (() => void) | undefined
let page = 'home',
  modal = '',
  ready = false,
  paused = false,
  selection = bladeSlot(o.knife),
  m: Match,
  frameTime = 0
const inputClock = new InputClock()
let captureRetry = false
let unlocked = false,
  drag = false
import { Diagnostics, showDiagnostics } from './diagnostics'
import './diagnostics.css'
import {career} from './career'
import {initCustom,customize} from './custom'
import {silhouette} from './issuedMesh'
import './home.css'
import './front20.css'
import './afterglow.css'
import { liveHud, impactHud } from './liveHud'
import { bindMenuAudio } from './sound'
import { xpRate, survivalGrant } from './progress'
bindMenuAudio()
function refreshWeekend() {
  const badge = $('weekendXP')
  const active = xpRate() === 2
  badge.classList.toggle('live', active)
  label('weekendXP',active ? '2× XP · Live now' : '2× XP · Weekends')
  badge.title = 'Saturday and Sunday · Eastern time · View XP rules'
}
refreshWeekend()
setInterval(refreshWeekend, 15000)
document.addEventListener('visibilitychange', refreshWeekend)
click('weekendXP',progressPage)
const diagnostics = new Diagnostics(() => {
  const game = page === 'game' ? m : undefined
  return {
    build: version,
    renderer: gpu ? 'WebGPU' : 'WebGL2',
    mode: game ? (game.horde ? 'Zombies' : game.objective ? 'C4' : modes[game.mode]) : page,
    map: game
      ? tour
        ? titles[tour.id]
        : game.hop
          ? courseName()
          : game.horde
            ? game.horde.title
            : maps[game.map]
      : 'Menu',
    online: !!game?.online,
    round: game?.horde?.wave ?? game?.round ?? 0,
    seconds: Math.floor(game?.elapsed ?? 0),
    resolution: canvas.width + '×' + canvas.height,
    lean: o.lean,
    shadows: o.shadows,
  }
})
window.addEventListener('pagehide', () => diagnostics.leave())
window.addEventListener('error', (e) => diagnostics.incident('Uncaught error', e.error))
window.addEventListener('unhandledrejection', (e) =>
  diagnostics.incident('Unhandled promise rejection', e.reason),
)
const playing = () => page === 'game' && !paused && !m.over
const medals = ['Unit Zero', 'Switchyard', 'Long Wave', 'Century', 'First Light', 'Orbit 03', 'Neegy']
const seals = [
  'M13 46L30 15H38L51 46H40L34 28L24 46ZM29 46L33 37L37 46Z',
  'M12 18H23L52 46H41ZM41 18H52L38 31L33 25ZM12 46L26 33L31 39L23 46Z',
  'M13 37H18L23 23L29 37L34 12L41 34L49 23L53 29L39 49L35 33L31 51L23 36L21 42H13Z',
  'M12 21L24 30L32 14L40 30L52 21L46 43H18ZM18 46H46V50H18Z',
  'M12 40H52V45H12ZM19 37A13 13 0 0 1 45 37ZM30 12H34V20H30ZM10 23L13 20L19 26L16 29ZM45 26L51 20L54 23L48 29Z',
  'M23 32A9 9 0 1 1 41 32A9 9 0 1 1 23 32ZM10 45Q7 31 43 17Q66 9 49 32L51 24Q31 24 10 45ZM15 47Q36 42 52 30Q40 49 15 47Z',
]
function enamel(i: number) {
  if (i === 6)
    return `<svg class="enamel goldPin" aria-hidden="true" viewBox="0 0 64 64"><image href="${goldPin}" width="64" height="64"/></svg>`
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
  const visible = w.pins[6] ? medals : medals.slice(0, 6)
  const req = ['Starter', 'Finish Crossline', 'Finish Relay Yard', 'Win a 5v5', 'Enter code', 'Enter code']
  panel(
    'pins',
    'Pins & codes',
    '<div class="slot-line"><span>Profile pins</span><b>' +
      w.pins.filter(Boolean).length +
      ' / ' + visible.length + '</b></div><div class="pinGrid">' +
      visible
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
  visible.forEach((name, i) =>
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
    const hadGold = w.pins[6]
    const status = claimPin(w, value)
    save()
    const special = !hadGold && w.pins[6]
    pinBoard(special ? 'Neegy unlocked. Select the gold pin to equip it.' : status)
    if (special) $('pin6').focus()
  }
}
click('pins', () => pinBoard())
click('medal', () => pinBoard())

function score() {
  $('casesTab').textContent=o.wallet.playSeconds>=giftTime(o.wallet.gifts)*60?'Cases •':'Cases'
  $('medal').innerHTML = enamel(o.wallet.pin)
  $('medal').title = medals[o.wallet.pin] + ' · Pins & codes'
  const { xp, lv } = profileProgress(o.points)
  document.querySelector('.level')!.innerHTML=o.prestige?insignia(o.prestige):String(lv)
  $('xpTrack').title='Level '+lv+' · '+(lv===100?'Prestige available':xp+' / '+(25+lv*5)+' XP')
  $('progressTab').textContent=o.prestige?'LV '+lv:'XP'
  document.querySelector<HTMLElement>('#xpTrack i')!.style.width =
  document.querySelector<HTMLElement>('.xpbar i')!.style.width =
    (lv === 100 ? 100 : (xp / (25 + 5 * lv)) * 100) + '%'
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
function syncShotButton() {
  const button = document.getElementById('sampleSound') as HTMLButtonElement | null
  if (!button) return
  button.disabled = o.mute || !o.volume
  button.textContent = button.disabled ? 'Sound muted' : 'Play shot'
}
function audio() {
  syncShotButton()
  soundtrack()
  volume(o.mute ? 0 : o.volume / 100)
  $('sound').innerHTML =
    '<svg viewBox="0 0 24 24"><path d="M3 9V15H7L12 19V5L7 9Z ' +
    (o.mute || !o.volume ? 'M16 9L22 15M16 15L22 9' : 'M16 8Q20 12 16 16M19 5Q26 12 19 19') +
    '"/></svg>'
}
const courseName=()=>o.nightCourse?'Neon Drift':'Highline II'
const courseMetric=()=>o.nightCourse?'neon':'highline'
const courseBest=()=>o.nightCourse?'nightBest':'highlineBest'
function configure() {
  const course = o.mode === HOP
  if (o.mode !== 3) o.competitive = false
  if (!course) o.combatMode = o.mode
  const scene = course ? (o.nightCourse?16:2) : combatScene(o.map)
  $('combat').setAttribute('aria-pressed', String(!course))
  $('bhop').setAttribute('aria-pressed', String(course))
  if (ready) label('start', course ? 'Start run' : 'Play local')
  label(
    'chosen',
    o.mode===1 && o.deathRule ? deathRules[o.deathRule] : o.mode===0 && o.duelRule ? (o.duelRule===1?'AWP only':'Deagle only') : o.competitive ? 'Search & Destroy' : o.mode === 3 ? '5v5 · First to ' + o.killTarget : modes[o.mode],
  )
  label('sideName', playerName() || teams[o.side])
  label(
    'arenaName',
    page === 'game' && (m.online || m.horde || m.practiceFill)
      ? m.horde
        ? m.horde.title
        : maps[m.map]
      : course
        ? courseName()
        : maps[o.map],
  )
  label('ally', page === 'game' && (m.online || m.practiceFill) ? m.player.name : teams[o.side])
  $('hud').classList.toggle('rogue', (page === 'game' && (m.online || m.practiceFill) ? m.side : o.side) === 1)
  $('menu').classList.toggle('rogue', (page === 'game' && (m.online || m.practiceFill) ? m.side : o.side) === 1)
  if (ready) {
    performanceMode(o.lean)
    prepareMap(scene)
    $('thumb').style.backgroundImage = thumbnails[scene]
  }
  label(
    'chosenSub',
    course
      ? courseName()+'  ·  Solo time trial'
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
  if (returnFromPreview) {
    returnFromPreview = undefined
    $('armory').classList.remove('sampling')
    $('sampleRail')?.remove()
  }
  cancelCraft()
  if (page === 'game' && target !== 'game'){stopReload();diagnostics.finish('Left match')}
  if (target !== 'game') {
    lastIntroMatch=undefined
    unlink?.()
    unlink = undefined
  }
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
  if (modal === 'recovery') return document.getElementById('faultHome')?.click()
  if (modal === 'pause' || modal === 'buy') return resume()
  if (modal === 'results' || modal === 'duelLost') return go('home')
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
  if(k==='commentator'){
    const name=v?'Anime':'Commander'
    input.setAttribute('aria-valuetext',name)
    input.style.setProperty('--fill',v?'100%':'0%')
    input.parentElement!.querySelector('output')!.textContent=name
    return
  }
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
      if (k === 'caseMotion') desk.motionChanged()
      if(k==='commentator'&&!o.mute&&o.volume){unlock();audio();previewVoice(o.commentator===1)}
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
        setting('lean', 'Lightweight materials<small>1K gun materials · Off for 4K · Edge smoothing automatic</small>') +
        button('openDiagnostics', 'Performance & crash reports'),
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
        setting('markers', 'Hit markers<small>White for hits, gold for headshots, double marks for eliminations</small>') +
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
        setting('commentator','Announcer<small>Commander ↔ Anime</small>',[0,1,1]) +
        setting('music', 'Case music<small>Set to 0% to listen to game sounds only</small>', [0, 100, 1]) +
        setting('caseMotion', 'Case animations<small>Horizontal reels and the upgrader wheel</small>', [
          'Follow device', 'Always animate', 'Instant reveals',
        ]),
    },
    {
      title: 'Avatar',
      icon: 'M4 22V19Q12 10 20 19V22M7 7A5 5 0 1 0 17 7A5 5 0 1 0 7 7',
      rows: '<div id="editPic" class="picEdit"></div><p>Players in your private room can see your picture. Sign in to sync across devices.</p>',
    },
  ]
  const tabs = sections
    .map(
      ({ title, icon }, i) =>
        `<button id="prefTab${i}" role="tab" aria-controls="prefs${i}"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="${icon}"/></svg>${title}</button>`,
    )
    .join('')
  const body = sections
    .map(
      ({ rows }, i) =>
        `<div id="prefs${i}" role="tabpanel" aria-labelledby="prefTab${i}" hidden>${rows}</div>`,
    )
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
  click('openDiagnostics', () => {
    panel(
      'diagnostics',
      'Performance & crash reports',
      '<p>Up to five recent records stay in this browser. Nothing is uploaded. Each record includes the latest 30 performance samples. A session interruption can also mean the tab closed unexpectedly.</p><div id="reportHistory"></div>' +
        button('historyBack', 'Back to settings', true),
      true,
    )
    showDiagnostics($('reportHistory'), diagnostics)
    click('historyBack', settings)
  })
  editor($('editPic'), o.avatar, (url) => {
    picture(url)
    save()
  })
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
      Object.keys(defaults).indexOf('avatar'),
    ) as (keyof Options)[])
      Object.assign(o, { [key]: defaults[key] })
    autoFactor = 1
    configure()
    desk.motionChanged()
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
import arenaCard0 from '../assets/previews/arena0.webp'
import arenaCard1 from '../assets/previews/arena1.webp'
import arenaCard2 from '../assets/previews/arena2.webp'
import arenaCard3 from '../assets/previews/arena3.webp'
import arenaCard4 from '../assets/previews/arena4.webp'
import arenaCard5 from '../assets/previews/arena5.webp'
import arenaCard6 from '../assets/previews/arena6.webp'
import arenaCard7 from '../assets/previews/arena7.webp'
import arenaCard8 from '../assets/previews/arena8.webp'
const arenaCards = [arenaCard0, arenaCard1, arenaCard2, arenaCard3, arenaCard4, arenaCard5, arenaCard6, arenaCard7, arenaCard8]
function setup() {
  if (!ready) return
  const course = o.mode === HOP

  panel(
    'setup',
    'Local match',
    '<div class="config-grid"><div><div class="label">01 &nbsp; / &nbsp; ARENA</div>' +
      (course
        ? '<div class="duelRule20">'+button('hopDay','Highline II',!o.nightCourse)+button('hopNight','Neon Drift',o.nightCourse)+'</div>'+runInfo(thumbnails[o.nightCourse?16:2], o[courseBest()],courseName()) + button('topRuns',courseName()+' · Top 10') +
        '<label class="row"><span>Stage practice</span><select id="stagePick">'+(o.nightCourse?nightRuns:runs).map((s,i)=>'<option value="'+i+'">'+(i+1)+' · '+s.name+'</option>').join('')+'</select></label>'+button('trainStage','Practice stage · No XP')
        : '<div class="azMaps">'+maps
            .map(
              (name, i) =>
                '<button id="map' +
                i +
                '" class="location ' +
                (i === o.map ? 'selected' : '') +
                '"><span><b>' +
                name +
                '</b><small>' +
                ['Indoor · 33 × 40 m', 'Outdoor · 36 × 48 m','Urban crossroads','Ruins & river','Snow bunker','Desert outpost','Industrial yard','Mid doors · Long A · B tunnels','Frontier street · sunset'][i] +
                '</small></span></button>',
            )
            .join('')+'</div>') +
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
              'T for drills · X for counter-strafe',
              '9 bots · First to ' + o.killTarget,
              'Solo · 10 levels',
            ][i] +
            '</small></button>',
        )
        .join('') +
      (o.mode===1?setting('deathRule','Deathmatch rules',deathRules)+'<p>Gun Run changes your weapon every kill against rifle bots. Headshots only applies to everyone.</p>':'') +
      (o.mode===0?'<div class="duelRule20">'+['Standard','AWP only','Deagle only'].map((v,i)=>'<button id="rule20_'+i+'" class="pick '+(o.duelRule===i?'active':'')+'">'+v+'</button>').join('')+'</div>':'') +
      '<button id="bombMode" class="pick ' +
      (o.competitive ? 'active' : '') +
      '">Search & Destroy<small>5v5 · C4 plant / defuse</small></button>' +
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
      $('map' + i).style.backgroundImage = thumbnails[combatScene(i)] ?? 'url('+arenaCards[i]+')'
      click('map' + i, () => {
        o.map = i
        configure()
        setup()
      })
    }
    if(i<teams.length) click('side' + i, () => {
      o.side = i
      configure()
      setup()
    })
  })
  if(course){
    click('trainStage',()=>deploy(undefined,undefined,undefined,Number(($('stagePick') as HTMLSelectElement).value)))
    click('topRuns',()=>void boards(courseMetric()))
    for(const id of ['hopDay','hopNight']) click(id,()=>{
      o.nightCourse=id==='hopNight'
      configure()
      setup()
    })
  }
  modes.forEach((_, i) =>
    click('mode' + i, () => {
      o.competitive = false
      o.mode = i
      configure()
      setup()
    }),
  )
  bind()
  if(o.mode===0)for(const i of [0,1,2])click('rule20_'+i,()=>{o.duelRule=i;configure();setup()})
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
    ['Walk / Crouch', 'Shift / C'],
    ['Jump / Higher jump', 'Space / C + Space'],
    ['Ladder · face rungs', 'W up / S down'],
    ['HE / Smoke / Flash', '4 / 5 / 6'],
    ['Rifle / Pistol / Knife', '1 / 2 / 3 or scroll'],
    ['Live scoreboard / Pistol', 'Hold Tab / Q'],
    ['Warm-up drills / Counter-strafe', 'T / X'],
    ['Switch hands / Reset hop stage', 'H / R'],
    ['Toggle FPS and speed', 'I'],
    ['Reload / Inspect', 'R / F'],
    ['Cycle knife / Finish', 'K / V'],
    ['Pause or release cursor', 'Esc or P'],
  ]
  panel(
    'controls',
    'Controls',
    '<p>Use C to crouch. Ctrl + W can close your browser tab.</p>' +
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
sidebar.append(
  ...document.querySelectorAll('#armory > .label, #armory > h2, #armory > #list, #armory > #kit'),
)
area.insertAdjacentHTML(
  'afterend',
  '<div id="turntable"><button id="less" aria-label="Zoom out">−</button><button id="recenter">Reset view</button><button id="more" aria-label="Zoom in">+</button></div>',
)
function resetStudio() {
  spin.x = 0.1
  spin.y = -0.14
  spin.zoom = 1
}
let armSide=o.side
function scopeFor(side:number){return side?o.rogueScope:o.novaScope}
function setPrimary(side:number,scope:boolean){
  if(side)o.rogueScope=scope
  else o.novaScope=scope
  o.sniper=scopeFor(o.side)
}
function primaryPick(){return scopeFor(armSide)?5:!armSide&&o.silenced?7:0}
function studioGun(){
  return selection===7?'rif_m4a1_s':selection===5?'snip_awp':selection===1?pistols[armSide].id:armSide?'rif_ak47':'rif_m4a1'
}
function skinKey(){
  return page==='game'?m.side+':'+m.loadout[m.slot]?.id:armSide+':'+studioGun()
}
function gunIndex(){return o.wallet.finishes[skinKey()]??o.wallet.gun}
const tabs18=document.createElement('div')
tabs18.id='team18'
sidebar.querySelector('h2')!.after(tabs18)
const owned18=document.createElement('div')
owned18.id='owned18'
$('armory').append(owned18)
// Case inspection is a transient studio view. No equipment or wallet mutation.
function inspectDrop(id: number, collection: number, back: () => void) {
  const entry = caseCatalog[collection]
  if (!ready || !entry.drops.some(d => d.id === id)) return
  go('armory')
  returnFromPreview = () => { go('cases'); back() }
  $('armory').classList.add('sampling')
  const rail = document.createElement('aside')
  rail.id = 'sampleRail'
  $('armory').append(rail)
  rail.innerHTML = `<button id="backToCase">‹ &nbsp; Back to case</button>
    <div class="label">Collection preview</div><h2>${entry.name}</h2>
    ${entry.drops.map(d => `<button id="sample${d.id}" style="--ink:${finishColor(d.id)}">
      <span>${loot(d.id)}</span><b>${kits[d.id]}</b><small>${d.odds}%</small></button>`).join('')}
    <p>Preview only · Your loadout stays equipped.</p>`
  click('backToCase', returnFromPreview)
  // Start with the gun pictured on the drop card. Once changed, preserve the
  // player's chosen gun so they can compare different finishes on that model.
  const pictured = ['rif_ak47', 'snip_awp', 'pist_deagle', 'shot_nova', 'smg_mp7', 'rif_m4a1_s']
  let chosen: string | undefined
  let nextShot = 0
  const player = new Actor(0)
  function display(n: number) {
    resetStudio()
    const it = { ...entry.drops.find(d => d.id === n)!, wear: 0, seed: 0 }
    for (const drop of entry.drops) $('sample' + drop.id).setAttribute('aria-pressed', String(n === drop.id))
    const kind = slotFor(n)
    label('itemName', kits[n])
    label('finishName', kind === 'hands' ? 'Sport gloves' : kind === 'blade' ? bladeNames[Math.floor((n-12)/4)] : n >= 24 ? 'Animated finish' : 'Firearm finish')
    $('swatches').innerHTML = ''
    if (kind === 'gun') {
      const key = chosen ?? pictured[n >= 24 ? [0, 1, 2, 4][n-24] : n]
      const gun = guns.find(g => g.id === key) ?? guns[0]
      $('swatches').innerHTML = `<select id="sampleWeapon" aria-label="Preview weapon">${guns.map(g =>
        `<option value="${g.id}" ${g === gun ? 'selected' : ''}>${g.name}</option>`).join('')}</select>
        <button class="access" id="sampleSound"></button>`
      syncShotButton()
      const select = $('sampleWeapon') as HTMLSelectElement
      select.onchange = () => {
        chosen = select.value
        display(n)
        $('sampleWeapon').focus()
      }
      click('sampleSound', () => {
        const now = performance.now()
        if (now < nextShot || o.mute || !o.volume) return
        nextShot = now + 240
        unlock()
        sound('fire', player, player, gun.slot, 0, false, 'concrete', false, false, 0, 0, gun.id, n)
      })
      preview(gun.slot, 0, 0, it, false, 0, undefined, gun.id)
    } else if (kind === 'hands') preview(6, 0, 0, it)
    else preview(bladeSlot(Math.floor((n-12)/4)), n % 4, 0, it, false, 0, it)
  }
  for (const d of entry.drops) click('sample' + d.id, () => display(d.id))
  display(id)
}
function arsenal() {
  if (!ready) return
  go('armory')
  if ([0,5,7].includes(selection)) selection=primaryPick()
  resetStudio()
  updateStudio()
}
function updateStudio() {
  const focus = document.activeElement?.id
  const scroll = sidebar.scrollTop
  const items = [
    primaryNames[primaryId(armSide, false)],
    pistols[armSide].name,
    ...bladeNames.slice(0,3),
    primaryNames[primaryId(armSide, true)],
    'Sport gloves','M4A1-S', ...bladeNames.slice(3),
  ]
  const blade = selection >= 8 || (selection >= 2 && selection <= 4)
  const hands = selection === 6
  const item = hands ? handItem() : blade ? o.wallet.items[o.wallet.blade] : gunItem()
  sidebar.querySelector('.label')!.textContent = teams[armSide] + '  /  Loadout'
  tabs18.innerHTML=teams.map((t,i)=>'<button id="team18_'+i+'" aria-pressed="'+(armSide===i)+'">'+t+'</button>').join('')
  teams.forEach((_,i)=>click('team18_'+i,()=>{armSide=i;selectStudio(primaryPick());sidebar.scrollTop=0}))
  const picks=[...(armSide?[0,5,1]:[0,7,5,1]), ...bladeNames.map((_,k)=>bladeSlot(k))]
  $('list').innerHTML = picks
    .map((i) => {
      const equipped = i === 1 || i===primaryPick() || bladeSlot(o.knife) === i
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
  for (const i of picks)
    click('item' + i, () => {
      if ([0,5,7].includes(i)){
        if(!armSide&&i!==5)o.silenced=i===7
        setPrimary(armSide,i===5)
      }
      else if (i >= 2) {
        if (bladeKind(i) !== o.knife) o.wallet.blade = -1
        o.knife = bladeKind(i)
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
        const active = blade ? o.wallet.blade < 0 && i === o.finish : gunIndex() === -1 - i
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
  $('locker').textContent='Locker · '+o.wallet.items.length+' ›'
  const owned=o.wallet.items.map((it,i)=>({it,i})).reverse().filter(({it})=>slotFor(it.id)===(hands?'hands':blade?'blade':'gun') && (!blade||Math.floor((it.id-12)/4)===o.knife))
  owned18.innerHTML='<b>Owned finishes · '+owned.length+'</b><div>'+owned.map(({it,i})=>'<button id="finish18_'+i+'" aria-pressed="'+(it===item)+'" style="--tone:'+finishColor(it.id)+'">'+kits[it.id]+'<small>'+wear[it.wear]+' · #'+it.seed+'</small></button>').join('')+(!owned.length?'<small>No owned finishes for this item</small>':'')+'</div>'
  for(const {it,i} of owned)click('finish18_'+i,()=>{
    if(hands)o.wallet.hands=i
    else if(blade){o.wallet.blade=i;o.finish=it.id%4}
    else o.wallet.finishes[skinKey()]=i
    selectStudio(selection)
    document.getElementById('finish18_'+i)?.scrollIntoView({block:'nearest',inline:'nearest'})
  })
  click('locker', () => {
    shop(2)
  })
  swatches.forEach((_, i) =>
    click('gem' + i, () => {
      if (blade) {
        o.wallet.blade = -1
        o.finish = i
      } else o.wallet.finishes[skinKey()] = -1 - i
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
    selection === 5 || selection===7 ? 0 : selection,
    blade ? o.finish : 0,
    primaryId(armSide, selection === 5),
    item,
    gunIndex() === -2,
    hands ? o.glove : 0,
    o.wallet.items[o.wallet.blade],
    blade||hands?undefined:studioGun(),blade||hands?undefined:skinKey(),
  )
  if(!blade&&!hands){
   $('swatches').insertAdjacentHTML('beforeend','<button class="access" id="customize18">Customize gun</button>')
   click('customize18',()=>customizeGun(skinKey()))
  }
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
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight')
    turnStudio(e.key === 'ArrowLeft' ? -0.12 : 0.12, 0)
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
    '<b>0.25.1 / TIMING FIXES</b><p>Quick strafes, bursts and crouch jumps register more consistently between frames. Tap Space to drop from a ladder. Fixed repeat reloads in LAN duels.</p>' +
    '<b>0.25 / FOOTWORK</b><p>Press X in Warm-up to practice counter-strafing. Move sideways, brake and land a shot as the meter turns green. Gold hit markers mean headshots and double marks confirm eliminations. Faster sidearm swaps, consistent strafing and more reliable jumps. Improved bot routes on Jungle and Winter.</p><b>0.24.1 / REELS</b><p>Horizontal reels now include milestone cases. Turn animations on in Cases, drag the win zone in Upgrader and replay either result for free.</p><b>0.24 / PULSE</b><p>Flux and Overdrive cases bring four animated weapon finishes with distinct shot sounds, sport gloves and polished blades. Select Inspect 3D on a drop to try it for free.</p><b>0.23.1 / CASES</b><p>One horizontal reel per drop. New weapon art shows each finish on a different gun. Wear and pattern appear on your result card.</p><b>0.23 / AFTERGLOW</b><p>Double XP every weekend. New HUD feedback, spatial effects, smoother edges and contact shadows.</p><b>0.22 / OVERDRIVE</b><p>Try Gun Run and Headshots Only in Deathmatch, practice any hop stage, claim solo Zombie bonuses and race three new range boards.</p><b>0.21 / NEON DRIFT</b><p>Choose Bunny Hop → Neon Drift for ten new stages and a separate top ten. Improved camera stability and course collision checks.</p><b>0.20 / SHOWDOWN</b><p>Enter a frontier duel, practice in the firing range or try two new survival maps. Use 4 for HE, 5 for smoke and 6 for flash. Shots open brief sightlines through smoke. Post your best Highline time on the results screen.</p><b>0.19 / SURFACE DETAIL</b><p>New factory materials for the AK-47, M4A4, M4A1-S, Glock and USP-S. Lightweight uses 1K surface maps. Turn it off for 4K reflections and surface detail.</p><b>0.18 / LOADOUTS</b><p>Add four stickers and a name tag in Arsenal → Customize gun. Pick your announcer in Audio &amp; cases. Customize each team’s arsenal, hear bomb calls and new M4A4 sounds, and learn each weapon’s recoil. Shotguns lose power faster and snipers need a scope for a reticle.</p><b>0.17 / COMMAND</b><p>New M4A4, restored S.W.A.T. details, Eleonor and Dusk in Customize, and commander calls for round wins.</p><b>0.16 / LIVE FIRE</b><p>New recordings for the AK-47, M4A1-S, USP-S, Glock-18, AWP and Desert Eagle. Switch to your knife to hear the new draw.</p><b>0.15 / VERTICAL ROUTES</b><p>Walk up to City’s balcony, climb the Jungle temple, flank through Winter’s trenches, take the upper floor on Paradise and cross the catwalk on Construction. Hold W on stairs. Face ladders and use W or S. Hold C and press Space for a higher jump. Online movement now tracks jumps and landings.</p><b>0.14 / FRONTLINES</b><p>Choose S.W.A.T. in Customize. Try City, Jungle, Winter, Paradise and Construction in local matches and private duels.</p><b>0.13 / FIELD KIT</b><p>Open XP for 100 levels and prestige. Check Cases for gifts and upgrades. Try the new weapon models with B and inspect with F.</p><b>0.12 / DEPOT 17</b><p>Join a friend for five waves. Cyan radar marks are gun shops, purple is Overdrive and green is the generator. Press E to interact. Hold Tab to check your connection. See Settings → Display for recent performance and interruptions.</p><b>0.11 / OUTBREAK</b><p>Defend a generator in Zombies, set an avatar under Settings, or hold Tab during a duel to check latency.</p><b>0.8 &nbsp; / &nbsp; FIELDWORK</b><p>Play Competitive C4. Open the wheel with B, collect a primary with E and cycle Warm-up drills with T. </p><b>0.7 &nbsp; / &nbsp; FINAL FRAME</b><p>Set a 5v5 target of 25, 50, 75 or 100. Review your squad, final elimination and profile XP from Last match on Play.</p><b>0.6 &nbsp; / &nbsp; NIGHT SHIFT</b><p>Visit Cases to collect daily rewards, see exact odds and open up to ten drops. Manage your locker and exchange spare items for earned AZ. Find the frame counter in Settings under Display. Change music volume or skip reels under Audio &amp; Cases.</p><b>0.5 &nbsp; / &nbsp; HIGHLINE</b><p>Run ten Bunny Hop stages. Hold Space and steer to chain jumps. Crouch for high steps. H swaps hands in every mode. Assault rifles now stay at hip fire.</p><b>0.4 &nbsp; / &nbsp; HIGH GROUND</b><p>Both arenas expanded. Take the stairs to the Crossline galleries. Hold Tab for live scores, Q for your pistol, I for frame rate. Select a faction before you deploy. Toggle impact effects in Settings.</p><p>Choose Crossline or Relay Yard, then play for NOVA or ROGUE. Both sides have matching weapon stats. In 5v5, you and four bots take on five opposing bots. First team to your chosen target wins.</p><p>Press B for your rifle or sniper. Hold right click to scope. With the knife, left click slashes and right click thrusts.</p><p>Press G to change sport gloves or F to inspect. Finish a match for XP and free pass rewards. Warm-up is unscored. Progress saves in this browser.</p>',
  ),
)
function progressPage(){
 const eligible=profileProgress(o.points).lv===100&&o.prestige<10
 panel('progress','XP & Progression','<p class="xpDetails"><b>2× Weekend XP'+(xpRate()===2?' · LIVE':'')+'</b> Saturday and Sunday, midnight to midnight Eastern. Finish during the event for double combat XP, active pass XP and Zombies profile XP. Bunny Hop awards fixed levels. Practice earns no XP.</p>'+button('viewStats','Career & achievements')+levelMap(o)+(eligible?button('rise','Prestige '+(o.prestige+1)+' · Restart at level 1',true):'')+button('ranks','Leaderboards'),true)
 click('viewStats',()=>career(o,panel,()=>shop(),'stats'))
 if(eligible)click('rise',()=>{if(confirm('Restart at level 1? Unclaimed level cases expire. Equipment and credits stay.')&&advance(o)){save();score();progressPage()}})
 click('ranks',()=>void boards())
}
const metrics={...runBoards,highestLevel:'Highest level',bestKills:'Best match · kills',bestRifle:'Best rifle match · kills',rifleKills:'Career rifle kills',kd:'K/D',bestStreak:'Best streak',winRate:'Win rate',assists:'Assists',headshots:'Headshots',kills:'Kills',wins:'Wins',credits:'Credits',opened:'Cases opened'}
async function boards(metric:keyof typeof metrics=o.mode===HOP?courseMetric():'highestLevel'){
 panel('boards','Leaderboards','<div class="rankGrid"><section>'+Object.entries(metrics).map(([k,v])=>button('by_'+k,v,k===metric)).join('')+'</section><section><div class="label">'+metrics[metric]+'</div><div id="rankData"></div><p>Registered players only · Synced scores are unverified</p>'+button('toXp','My progression')+'</section></div>',true)
 for(const key of Object.keys(metrics))click('by_'+key,()=>void boards(key as keyof typeof metrics))
 click('toXp',progressPage)
 const box=$('rankData');box.textContent='Loading…'
 if(!playerName()){box.textContent='Log in to see ranked accounts.';return}
 try{
 if(Object.hasOwn(runBoards,metric))return showRanks(box,metric as RunBoard)
 const {rows}=await api('boards',{metric})
 box.textContent=rows.length?'':'No results yet.'
 for(const row of rows){const line=document.createElement('p');line.className='rankLine';line.textContent='#'+row.rank+'　'+row.name+(row.name===playerName()?' · YOU':'')+'　'+(metric==='highline'?formatTime(Number(row.score)):metric==='kd'||metric==='winRate'?Number(row.score).toFixed(2)+(metric==='winRate'?'%':''):(metric==='credits'?'$':'')+Number(row.score).toLocaleString());box.append(line)}
 }catch{box.textContent='Rankings unavailable. Check your session.'}
}
initCustom(o.operatorStyle||Number(o.swat),(id,uniform,trim)=>{
  o.operatorStyle=id;o.swat=id===1
  o.operatorUniform=uniform;o.operatorTrim=trim
  save()
},o.operatorUniform,o.operatorTrim)
click('customTab',()=>customize(panel,dismiss))
click('careerTab',()=>career(o,panel,()=>shop(),'stats'))
click('awardTab',()=>career(o,panel,()=>shop(),'awards'))
click('leaderTab',()=>void boards())
initRange(panel,()=>o)
$('sideName').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();progressPage()}}
function news(weapons=false){
 panel('news',"What's new",weapons?
 '<div class="newsGuns">'+[['rif_ak47','AK-47','Rebuilt receiver'],['snip_awp','AWP','Bolt action'],['mach_m249','M249','Belt-fed heavy'],['pist_deagle','Desert Eagle','New sidearm model']].map(([id,n,d])=>'<article><img alt="" src="'+silhouette(id)+'"><b>'+n+'</b><small>'+d+'</small></article>').join('')+'</div><p>20 new firearm models. Open B in local combat and select Model for alternate looks. Damage and ammo stay the same. Press F to inspect your loadout.</p>':
 '<div class="feature"><small>FIELD UPDATE　 /　 '+pkg.version+'</small><strong>Footwork</strong><span>Quicker taps and more consistent bursts between frames.</span></div>'+
 '<div class="highlights"><article><b>Counter-strafe</b>Press X in Warm-up. Move with A or D, tap the opposite key and shoot on green.</article>'+
 '<article><b>Movement</b>Quick crouch jumps keep their boost. Tap Space to drop from a ladder.</article>'+
 '<article><b>Gunplay</b>Short bursts respect trigger timing. Sidearms share the same four-tick input window across rounds.</article>'+
 '<article><b>LAN duels</b>Fixed repeated reloads after firing the first shot of a new magazine.</article></div>',
 true)
 dialog.insertAdjacentHTML('beforeend','<div class="newsActions">'+button('newsNext',weapons?'‹ Overview':'New weapons ›')+button('newsDone','Continue',true)+'</div>')
 click('newsNext',()=>news(!weapons));click('newsDone',dismiss)
}
click('news',()=>news())
click('progressTab',progressPage);click('xpTrack',progressPage)
document.querySelector('.profile')!.addEventListener('click',e=>{if(!(e.target as Element).closest('#medal'))progressPage()})
click('credits', () =>
  panel(
    'credits',
    'Asset credits',
    `<p><b>Announcers</b> · Jacob L. and VALF via ElevenLabs. M4A4 fire and reload · supplied Voicemod recording.</p><p><b>Weapon recordings</b><br>Knife draw · u_dtbxmnju4i. AK-47 · microsammy. Suppressed Springfield 1911 for USP-S · areniporgen (Freesound 827945). M4A1 Silenced, Glock 17, AWP and Desert Eagle HQ · SoundEffectsFactory.com. Edited and mixed for Angle Zero.</p><p><a href="https://sketchfab.com/3d-models/swat-operator-remastered-732d2eec5a0c456bafedd08af35134c3" target="_blank" rel="noopener">S.W.A.T. Operator - Remastered</a> · SpatialNeglect (Mateusz Woliński) · <a href="https://sketchfab.com/licenses" target="_blank" rel="noopener">Sketchfab Standard</a><br><small>Optimized and animated for ANGLE ZERO. CC BY components credited by the creator include gloves by bobeer, NVGs by VassKacsoHunor, helmet by Simon Coenen, uniform by Bzovius, boots by Albin, balaclava by Shedmon and KRSV VECTOR by h1ggs.</small></p>
<p><a href="https://shuriken.studio/kits/pvp-battle-maps" target="_blank" rel="noopener">PvP Battle Maps</a> · Shuriken Studio · <a href="https://shuriken.studio/legal/models" target="_blank" rel="noopener">Free model license</a><br><small>Adapted for City, Jungle, Winter, Paradise and Construction.</small></p>
<p>Models and motion · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">Creative Commons Attribution 4.0</a></p>
${[['oUyWI','C4 bomb','omarelnady','Simplified meshes and downsampled textures'],['oVUJq','Hell Hound','Adam / shadow798','Simplified, baked animated poses and adapted walk to a run'],['oSJtM','RIFLE | M4A4 Weapon Model (CS2)','gettan · Valve credited in listing','Separated magazine, adapted geometry and textures. Listing states CC BY. Game-use rights unverified.'],['pvNJR','Anime style elf (rigged)','TopNotch Assets','Arms and operator adapted, posed, recolored and animated'],['pR7MV','Weapons Pack Lowpoly Pro','00amza','Separated, fitted and refinished'],['o6SME','sniper animated','DJMaesen','Bolt, magazine and firing motion adapted'],['6UsAo','knife animated','DJMaesen','Grip motion retargeted to M9-style blade'],['ouzJx','FPS butterfly knife','BURNER','Knife geometry and motion adapted']].map(([key,title,by,change])=>'<p><a target="_blank" rel="noopener" href="https://skfb.ly/'+key+'">'+title+'</a> · '+by+'<br><small>'+change+'</small></p>').join('')}<p>Three.js · MIT &nbsp; / &nbsp; Barlow · SIL OFL</p>`,
  ),
)
click('controls', controls)
click('settingsTab', settings)
click('playTab', () => (page === 'home' ? start() : go('home')))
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
      if (r.online) {
        go('home')
        $('duel').click()
        return
      }
      reuse()
      setup()
    },
    rematch: () => {
      if (r.online) {
        go('home')
        rematch()
        return
      }
      reuse()
      start()
    },
  })
  if (r.online && animate) attachBallot(m, (map, rule) => { go('home'); rematch(map, rule) })
}
click('lastMatch', () => debrief(false))
const bladeName = () => (o.wallet.blade >= 0 ? kits[o.wallet.items[o.wallet.blade].id] : skins[o.finish])
const gunItem = () => o.wallet.items[gunIndex()]
const handItem = () => o.wallet.items[o.wallet.hands]
const gunName = () => (gunItem() ? kits[gunItem().id] : gunIndex() === -2 ? 'Void Current' : 'Carbon Black')
const handName = () => (handItem() ? kits[handItem().id] : gloves[o.glove])
let openedDay=-1
function pass(){
 refresh(o.wallet)
 save()
 career(o,panel,()=>shop(),'pass')
}
const desk = caseDesk($('caseDesk'), o.wallet, {
  save,
  level: () => profileProgress(o.points).lv,
  motion: () => o.caseMotion,
  setMotion: (v) => { o.caseMotion = v; save() },
  blade: (id: number) => {
    o.knife = Math.floor((id - 12) / 4)
    o.finish = (id - 12) % 4
    selection = bladeSlot(o.knife)
  },
  tryItem: inspectDrop,
  preview: (id: number) => {
    selection = slotFor(id) === 'blade' ? bladeSlot(o.knife) : slotFor(id) === 'hands' ? 6 : primaryPick()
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
    finishColor(item.id) +
    '"><small>' +
    (slotFor(item.id) === 'hands' ? 'Sport gloves' : 'Firearms') +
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
        (t, i) =>
          '<button id="pane' + i + '" class="' + (section === i ? 'active' : '') + '">' + t + '</button>',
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
  if (page === 'armory' && !returnFromPreview) {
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
      (slotFor(item.id) === 'hands' ? 'Sport gloves' : 'Firearm coating') +
      ' &nbsp; / &nbsp; ' +
      wear[item.wear] +
      ' &nbsp; / &nbsp; Pattern #' +
      item.seed +
      '<br>Added to locker</p>' +
      button('equipNow', 'Equip', true) +
      button('store', 'View locker'),
  )
  click('equipNow', () => {
    if(slotFor(item.id)==='gun')o.wallet.finishes={}
    o.wallet[slotFor(item.id)] = idx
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
  if (modal === 'pass' && shopDay() !== o.wallet.day) pass()
}, 1000)

function equipPrimary(sniper: boolean) {
  if (!m.buy(sniper)) return
  setPrimary(m.side,sniper)
  save()
  resume()
}
function buy() {
  if(m.duelRule || m.deathRule===1)return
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
    m.online ? (m.horde ? 'Co-op still live' : 'Duel still live') : 'Paused',
    `<div class="pauseScene" style="background-image:${thumbnails[m.sceneId] ?? 'none'}"><b>${tour ? titles[tour.id] : m.hop ? courseName() : m.horde ? m.horde.title : maps[m.map]}</b><small>${m.horde ? 'Zombies' : modes[m.mode]} · ${m.online ? 'Online' : 'Local'}</small></div>
    <div class="actions">${button('resume', 'Resume', true)}${button('options', 'Settings')}${button('help', 'Controls')}${m.hop ? button('restartRun', m.hop.practice>=0?'Restart stage':'Restart run') : ''}${button('quit', m.hop ? 'Leave course' : 'Leave match')}</div>
    <p>${m.hop ? 'R resets this stage. Hold Tab for split times.' : 'Hold Tab during play to see the scoreboard.'}</p>`,
  )
  if (m.online && !m.horde) reportOpponent(dialog, m)
  if (m.hop) click('restartRun', () => deploy(undefined,undefined,undefined,m.hop!.practice))
  click('resume', resume)
  click('quit', () => go('home'))
  click('options', settings)
  click('help', controls)
}
function resume() {
  lookPending = false
  spikeTravel=0
  dismiss()
  paused = false
  unlocked = false
  captureRetry = false
  frameTime = performance.now()
  diagnostics.resume(frameTime)
  inputClock.reset(frameTime)
  last = frameTime
  stableWindows = 0
  adjustAt = last
  frames = sampleCount = 0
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
  prepareMap(combatScene(o.map))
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
    scopeFor(o.side),
    o.killTarget,o.silenced,
  )
  lobby.restrictDuel(o.duelRule)
  lobby.setDeathRule(o.deathRule)
  if (!picking) {
    for (const gun of lobby.loadout)
      if (gun && (o.wallet.finishes[o.side+':'+gun.id] ?? o.wallet.gun) === -1)
        warmLoadout(gun.id)
  }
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
    (stage, camera, pick) => drawBriefing(combatScene(o.map), stage, camera, pick),
    scopeFor,
  )
  $('briefing').dataset.step = picking ? 'side' : 'squad'
  if (!picking && !gpu) {
    const button = $('deploy') as HTMLButtonElement
    button.disabled=true
    button.textContent='Preparing shaders…'
    let finished=false
    const valid=()=>!finished && page==='briefing' && button.isConnected
    const unlockDeploy=()=>{if(valid()){button.textContent='Deploy';button.disabled=false}finished=true}
    const timeout=window.setTimeout(unlockDeploy,15000)
    const paint=(slot:number):[Item|undefined,boolean]=>{
      const i=o.wallet.finishes[o.side+':'+lobby.loadout[slot]?.id]??o.wallet.gun
      return [o.wallet.items[i],i===-2]
    }
    void primeMatch(lobby,o.knife,o.finish,o.glove,handItem(),o.wallet.items[o.wallet.blade],paint,o.left,valid)
      .catch(error=>console.warn('Shader warmup skipped',error))
      .finally(()=>{clearTimeout(timeout);unlockDeploy()})
  }
}
click('zombies', () => {
  prepareMap(4)
  panel(
    'survive',
    'Zombies',
    '<div class="pauseScene" style="background-image:' + thumbnails[4] +
      '"><b>Hold the line</b><small>Hounds every fifth wave</small></div>' +
      '<label class="survivalMap">Map<select id="survivalSite">' +
      survivalSites.map((name,i)=>'<option value="'+i+'">'+name+(i?' · Endless':' · 5 waves')+'</option>').join('') +
      '</select></label><p>Solo bonus every 8 kills. Protect the generator. Press E at glowing weapon outlines, soda machines, the $950 Mystery Box or the $2,000 Overdrive forge. Hold E to revive a teammate or rebuild generator defenses.</p>' +
      button('survive0', 'Play solo', true) +
      (location.protocol === 'file:'
        ? '<p>Co-op requires the online build.</p>'
        : button('survive1', 'Co-op · Invite a friend')),
  )
  const chosenSite = () => Number(($('survivalSite') as HTMLSelectElement).value)
  $('survivalSite').onchange=()=>{
    const id=survivalScenes[chosenSite()]
    prepareMap(id)
    const preview=dialog.querySelector<HTMLElement>('.pauseScene')!
    preview.style.backgroundImage=thumbnails[id]
    preview.querySelector('b')!.textContent=survivalSites[chosenSite()]
    configure()
  }
  click('survive0', () => deploy(undefined, undefined, chosenSite()))
  if ($('survive1'))
    click('survive1', () => {
      const site = chosenSite()
      dismiss()
      openCoop(site)
    })
})
function deploy(level?: Expedition, room?: Room, survival?: number, practice = -1) {
  if (survival !== undefined) {
    dismiss()
    prepareMap(survivalScenes[survival])
  }
  autoFactor = 1
  m = new Match(
    survival !== undefined ? 3 : room ? 0 : level ? 2 : o.mode,
    o.difficulty,
    o.instant,
    o.moving,
    (kind, a, x, y, z) => {
      if(kind==='round')announce(m,o.commentator===1)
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
        a.id && !m.duelRule ? (a.side ? "rif_ak47" : "rif_m4a1") : m.loadout[m.slot]?.id,
        !a.id && m.slot !== 2 && (kind === 'fire' || kind === 'switch') ? gunItem()?.id : undefined,
      )
    },
    survival !== undefined ? 0 : (room?.map ?? o.map),
    room?.side ?? o.side,
    survival !== undefined ? false : scopeFor(room?.side??o.side),
    survival !== undefined ? 100 : o.killTarget,survival===undefined&&o.silenced, o.nightCourse,
  )
  m.hop?.train(m.player, practice)
  m.setDeathRule(o.deathRule)
  m.restrictDuel(room ? room.rule??0 : o.duelRule)
  if(room){room.swat=o.swat;room.style=o.operatorStyle||Number(o.swat);room.uniform=o.operatorUniform;room.trim=o.operatorTrim}
  tour = level
  $('hud').classList.toggle('exploring', !!tour)
  $('hud').classList.toggle('survival', survival !== undefined)
  if (survival !== undefined) {
    m.horde = new Horde(m, !!room, !!room?.side,survival)
    if (room)
      unlink = connectHorde(m, room, playerName(), () => {
        go('home')
        panel('left', 'Co-op ended', '<p>Your teammate disconnected.</p>')
      })
  } else if (room) {
    const duel = m
    unlink = linkMatch(duel, room, () => {
      if (m !== duel || page !== 'game') return
      unlink = undefined
      if (!duel.netReady || duel.actors.some(a => a.kills >= 13)) {
        go('home')
        panel('left', 'Duel ended', '<p>Connection closed. No match rewards were issued.</p>')
        return
      }
      paused = true
      duel.clear()
      duel.netReady = false
      stopReload()
      scoreboard()
      document.exitPointerLock?.()
      panel('duelLost','Opponent disconnected',
        '<p>Keep the score and finish locally against a bot. Practice gives no XP or match rewards.</p>' +
        button('fillBot','Continue with bot',true) + button('leaveDuel','Main menu'))
      click('leaveDuel', () => go('home'))
      click('fillBot', () => {
        duel.netReady = true
        if (!continueWithBot(duel)) return go('home')
        tape = new Tape()
        blood.reset()
        configure()
        resume()
      })
    })
  } else if (tour) tour.bind(m)
  else if (o.competitive) m.objective = new Objective(m, o.kit)
  tape = new Tape()
  blood.reset()
  m.blood = (a, b, head, y) => {
    if (o.blood) blood.hit(m, a, b, head, y)
  }
  $('gunProgress').hidden=true
  $('hud').classList.toggle('running', !!m.hop)
  $('runHud').hidden = !m.hop
  $('scope').hidden = true
  $('cross').hidden = m.slot===0&&m.sniper
  if (m.hop) runHUD(m, o[courseBest()], false)
  go('game')
  diagnostics.begin(performance.now())
  if (room || m.horde) label('arenaName', m.horde ? m.horde.title : maps[m.map])
  resume()
}
click('start', start)
lobby((room) => {
  if (room.coop) return deploy(undefined, room, room.map)
  prepareMap(combatScene(room.map))
  deploy(undefined, room)
})
let cached: Expedition | undefined
async function ops(){
 if(!developer)return
 panel('ops','Development',`<div id="metrics">Checking backend…</div><p>Engineering log · ${version} · Build snapshot</p><div class="ops">${['Performance • input and transport','Weapons • 20 fitted gun models','Blades • 14 selectable models','Integration • elf grips and progression'].map(x=>'<article>'+x+'</article>').join('')}</div><p>Local diagnostics · ${diagnostics.history().length} recent records. Open Display for frame history.</p>`+button('reviewQueue','Review player reports')+button('refreshOps','Refresh')+button('backOps','Developer tools'),true)
 click('reviewQueue',()=>reviewReports(panel,ops))
 click('refreshOps',ops);click('backOps',debug)
 const target=$('metrics')
 try{const stats=await api('ops');target.className='ops';target.innerHTML=['accounts','sessions','rooms'].map(key=>'<article><b>'+Number(stats[key])+'</b>'+key+'</article>').join('')}
 catch{target.textContent='Developer session or backend unavailable.'}
}
function debug() {
  panel(
    'debug',
    'Developer tools',
    '<p>F3 · Live diagnostics &nbsp; / &nbsp; F4 · Tools</p><div class="devMoney">' +
      balance(o.wallet.credits) +
      '</div><p>Earned balance $' +
      o.wallet.credits +
      ' · Unlimited spending covers shop and case prices. Tokens stay separate.</p>' +
      setting('devCash', 'Unlimited cash') +
      setting('stats', 'Performance overlay') +
      setting('lean', 'Lightweight materials<small>1K gun materials · Off for 4K · Edge smoothing automatic</small>') +
      setting('shadows', 'Dynamic shadows') +
      button('ops','Backend & development')+button('devClose', 'Done', true),
  )
  bind()
  dialog.querySelector('[data-setting=devCash] input')!.addEventListener('input', () => {
    setUnlimited(developer && o.devCash)
    debug()
  })
  click('ops',ops)
  click('devClose', closePanel)
}
window.addEventListener('devready', () => setUnlimited(developer && o.devCash))
click('debug', () => {
  if (developer) debug()
})
const readout = document.createElement('pre')
readout.id = 'devReadout'
readout.hidden = true
document.body.append(readout)
let devStats = false
setInterval(() => {
  readout.hidden = !developer || !devStats || page !== 'game'
  if (!readout.hidden)
    readout.textContent = [
      'DEV   /   F3     ' + Math.round(rate) + ' FPS',
      (m.horde ? m.horde.title : maps[m.map]) + '  •  ' + (m.online ? m.ping + ' ms' : 'Local'),
      'XYZ  ' + [m.player.x, m.player.y, m.player.z].map((x) => x.toFixed(2)).join('  '),
      'Speed ' + m.player.speed.toFixed(2) + ' m/s  ' + (m.player.ground ? 'ground' : 'air'),
      'HP ' + m.player.hp + '  •  ' + m.actors.length + ' actors',
      'Shots ' + m.shots + '  Hits ' + m.hits,
      'F4  Developer tools',
    ].join('\n')
}, 150)
// A Chromium cursor warp may arrive on capture or the next click.
// Remember the click position to recognize both halves of an origin warp.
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
  lookPending=false
  spikeTravel=0
  if (document.pointerLockElement === canvas) {
    if (playing()) unlocked = false
    else document.exitPointerLock?.()
  } else if (playing()) pause()
}
window.onblur = () => {
  if (playing()) pause()
}
window.onresize = () =>
  recovering ? undefined : page === 'briefing' ? choose($('briefing').dataset.step === 'side') : configure()
// Browser accelerators such as Ctrl+W bypass keydown even in pointer lock.
// Arm the native confirmation only while leaving would abandon a live match.
window.addEventListener('beforeunload',e=>{
 if(page!=='game'||!m||m.over||recovering)return
 e.preventDefault()
 e.returnValue=true
})
let shortcutUntil=0
window.onkeydown = (e) => {
  if (document.querySelector('dialog[open]')) return
  if (developer && page === 'game' && ['F3', 'F4'].includes(e.code)) {
    e.preventDefault()
    if (e.repeat) return
    if (e.code === 'F3') devStats = !devStats
    else if (playing()) {
      pause()
      debug()
    }
    return
  }
  if (page === 'briefing') {
    if (e.repeat) return
    if (e.code === 'Escape') $('stageBack').click()
    if (e.code === 'Enter' && document.activeElement === document.body)
      document.getElementById('deploy')?.click()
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
      else if (returnFromPreview) return returnFromPreview()
      else if(page==='armory'&&cancelCraft())return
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
  if(e.code==='ControlLeft'||e.code==='ControlRight'){
    shortcutUntil=performance.now()+3200
    label('tip','Use C to crouch · Ctrl + W closes the tab')
  }
  if (e.ctrlKey || ['Space', 'Tab', 'AltLeft'].includes(e.code)) e.preventDefault()
  if (e.repeat) return
  if (!syncInput(e)) return
  if(tour && /^Digit[456]$/.test(e.code))return
  if (tour && (e.code === 'KeyV' || e.code === 'KeyN')) {
    if (e.code === 'KeyN') tour.reset(m.player, m.side)
    else tour.place(m.player, tour.checkpoint)
    return
  }
  if (e.code === 'Tab') {
    if (tour) return
    if (m.hop) return runHUD(m, o[courseBest()], unlocked && !captureRetry, true)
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
  if (e.code === 'KeyB' && m.horde) return m.horde.say('Use E at a glowing gun outline')
  if (e.code === 'KeyB' && !m.hop) return buy()
  if (e.code === 'KeyG') {
    const owned = o.wallet.items.flatMap((it, i) => slotFor(it.id) === 'hands' ? [i] : [])
    const current = o.wallet.hands < 0 ? o.glove : gloves.length + owned.indexOf(o.wallet.hands)
    const next = (current + 1) % (gloves.length + owned.length)
    o.wallet.hands = owned[next - gloves.length] ?? -1
    if (next < gloves.length) o.glove = next
    save()
    return
  }
  if (e.code === 'KeyK' || e.code === 'KeyV') {
    o.wallet.blade = -1
    if (e.code === 'KeyK') o.knife = (o.knife + 1) % bladeNames.length
    else o.finish = (o.finish + 1) % 4
    selection = bladeSlot(o.knife)
    m.switch(2)
    save()
  }
  if (m.player.hp && !m.wait && m.netReady) inputClock.down(e.code)
  m.keys.add(e.code)
  m.action(e.code)
}
window.onkeyup = (e) => {
  if (e.code === 'Tab') scoreboard()
  if (playing() && m.keys.has(e.code) && syncInput(e)) inputClock.up(m.keys, e.code)
  else m?.keys.delete(e.code)
}
// Use a single pending view per frame. Clamp pitch in event order so the
// first movement away from a vertical limit is never lost. Shots and actions
// consume the pending view immediately. Network timers read live angles.
let spikeTravel = 0
let lookPending = false, lookX = 0, lookPitch = 0, lookScale = 0
function flushLook() {
  if (!lookPending) return
  m.player.yaw -= lookX * lookScale
  m.player.pitch = lookPitch
  lookPending = false
}
window.onmousemove = (e) => {
  if (!playing() || !m.player.hp || m.wait) return
  const captured = document.pointerLockElement === canvas
  if (!unlocked && !captured) return
  const dx = e.movementX, dy = e.movementY
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return
  if (
    captured && e.isTrusted &&
    ((Math.abs(dx + anchorX) < 6 && Math.abs(dy + anchorY) < 6) ||
     (Math.abs(dx - anchorX) < 6 && Math.abs(dy - anchorY) < 6)) &&
    Math.hypot(anchorX, anchorY) > 120 &&
    ((e.clientX === 0 && e.clientY === 0) || (e.clientX === anchorX && e.clientY === anchorY))
  ) return
  const scale = lookPending ? lookScale :
    0.002 * o.sensitivity * (1 - m.aim * (m.sniper && m.slot === 0 ? 0.74 : 0.26))
  // Reject a single extreme vertical packet before batching. Never cap the
  // frame total, so sustained movement and high polling rates keep full travel.
  if (Math.abs(dy) >= Math.min(240, 0.4 / scale)) return
  // A cursor recenter can be split across packets smaller than the single
  // warp limit. Bound only unusually large vertical samples in one frame.
  // Leave ordinary motion, even many small packets, and yaw unchanged.
  const angle = Math.abs(dy * scale)
  let vertical = dy
  if (angle > .12 && Math.abs(dy) > 32) {
    if(spikeTravel + angle > .42) vertical = 0
    else spikeTravel += angle
  }
  if (!lookPending) {
    lookScale = scale
    lookX = 0
    lookPitch = m.player.pitch
    lookPending = true
  }
  lookX += e.movementX
  lookPitch = clamp(lookPitch - vertical * lookScale * (o.invert ? -1 : 1), -1.49, 1.49)
  if (m.online) flushLook()
}
canvas.onmousedown = (e) => {
  if (!playing() || !syncInput(e) || !m.player.hp || m.wait) return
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
  if (playing() && (e.button === 0 || e.button === 2)) syncInput(e)
  if (m) {
    if (e.button === 0) m.primary = false
    if (e.button === 2) m.secondary = false
  }
}
canvas.oncontextmenu = (e) => e.preventDefault()
canvas.onwheel = (e) => {
  if (playing()) {
    e.preventDefault()
    if (!syncInput(e)) return
    m.switch((m.slot + (e.deltaY > 0 ? 1 : 2)) % 3)
  }
}
function hud() {
  liveHud(m)
  const grenades=$('utility')
  grenades.hidden=!!(m.hop||tour||m.wait||!m.player.hp||!m.utility.enabled(m))
  if(!grenades.hidden){
    const stock=m.utility.stock[0]
    if(grenades.dataset.items!==String(stock)){
      grenades.dataset.items=String(stock)
      grenades.innerHTML=['HE','SMOKE','FLASH'].map((kind,i)=>'<span class="'+(stock&(1<<i)?'':'spent')+'"><b>'+(i+4)+'</b> '+kind+'</span>').join('')
    }
  }
  const flash=$('dazzled')
  flash.hidden=!(m.player.hp&&m.player.blind)
  if(!flash.hidden)flash.style.opacity=String(Math.min(.96,m.player.blind*1.5))
  if (m.hop) return runHUD(m, o[courseBest()], unlocked && !captureRetry)
  const a = m.player,
    other = m.actors.reduce((leader, actor) => actor.id && actor.kills > leader.kills ? actor : leader, m.actors[1])
  const ladder=$('gunProgress')
  ladder.hidden=m.deathRule!==1
  if(!ladder.hidden && ladder.dataset.step!==String(a.kills)){
    ladder.dataset.step=String(a.kills)
    const next=guns.find(g=>g.id===ladderGuns[a.kills+1])
    ladder.innerHTML='<div>'+ladderGuns.map((_,i)=>'<i class="'+(i<a.kills?'won':i===a.kills?'current':'')+'"></i>').join('')+'</div>'+
      (next?'<small>NEXT</small><img alt="" src="'+silhouette(next.id)+'"><b>'+next.name+'</b>':'<b>FINAL WEAPON</b>')
  }
  label(
    'mission',
    m.horde
      ? m.horde.rest
        ? 'Resupply in ' + Math.ceil(m.horde.rest)
        : (m.horde.underAttack ? 'UNDER ATTACK · ' : '') +
          'Generator ' +
          m.horde.power +
          '% · ' +
          m.horde.left +
          ' infected'
      : tour
        ? titles[tour.id] + '   /   ' + Math.round(a.speed / 0.0254) + ' u/s   ·   V reset   ·   N start'
        : m.deathRule===1 ? 'GUN RUN · '+(Math.min(15,a.kills+1))+' / 15 · Kill to switch' : m.deathRule===2 ? 'HEADSHOTS ONLY' : (m.objective?.hud() ?? ''),
  )
  label(
    'mode',
    m.horde
      ? 'ZOMBIES'
      : m.objective
        ? 'C4 · Round ' + m.round
        : m.online
          ? (m.relay ? 'Relay · R' : '1v1 · R') + m.round + ' / ' + m.ping + ' ms'
          : (m.practiceFill ? 'Practice · Bot' : m.mode === 3 ? '5v5 · 9 BOTS' : modes[m.mode]) + (m.mode === 0 ? '  /  R' + m.round : ''),
  )
  const ownScore = m.mode === 3 ? m.total(m.side) : a.kills
  const rivalScore = m.horde ? m.horde.left : m.mode === 3 ? m.total(1 - m.side) : (other?.kills ?? 0)
  label('aScore', String(ownScore))
  label('bScore', String(rivalScore))
  label(
    'enemy',
    m.horde
      ? 'INFECTED'
      : m.online
        ? other.name
        : (m.mode === 1 ? other.name : teams[1 - m.side]) + (m.mode === 3 ? ' · BOTS' : ' · BOT'),
  )
  const s = m.mode === 2 ? Math.floor(m.elapsed) : Math.ceil(Math.max(0, m.clock))
  label(
    'clock',
    m.horde
      ? 'W' + m.horde.wave + (m.horde.endless?'':'/5')
      : m.mode === 3 && !m.objective
        ? 'TO ' + m.killTarget
        : Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'),
  )
  label('velocity', o.stats ? a.speed.toFixed(2) + ' m/s' : '')
  label('life', String(a.hp))
  document.querySelector<HTMLElement>('#hp i')!.style.width = (100*a.hp/(m.horde?.maxHp??100)) + '%'
  label(
    'gun',
    m.slot === 2 ? bladeName() : (m.slot === 0 ? m.primaryLabel : m.pistolLabel) + '  /  ' + gunName(),
  )
  if (o.dynamic) {
    const extra = m.slot === 2 ? 0 : Math.round(6 * m.movementError + 3 * m.land + Math.min(6, m.burst * 0.6))
    $('cross').style.setProperty('--gap', o.gap + extra + 'px')
    $('cross').style.width = o.size + extra * 2 + 'px'
  }
  $('scope').hidden = !m.scoped
  $('cross').hidden = (m.slot===0&&m.sniper) || !a.hp
  label('kitName', handName())
  const ammo = m.slot === 2 ? bladeNames[o.knife] : m.ammo[m.slot] + ' <i>/ ' + m.reserve[m.slot] + '</i>'
  if ($('ammo').dataset.key !== ammo) {
    $('ammo').innerHTML = ammo
    $('ammo').dataset.key = ammo
  }
  telemetry(m, o.knife, o.wallet.credits, ownScore, rivalScore)
  if (m.horde) {
    label('cash', '$' + m.horde.cash.toLocaleString('en-US'))
    if (!m.horde.coop) label('mode','ZOMBIES · '+m.horde.supplyStatus)
    if (m.horde.perks.size) label('kitName',m.horde.activePerks)
    if (m.horde.upgraded && m.slot === 0) label('gun', m.primaryLabel + ' / OVERDRIVE ×2')
    const boss = m.actors[m.horde.boss]
    if (m.horde.boss && boss.hp) label('mode', boss.name.toUpperCase() + ' · ' + boss.hp + ' HP')
  }
  if(lastIntroMatch!==m || lastIntroRound!==m.round){
    lastIntroMatch=m;lastIntroRound=m.round;introEnd=m.elapsed+1.45
  }
  const intro=$('roundIntro')
  intro.hidden=!!(m.wait||m.horde||m.hop||m.mode===2||!m.netReady||m.elapsed>introEnd||m.over||!a.hp)
  if(!intro.hidden)label('roundIntro',m.mode===0||m.objective?'Round '+m.round:m.mode===3?'First to '+m.killTarget:'Free for all')
  label(
    'banner',
    !m.netReady
      ? 'Synchronizing…'
      : m.banner || (!a.hp ? (m.horde ? 'Down' : m.objective ? 'Eliminated' : 'Respawning') : ''),
  )
  label('reward', !m.horde && !m.practiceFill && m.mode!==2 && m.xp && o.xp ? '+'+xpRate() : '')
  $('reward').style.opacity = String(Math.min(1, m.xp * 3))
  $('reward').style.transform = 'translate(-50%,' + (40 * m.xp - 40) + 'px)'
  impactHud(m, o.markers)
  $('hurting').style.opacity = String(m.hurt)
  const arc = $('attackArc')
  arc.hidden = m.hurt <= 0 || !a.hp
  if (!arc.hidden) {
    arc.style.transform = 'translate(-50%,-50%) rotate(' + (m.incoming + a.yaw) + 'rad)'
    arc.style.opacity = String(Math.min(1, m.hurt * 3))
  }
  label(
    'hint',
    m.horde?.prompt || ladderHint(m) ||
      (m.reload
        ? 'Reloading'
        : m.slot < 2 && !m.ammo[m.slot]
          ? m.reserve[m.slot]
            ? 'R   /   Reload'
            : 'Out of ammo   ·   Switch weapon'
          : ''),
  )
  label(
    'tip',
    m.training.strafe ? '' : performance.now()<shortcutUntil?'Use C to crouch · Ctrl + W closes the tab':unlocked && !captureRetry
      ? 'Click to capture mouse   ·   P to pause'
      : m.horde
        ? 'E  /  Buy or repair    ·    Tab  /  Team    ·    C  /  Crouch'
        : m.elapsed < 5
          ? 'Tab   Score    /    C   Crouch    /    B   Buy    /    F   Inspect'
          : m.slot === 2 && m.elapsed < 16
            ? 'K   Knife    /    V   Finish    /    G   Gloves'
            : '',
  )
}
let lastIntroMatch:Match|undefined,lastIntroRound=0,introEnd=0
const frameHistory = new Float32Array(180)
let sampleCount = 0
let frames = 0,
  last = 0
const highlineAwards=new WeakMap<Match,boolean>()
const survivalXP=new WeakMap<Match,ReturnType<typeof survivalGrant>>()
let checkpointSeconds=0
function simulateStep() {
  if (m.over) return false
  m.tick()
  if (!paused) {
    if (!document.hidden && !m.over && !m.practiceFill && !(m.hop && m.hop.practice >= 0) && m.netReady) {
      o.wallet.playSeconds += step
      checkpointSeconds += step
      if (checkpointSeconds >= 30) {
        checkpointSeconds = 0
        save()
      }
    }
    if (!m.horde && !m.hop && m.mode !== 2) tape.sample(m)
  }
  return !m.over
}
function syncInput(e: Event) {
  flushLook()
  try {
    // Some older browsers use epoch milliseconds for events instead of
    // the performance timeline used by requestAnimationFrame.
    const time = e.timeStamp > 1e12 ? e.timeStamp - performance.timeOrigin : e.timeStamp
    inputClock.advance(time, m.keys, simulateStep)
    return playing()
  } catch (error) {
    recover(error)
    return false
  }
}
function frame(now: number) {
  if (playing()) flushLook()
  spikeTravel=0
  const frameMs = Math.max(0, now - frameTime)
  const dt = clamp(frameMs / 1000, 0, 0.1)
  frameTime = now
  if (page === 'armory' && !modal) drawStudio(now * 0.001)
  if (page === 'game' && (!paused || m.online) && modal !== 'results') {
    inputClock.advance(now, m.keys, simulateStep, true)
    if (paused) {
      if (!m.over) return
      paused = false
      dismiss()
    }
    // A final elimination can also occur in an input callback between frames.
    // Present the result and award progress here, exactly once.
    if(!m.reload||!m.player.hp||m.wait||m.over)stopReload()
    if (m.wait || m.over) announce(m,o.commentator===1)
    if (m.over && !m.hop && !m.horde && !m.practiceFill) {
      if (m.online) {
        const done = unlink
        unlink = undefined
        setTimeout(() => done?.(), 4000)
      }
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
      m.over ? 1 : inputClock.alpha,
      o.knife,
      o.finish,
      o.fov,
      o.bob,
      o.left,
      o.glove,
      gunItem(),
      handItem(),
      gunIndex() === -2,
      o.wallet.items[o.wallet.blade],
    )
    hud()
    duelReplay(m,tape,now)
    diagnostics.frame(now, frameMs, m.horde?.wave ?? m.round)
    if (m.over) diagnostics.finish('Completed')
    if (o.adaptive && now - adjustAt > 1200 && m.elapsed > 1) {
      adjustAt = now
      // Reallocating the canvas on every brief FPS recovery causes a
      // resize hitch. Require sustained headroom before raising resolution.
      stableWindows = rate > 58 ? stableWindows + 1 : 0
      const next = clamp(autoFactor + (rate < 49 ? -0.1 : stableWindows >= 3 ? 0.05 : 0), 0.6, 1)
      if (next !== autoFactor) stableWindows = 0
      if (Math.abs(autoFactor - next) > 0.001) {
        autoFactor = next
        resize(o.scale * autoFactor, o.ratio, o.shadows, true)
      }
    }
    {
      frameHistory[sampleCount++ % frameHistory.length] = frameMs
      frames++
      if (now - last > 700) {
        rate = (1000 * frames) / (now - last)
        if (o.stats)
          label(
            'fps',
            (rate < 10 ? rate.toFixed(1) : Math.round(rate)) +
              ' FPS · ' +
              frameHistory.slice(0, sampleCount).sort()[Math.floor(Math.min(frameHistory.length, sampleCount) * 0.95)].toFixed(1) +
              ' ms p95 · ' +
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
      if (m.horde) {
        if(!survivalXP.has(m)){
          const grant=survivalGrant(m.player.kills,m.horde.wave,m.victory)
          const amount=grant.xp
          survivalXP.set(m,grant)
          const start=profileProgress(o.points).lv
          o.points+=amount
          o.wallet.credits+=50*(profileProgress(o.points).lv-start)
          save();score()
        }
        if (unlink) {
          const stop = unlink
          unlink = undefined
          setTimeout(stop, 4000)
        }
        document.exitPointerLock?.()
        panel(
          'results',
          m.victory ? 'Outbreak contained' : !m.horde.power ? 'Generator lost' : 'Overrun',
          '<p>' +
            (m.horde ? m.horde.title : maps[m.map]) +
            ' · Wave ' +
            m.horde.wave +
            (m.horde.endless?'':' / 5')+'</p><p>' +
            m.player.kills +
            ' kills · ' +
            m.headKills +
            ' headshots · ' +
            m.horde.power +
            '% power</p><p>+'+survivalXP.get(m)!.xp+' profile XP'+(survivalXP.get(m)!.weekend?' · 2× Weekend':'')+'</p>' +
            (m.horde.partner ? '<p>Team · ' + m.total(m.side) + ' kills</p>' : '') +
            button('replayWave', 'Play again', true) +
            button('exitWave', 'Main menu'),
        )
        click('replayWave', () => {
          if (m.online) {
            go('home')
            rematch()
          } else deploy(undefined, undefined, m.horde?.site ?? 0)
        })
        click('exitWave', () => go('home'))
      } else if (m.hop && m.hop.practice >= 0) {
        const stage = m.hop.practice
        document.exitPointerLock?.()
        panel('results','Stage cleared',
          '<div class="finalTime">'+formatTime(m.hop.time)+'</div>'+runSummary(m.hop)+
          button('repeatStage','Retry stage',true)+(stage<9?button('nextStage','Next stage'):'')+
          button('fullRun','Full timed run')+button('exitStage','Main menu'))
        click('repeatStage',()=>deploy(undefined,undefined,undefined,stage))
        if(stage<9) click('nextStage',()=>deploy(undefined,undefined,undefined,stage+1))
        click('fullRun',start)
        click('exitStage',()=>go('home'))
      } else if (m.hop) {
        const best = !o[courseBest()] || m.hop.time < o[courseBest()]
        if(best)o[courseBest()]=m.hop.time
        const earned=highlineAwards.get(m) ?? hopLevel(o)
        highlineAwards.set(m,earned)
        save()
        score()
        const splits=m.hop.splits.map(t=>Math.round(t*1000))
        const runner=playerName()
        document.exitPointerLock?.()
        panel(
          'results',
          best ? 'Personal best' : 'Course clear',
          '<div class="hopResults"><section><div class="finalTime">' +
            formatTime(m.hop.time) +
            '</div>' +
            '<p id="hopPrize" role="status">'+(earned?'+1 level · +$50':'Level 100 · Max level')+'</p>'+
            runSummary(m.hop) +
            button('again', 'Run again') +
            button('back', 'Main menu') +
            '</section><section><div class="label">'+courseName()+'　/　Top 10</div>' +
            '<div id="finishTop"></div>' +
            (runner ? button('sendRun','Submit time',true) +
              '<p id="submitState" role="status"></p>' : '') +
            '</section></div>',
          true,
        )
        const top=$('finishTop')
        const firstRead=showRanks(top,courseMetric())
        if(runner){
          const status=$('submitState')
          status.textContent='Playing as '+runner+' · Only a faster time replaces your best.'
          click('sendRun',async()=>{
            const submit=$('sendRun') as HTMLButtonElement
            if(submit.disabled)return
            const prize=$('hopPrize')
            submit.disabled=true
            submit.textContent='Submitting…'
            try{
              const result=await api(courseMetric(),{account:runner,ms:splits[9],splits})
              if(playerName()!==runner)return
              if(result.record){
                const bonus=hopLevel(o)
                save()
                score()
                prize.textContent='Server record! '+(bonus?'+2 levels · +$100':earned?'+1 level · Level 100 cap':'Level 100 cap')
              }
              submit.textContent=result.improved?'Time posted':'Best time kept'
              status.textContent=result.improved?'Saved for '+runner+'.':'Your previous best is equal or faster.'
              await firstRead
              if(top.isConnected)await showRanks(top,courseMetric())
            }catch(error){
              submit.disabled=false
              submit.textContent='Retry submission'
              status.textContent=(error as Error).message
            }
          })
        }
      } else if (m.practiceFill) {
        document.exitPointerLock?.()
        panel('results', 'Practice complete',
          '<p>You ' + m.player.kills + ' – ' + m.actors[1].kills + ' Bot</p>' +
          '<p>Practice results do not affect your profile.</p>' + button('backPractice','Main menu',true))
        click('backPractice', () => go('home'))
      } else {
        debrief(true)
      }
      if (m.hop && m.hop.practice<0) {
        click('again', start)
        click('back', () => go('home'))
      }
    }
  }
}
let recovering = false
let lostContext = false
function recover(error: unknown, deviceLost = false) {
  if (error instanceof Error) console.error(error)
  if (deviceLost) diagnostics.incident('Graphics device lost')
  else if (error !== 'WebGL context restored.') diagnostics.incident('Frame interrupted', error)
  const game = page === 'game' && m
  const canResume = game && !m.online && !m.over && !deviceLost
  const details = [
    version,
    gpu ? 'WebGPU' : 'WebGL2',
    game
      ? [
          m.online ? 'online' : 'local',
          m.horde ? 'Zombies' : m.objective ? 'C4' : modes[m.mode],
          tour ? titles[tour.id] : m.hop ? courseName() : m.horde ? m.horde.title : maps[m.map],
          m.horde ? 'wave ' + m.horde.wave : 'round ' + m.round,
          Math.floor(m.elapsed) + 's',
        ].join(' · ')
      : page,
    String(error).slice(0, 300),
  ].join(' / ')
  recovering = paused = true
  if (game) {
    m.clear()
    unlink?.()
    unlink = undefined
  }
  document.exitPointerLock?.()
  dismiss()
  panel(
    'recovery',
    deviceLost ? 'Graphics interrupted' : 'Game interrupted',
    '<p>Find the local report in Settings → Display → Performance &amp; crash reports.</p><p id="faultInfo" style="user-select:text;overflow-wrap:anywhere"></p>' +
      (canResume ? button('retryFrame', 'Resume match', true) : '') +
      (deviceLost ? '' : button('faultHome', 'Main menu')) +
      button('restartGraphics', gpu ? 'Reload with WebGL 2' : 'Reload game'),
  )
  label('faultInfo', details)
  const exit = () => {
    if (deviceLost) return
    recovering = false
    go('home')
  }
  dialog.querySelector<HTMLButtonElement>('.close')!.hidden = deviceLost
  if (canResume)
    click('retryFrame', () => {
      recovering = false
      resume()
    })
  if (!deviceLost) click('faultHome', exit)
  click('restartGraphics', () => {
    if (!gpu) return location.reload()
    const url = new URL(location.href)
    url.searchParams.set('renderer', 'webgl')
    location.replace(url)
  })
}
function loop(now: number) {
  if (!recovering) {
    try {
      frame(now)
    } catch (error) {
      recover(error)
    }
  }
  requestAnimationFrame(loop)
}
function fail(e: unknown) {
  diagnostics.incident('Startup failed', e)
  document.getElementById('azBoot')?.remove()
  console.error(e)
  $('error').hidden = false
  label(
    'error',
    'Rendering failed. Open in a desktop browser with graphics acceleration and WebGL 2 enabled. ' +
      String(e),
  )
}
canvas.addEventListener('webglcontextlost', (event) => {
  event.preventDefault()
  if (!ready) return fail('Graphics context lost during startup.')
  lostContext = true
  recover('WebGL context lost. Waiting for the browser to restore graphics.', true)
})
canvas.addEventListener('webglcontextrestored', () => {
  if (!lostContext) return
  lostContext = false
  recover('WebGL context restored.')
})
canvas.addEventListener('azdevicelost', () => {
  if (ready) recover('WebGPU device lost.', true)
  else fail('WebGPU device lost during startup.')
})
go('home')
initialize(o.lean)
  .then(() => {
    ready = true
    ;($('config') as HTMLButtonElement).disabled = false
    configure()
    for (const id of ['combat', 'bhop', 'zombies']) ($(id) as HTMLButtonElement).disabled = false
    ;($('start') as HTMLButtonElement).disabled = false
    document.getElementById('azBoot')?.remove()
    requestAnimationFrame(loop)
  })
  .catch(fail)
