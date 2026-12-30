import { api, playerName } from './account'
import { drills, showRanks, type Drill } from './rankedRuns'
import { Actor } from './sim'
import { unlock, volume, sound } from './sound'
import './firingRange.css'

const instructions: Record<Drill, string> = {
  micro: 'Hit the small plates. Precision beats speed.',
  pulse: 'The ring expands and contracts. Time your shot.',
  signal: 'Shoot only the bright plate. Gray decoys count as misses.',
  bullseye: 'Hit the circular plates. A center hit earns 50 bonus points.',
  tiles: 'Clear the three lit squares as they move to new positions.',
  sweep: 'Lead the moving plates and click when your crosshair turns green.',
}
const ids = Object.keys(drills) as Drill[]
const $ = (id: string) => document.getElementById(id)!
type Preferences = { sensitivity: number; invert: boolean; fov: number; mute: boolean; volume: number }
type Panel = (id: string, title: string, inner: string, wide?: boolean) => void
type Result = { hits: number; shots: number; centers: number; account: string }
const points = ({ hits, shots, centers }: Result) =>
  Math.max(0, hits * 100 + centers * 50 - (shots - hits) * 25)
const duration = 30000

export function initRange(panel: Panel, prefs: () => Preferences) {
  const launch = document.createElement('button')
  launch.id = 'rangeTab'
  launch.innerHTML = 'Firing range <span>›</span>'
  $('leaderTab').before(launch)
  launch.onclick = () => select('bullseye')
  const select = (drill: Drill, result?: Result) => {
    const rated = result && result.account && points(result) > 0
    panel(
      'range',
      'Firing range',
      '<div class="rankGrid"><section><div class="label">30 seconds　/　Solo</div>' +
        ids
          .map(
            (id) =>
              '<button class="pick ' +
              (drill === id ? 'active' : '') +
              '" id="drill_' +
              id +
              '">' +
              drills[id] +
              '</button>',
          )
          .join('') +
        '<p>' +
        instructions[drill] +
        '</p><p>+100 per hit · −25 per miss</p>' +
        (result
          ? '<div id="rangePoints">' +
            points(result).toLocaleString() +
            ' PTS</div><p>' +
            result.hits +
            ' hits · ' +
            (result.shots ? Math.round((result.hits / result.shots) * 100) : 0) +
            '% accuracy</p>'
          : '') +
        (rated ? '<button id="postDrill" class="secondary">Submit score</button>' : '') +
        '<div id="rangeNote" role="status"></div>' +
        '<button class="primary" id="startDrill">' +
        (result ? 'Play again' : 'Start drill') +
        '</button></section>' +
        '<section><div class="label">' +
        drills[drill] +
        '　/　Top 10</div><div id="rangeRanks"></div><p>One personal best per player · Manual submission</p></section></div>',
      true,
    )
    const ranking = $('rangeRanks'),
      ready = showRanks(ranking, drill)
    for (const id of ids) $('drill_' + id).onclick = () => select(id)
    if (rated && result) {
      const button = $('postDrill') as HTMLButtonElement
      const note = $('rangeNote')
      note.textContent = 'Playing as ' + result.account
      button.onclick = async () => {
        button.disabled = true
        try {
          const { improved } = await api('range', { ...result, drill })
          button.textContent = improved ? 'Score posted' : 'Best score kept'
          await ready
          if (ranking.isConnected) await showRanks(ranking, drill)
        } catch (err) {
          button.disabled = false
          note.textContent = (err as Error).message
        }
      }
    }
    $('startDrill').onclick = () => play(drill, prefs(), (end) => select(drill, end))
  }
}

// A fixed 16:9 gallery keeps target size, aim sensitivity and scoring the
// same across screen sizes. Rendering a single 2D canvas leaves WebGL free.
function play(drill: Drill, prefs: Preferences, done: (end?: Result) => void) {
  const score: Result = { hits: 0, shots: 0, centers: 0, account: playerName() }
  const shooter = new Actor(0)
  unlock()
  volume(prefs.mute ? 0 : prefs.volume / 100)
  const stage = document.createElement('dialog')
  stage.id = 'rangeStage'
  stage.innerHTML =
    '<canvas width="1600" height="900" aria-label="Aim gallery"></canvas><button>Esc · Exit</button>'
  document.body.append(stage)
  stage.showModal()
  const target = stage.querySelector('canvas')!
  const c = target.getContext('2d')!
  const abort = new AbortController()
  const options = { signal: abort.signal }
  let frame = 0,
    started = -1,
    x = 800,
    y = 450,
    lastShot = -100,
    lastHit = -300
  let locked = false,
    closed = false
  const quit = (complete = false) => {
    if (closed) return
    closed = true
    cancelAnimationFrame(frame)
    abort.abort()
    if (document.pointerLockElement === target) document.exitPointerLock()
    stage.close()
    stage.remove()
    done(complete ? score : undefined)
  }
  stage.querySelector('button')!.onclick = () => quit()
  stage.oncancel = () => quit()
  window.addEventListener('blur', () => quit(), options)
  document.addEventListener(
    'pointerlockchange',
    () => {
      if (document.pointerLockElement === target) locked = true
      else if (locked) quit()
    },
    options,
  )
  const speed = (0.9 * prefs.sensitivity) / Math.tan((prefs.fov * Math.PI) / 360)
  document.addEventListener(
    'mousemove',
    (e) => {
      if (locked) {
        if (Math.abs(e.movementY) >= Math.min(240, 200 / prefs.sensitivity)) return
        x += e.movementX * speed
        y += e.movementY * speed * (prefs.invert ? -1 : 1)
      } else {
        const rect = target.getBoundingClientRect()
        x = ((e.clientX - rect.left) * 1600) / rect.width
        y = ((e.clientY - rect.top) * 900) / rect.height
      }
      x = Math.min(1600, Math.max(0, x))
      y = Math.min(900, Math.max(0, y))
    },
    options,
  )
  try {
    target.requestPointerLock?.()?.catch(() => {})
  } catch {
    /* Cursor mode is also playable. */
  }
  const tile = drill === 'tiles',
    moving = drill === 'sweep'
  const slots: number[] = []
  const replace = (i: number) => {
    const free = []
    for (let n = 0; n < 32; n++) if (!slots.includes(n)) free.push(n)
    slots[i] = free[Math.floor(Math.random() * free.length)]
  }
  const signal = drill === 'signal'
  for (let i = 0; i < (signal ? 6 : tile ? 3 : 2); i++) replace(i)
  const position = (n: number, elapsed: number, i: number) => {
    if (moving)
      return [800 + 610 * Math.sin(elapsed * 0.0015 + n), 290 + i * 286 + Math.sin(elapsed * 0.003 + n) * 70]
    return [240 + (n % 8) * 160, 216 + Math.floor(n / 8) * 154]
  }
  let elapsed = 0
  function distance(i: number) {
    const [a, b] = position(slots[i], elapsed, i)
    return tile ? Math.max(Math.abs(a - x), Math.abs(b - y)) : Math.hypot(a - x, b - y)
  }
  const radius = () =>
    tile ? 55 : drill === 'micro' ? 20 : drill === 'pulse' ? 34 + 18 * Math.cos(elapsed * 0.006) : 47
  target.onmousedown = (e) => {
    if (e.button !== 0 || elapsed < 0 || started < 0 || score.shots >= 300) return
    const now = performance.now()
    if (now < started || now - started >= duration || now - lastShot < 100) return
    lastShot = now
    score.shots++
    sound('fire', shooter, shooter, 1, 0, false, 'metal', true, false, 0, 0, 'pist_223')
    const i = slots.findIndex((_, i) => (!signal || i === 0) && distance(i) <= radius())
    if (i < 0) return
    if (drill === 'bullseye' && distance(i) <= 15) score.centers++
    score.hits++
    lastHit = now
    sound('impact', shooter, shooter, 1, 0, false, 'metal')
    if (signal) slots.forEach((_, j) => replace(j))
    else replace(i)
  }
  const backdrop = document.createElement('canvas')
  backdrop.width = 1600
  backdrop.height = 900
  const g = backdrop.getContext('2d')!
  const fade = g.createRadialGradient(800, 340, 50, 800, 450, 950)
  fade.addColorStop(0, '#223e50')
  fade.addColorStop(1, '#06111d')
  g.fillStyle = fade
  g.fillRect(0, 0, 1600, 900)
  g.lineWidth = 2
  g.strokeStyle = '#99d6f125'
  for (let j = 0; j < 32; j++) {
    const [a, b] = [240 + (j % 8) * 160, 216 + Math.floor(j / 8) * 154]
    g.strokeRect(a - 77, b - 74, 154, 148)
    g.fillStyle = '#0b1b2844'
    g.fillRect(a - 75, b - 72, 150, 144)
    g.fillStyle = '#b2e3ff33'
    g.fillRect(a - 2, b - 2, 4, 4)
  }
  for (const row of [110, 772]) {
    g.fillStyle = '#51c4d7'
    g.fillRect(160, row, 1280, 3)
    g.fillStyle = '#ff793f'
    for (let j = 0; j < 8; j++) g.fillRect(160 + j * 17, row, 12, 3)
  }
  const ring = (x: number, y: number, r: number, fill: string) => {
    c.beginPath()
    c.arc(x, y, r, 0, Math.PI * 2)
    c.fillStyle = fill
    c.fill()
  }
  const label = (msg: string, x: number, y: number, size: number, color = '#f5fcff') => {
    c.font = 'bold ' + size + 'px "Barlow Condensed",sans-serif'
    c.fillStyle = color
    c.fillText(msg, x, y)
  }
  function draw(now: number) {
    if (started < 0) started = now + 2000
    elapsed = now - started
    if (elapsed >= duration) return quit(true)
    c.drawImage(backdrop, 0, 0)
    c.textAlign = 'left'
    label('AZ   /   ' + drills[drill].toUpperCase(), 160, 82, 40)
    label('HITS   ' + score.hits + '      MISSES   ' + (score.shots - score.hits), 160, 830, 28, '#b2d6e9')
    c.textAlign = 'right'
    label(points(score).toLocaleString() + ' PTS', 1440, 82, 40, '#ffad72')
    label('LMB   FIRE       ESC   EXIT', 1440, 830, 28, '#b2d6e9')
    c.textAlign = 'center'
    label(((duration - Math.max(0, elapsed)) / 1000).toFixed(1) + 's', 800, 82, 42)
    if (elapsed < 0) {
      label('GET READY', 800, 390, 42, '#7cd7ff')
      label(String(Math.ceil(-elapsed / 1000)), 800, 515, 110)
    } else {
      slots.forEach((n, i) => {
        const [a, b] = position(n, elapsed, i)
        const r = radius()
        if (signal && i > 0) {
          ring(a, b, r, '#668193')
          ring(a, b, r - 4, '#152637')
          ring(a, b, 6, '#668193')
          return
        }
        const fill = distance(i) <= r ? '#57f3b9' : '#ff7435'
        if (tile) {
          c.fillStyle = fill
          c.fillRect(a - 55, b - 55, 110, 110)
          c.strokeStyle = '#fff9'
          c.lineWidth = 2
          c.strokeRect(a - 48, b - 48, 96, 96)
        } else {
          ring(a, b, r, '#effaff')
          ring(a, b, r * 0.85, fill)
          ring(a, b, r * 0.66, '#effaff')
          ring(a, b, r * 0.51, fill)
          ring(a, b, r * 0.32, '#152333')
        }
      })
    }
    c.fillStyle = now - lastHit < 100 ? '#56ffc4' : '#fff'
    c.fillRect(x - 2, y - 17, 4, 11)
    c.fillRect(x - 2, y + 6, 4, 11)
    c.fillRect(x - 17, y - 2, 11, 4)
    c.fillRect(x + 6, y - 2, 11, 4)
    ring(x, y, 2, '#fff')
    frame = requestAnimationFrame(draw)
  }
  frame = requestAnimationFrame(draw)
}
