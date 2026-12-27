import type { Actor } from './sim'
import rectangles from '../assets/mirage-nav.json'

// Static, north-up projection in the same X / -Y frame as the imported BSP.
const scale = 0.085
const px = (x: number) => 220 + (x + 600) * scale
const py = (y: number) => 220 + (y - 850) * scale
let overview: HTMLCanvasElement | undefined
function chart() {
  const layer = document.createElement('canvas')
  layer.width = layer.height = 440
  const c = layer.getContext('2d')!
  c.fillStyle = '#0b1822eb'
  c.fillRect(0, 0, 440, 440)
  c.fillStyle = '#799fb51f'
  for (let i = 20; i < 440; i += 40) {
    c.fillRect(i, 0, 1, 440)
    c.fillRect(0, i, 440, 1)
  }
  // Stroke the perimeter first, then fill the NAV so adjacent cells read as one lane.
  const areas: number[][] = rectangles.slice().sort((a, b) => a[4] - b[4])
  for (const [x, y, w, h] of areas) {
    c.fillStyle = '#abbcc3'
    c.fillRect(px(x) - 2, py(y) - 2, w * scale + 4, h * scale + 4)
  }
  for (const [x, y, w, h, z] of areas) {
    c.fillStyle = z < -265 ? '#425565' : z < -190 ? '#596f80' : z < -105 ? '#708898' : '#889fac'
    c.fillRect(Math.floor(px(x)), Math.floor(py(y)), Math.ceil(w * scale) + 1, Math.ceil(h * scale) + 1)
  }
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.lineWidth = 3
  for (const [x, y, label] of [
    [-440, 2168, 'A'],
    [-2048, -256, 'B'],
  ] as const) {
    c.beginPath()
    c.arc(px(x), py(y), 20, 0, 2 * Math.PI)
    c.fillStyle = '#502f1d'
    c.fill()
    c.strokeStyle = '#ffc26a'
    c.stroke()
    c.font = 'bold 30px sans-serif'
    c.fillStyle = '#ffda8f'
    c.fillText(label, px(x), py(y) + 2)
  }
  c.font = 'bold 21px sans-serif'
  c.fillStyle = '#bdd4e4'
  c.fillText('N', 220, 22)
  return layer
}

export function mirageRadar(c: CanvasRenderingContext2D, p: Actor) {
  c.resetTransform()
  c.clearRect(0, 0, 440, 440)
  c.drawImage((overview ??= chart()), 0, 0)
  c.translate(px(p.x / 0.0254), py(p.z / 0.0254))
  c.rotate(-p.yaw)
  const fov = c.createLinearGradient(0, 0, 0, -60)
  fov.addColorStop(0, '#6fffffff')
  fov.addColorStop(1, '#6fffff00')
  c.fillStyle = fov
  c.beginPath()
  c.moveTo(0, 0)
  c.arc(0, 0, 62, -2.34, -0.8)
  c.fill()
  c.beginPath()
  c.moveTo(0, -16)
  c.lineTo(12, 11)
  c.lineTo(0, 6)
  c.lineTo(-12, 11)
  c.closePath()
  c.strokeStyle = '#062133'
  c.lineWidth = 5
  c.stroke()
  c.fillStyle = '#76ffff'
  c.fill()
}
