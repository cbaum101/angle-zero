import type { Tape } from './report'
import type { Match } from './sim'
import './duelReplay.css'

type Clip = NonNullable<Tape['clip']>
const board = document.getElementById('board')!
const film = document.createElement('canvas')
film.id = 'duelReplay'
film.width = 500
film.height = 390
film.hidden = true
film.setAttribute('aria-label', 'Tactical replay of the last duel elimination')
board.after(film)
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
let last: Clip | undefined,
  started = 0,
  painted = 0
const scene = document.createElement('canvas')
scene.width = film.width
scene.height = film.height

function hide() {
  if (!film.hidden) film.hidden = true
}

// Draw only from the frozen Tape. Neither live poses nor playback input
// are used. The canvas shares the HUD clock, with no extra animation loop.
export function duelReplay(m: Match, tape: Tape, now: number) {
  const clip = tape.clip
  if (
    !clip ||
    m.mode !== 0 ||
    m.over ||
    !m.wait ||
    m.horde ||
    m.objective ||
    m.hop ||
    clip.killer === clip.victim
  )
    return hide()
  const frames = clip.frames
  const end = frames.at(-1)![0]
  const age = Math.round(m.elapsed * 1000) - end
  if (age < 0 || age >= 2000 || (clip === last && now - started >= 2000)) return hide()
  const field = m.field
  const scale = Math.min(456 / (2 * field.w), 268 / (2 * field.d))
  const x = (pos: number) => 250 + pos * scale
  const z = (pos: number) => 194 + pos * scale
  if (last !== clip) {
    last = clip
    started = now
    painted = -Infinity
    const g = scene.getContext('2d')
    if (!g) return hide()
    g.fillStyle = '#091521'
    g.fillRect(0, 0, 500, 390)
    g.fillStyle = '#20394a'
    g.fillRect(x(-field.w), z(-field.d), field.w * 2 * scale, field.d * 2 * scale)
    g.fillStyle = '#526b79'
    for (const box of field.boxes)
      g.fillRect(x(box.x - box.w / 2), z(box.z - box.d / 2), box.w * scale, box.d * scale)
    g.font = 'bold 26px "Barlow Condensed",sans-serif'
    g.fillStyle = '#ff975b'
    g.fillText('KILLCAM', 18, 34)
    g.fillStyle = '#c9dfea'
    g.textAlign = 'right'
    g.fillText((clip.head ? 'HEADSHOT  /  ' : '') + clip.weapon, 482, 34, 324)
    g.textAlign = 'left'
    g.fillStyle = '#69d9ff'
    g.fillText('YOU', 18, 366)
    g.textAlign = 'right'
    g.fillStyle = '#ff975b'
    g.fillText('RIVAL', 482, 366)
    g.textAlign = 'left'
  }
  if (!board.hidden) return hide()
  if (!film.hidden && (reduced.matches || now - painted < 1000 / 30)) return
  const g = film.getContext('2d')
  if (!g) return hide()
  painted = now
  film.hidden = false
  g.drawImage(scene, 0, 0)
  // A fast second elimination may still have samples from a previous
  // round in the ring. Never interpolate a respawn across the arena.
  let start = frames.length - 1
  while (
    start > 0 &&
    frames[start - 1][3] > 0 &&
    frames[start - 1][6] > 0 &&
    frames[start - 1][0] >= end - 1600
  )
    start--
  const begin = frames[start][0]
  const time = reduced.matches ? end : Math.min(end, begin + age)
  let j = start
  while (j < frames.length - 1 && frames[j + 1][0] <= time) j++
  const a = frames[j],
    b = frames[j + 1] ?? a
  const mix = (time - a[0]) / Math.max(1, b[0] - a[0])
  const coord = (i: number) => (a[i] + (b[i] - a[i]) * mix) / 100
  const draw = (id: number) => {
    const k = 3 * id + 1
    const px = x(coord(k)),
      py = z(coord(k + 1))
    g.fillStyle = id ? '#ff975b' : '#69d9ff'
    g.strokeStyle = '#07111d'
    g.lineWidth = 3
    g.beginPath()
    g.arc(px, py, 11, 0, Math.PI * 2)
    g.fill()
    g.stroke()
    if (time === end && id === clip.victim) {
      g.strokeStyle = 'white'
      g.beginPath()
      g.moveTo(px - 9, py - 9)
      g.lineTo(px + 9, py + 9)
      g.moveTo(px - 9, py + 9)
      g.lineTo(px + 9, py - 9)
      g.stroke()
    }
  }
  if (time === end) {
    g.strokeStyle = '#fff1b3'
    g.lineWidth = 4
    g.beginPath()
    g.moveTo(x(coord(1)), z(coord(2)))
    g.lineTo(x(coord(4)), z(coord(5)))
    g.stroke()
  }
  draw(0)
  draw(1)
  g.fillStyle = '#ff975b'
  g.fillRect(0, 385, (500 * (time - begin + 1)) / (end - begin + 1), 5)
}
