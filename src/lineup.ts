import * as T from 'three'
import {style,uniform,trim} from './operator'
import {Swat} from './swat'
const models=new Map<number,Swat>()
import { Guard } from './guard'

// The results camera is fixed. Paint the distant loading docks and shadows once
// per portrait, avoiding a second copy of the live arena and its shadow atlas.
const width = 1200,
  height = 315
const eye = 0.94,
  distance = 11,
  span = 2.1
const aspect = width / height

function backdrop(yard: boolean) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const c = canvas.getContext('2d')!
  const rect = (x: number, y: number, w: number, h: number, color: string | CanvasGradient) => {
    c.fillStyle = color
    c.fillRect(x, y, w, h)
  }
  const line = (x: number, y: number, x2: number, y2: number, stroke: string, weight = 1) => {
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(x2, y2)
    c.strokeStyle = stroke
    c.lineWidth = weight
    c.stroke()
  }
  const ramp = (y: number, h: number, ...colors: string[]) => {
    const g = c.createLinearGradient(0, y, 0, y + h)
    colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color))
    return g
  }
  const wash = (x: number, y: number, w: number, h: number, color: string) => {
    c.save()
    c.translate(x, y)
    c.scale(w, h)
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1)
    g.addColorStop(0, color)
    g.addColorStop(1, color.slice(0, 7) + '00')
    rect(-1, -1, 2, 2, g)
    c.restore()
  }
  const accent = yard ? '#de982f' : '#a04734'
  rect(0, 0, width, height, ramp(0, 160, '#5999c9', '#b4dceb', '#fff4da'))
  for (let i = 0; i < 14; i++) wash(80 * i, 35 + 32 * Math.sin(7 * i), 112, 24, '#fffbed65')
  // Service buildings glimpsed behind a red or yellow travelling crane.
  for (let i = 0; i < 9; i++) {
    const x = i * 144 - 40,
      y = 64 + 20 * Math.sin(4 * i)
    rect(x, y, 144, 160, '#abb0ae')
    rect(x, y + 26, 144, 21, '#677b87')
    rect(x, y - 3, 144, 7, '#667582')
    for (let j = 0; j < 5; j++) rect(x + j * 29, y + 25, 3, 23, '#bec4bd')
    rect(x + 36, y - 19, 51, 16, '#a0aaa9')
    rect(x + 73, y - 19, 14, 16, '#677682')
  }
  for (const x of [270, 777, 1056]) {
    line(x, 92, x + 12, -28, accent, 19)
    line(x + 48, 92, x + 17, -28, accent, 12)
    line(x - 34, 7, x + 236, -11, accent, 11)
    line(x + 106, 0, x + 106, 67, '#48444a', 1.4)
    line(x + 113, 0, x + 113, 67, '#48444a', 1.4)
    rect(x + 101, 57, 16, 10, accent)
  }
  for (const x of [0, 359, 727]) {
    c.beginPath()
    c.moveTo(x, -12)
    c.quadraticCurveTo(x + 184, 89, x + 425, -27)
    c.strokeStyle = '#42393b'
    c.lineWidth = 2
    c.stroke()
  }
  // Steel cladding, pitched roof and bolted vertical posts.
  for (const [x, y, w] of yard
    ? [
        [-5, -2, 231],
        [380, 42, 288],
        [899, 8, 334],
      ]
    : [
        [-12, 22, 287],
        [480, 66, 412],
        [974, -15, 326],
      ]) {
    const roof = y + 24
    rect(x, roof, w, 213, ramp(roof, 160, '#796c5c', '#e2ceb1', '#c0aa8d', '#a18d7e'))
    for (let j = 0; j < w; j += 8) rect(x + j, roof, 2, 216, '#534c4333')
    rect(x, roof + 71, w, 27, accent)
    rect(x, roof + 100, w, 123, '#494c53a8')
    rect(x, roof + 19, w, 24, '#485969')
    for (let j = 0; j < w; j += 31) rect(x + j, roof + 19, 3, 26, '#c9beaf')
    for (let j = 0; j < w; j += 127) {
      rect(x + j, roof, 10, 212, '#ae9780')
      rect(x + j + 10, roof, 5, 212, '#433e3977')
    }
    line(x - 3, roof, x + w + 5, roof, '#413f42', 13)
    line(x - 3, roof - 6, x + w + 5, roof - 6, '#f0d9b9', 3)
    rect(x + w - 10, roof, 10, 212, '#685957')
  }
  // Offset containers with visibly sunlit ribs on their left edges.
  for (const [x, y, w] of yard
    ? [
        [-4, 132, 183],
        [157, 177, 143],
        [698, 111, 219],
        [925, 159, 295],
      ]
    : [
        [-5, 123, 212],
        [221, 157, 180],
        [737, 180, 156],
        [903, 128, 316],
      ]) {
    rect(x, y, w, 142, accent)
    for (let j = 6; j < w - 8; j += 14) {
      rect(x + j, y + 8, 4, 123, '#1c1c2a50')
      rect(x + j + 4, y + 8, 2, 123, '#ffffea6a')
    }
    rect(x, y, w, 3, '#fff7d5')
    rect(x + 13, y + 15, 38, 19, '#fffcddba')
    rect(x + w - 32, y + 9, 9, 118, '#45393788')
    rect(x + w - 27, y + 9, 3, 118, '#e2d9cb')
  }
  // Simulated depth of field on the painted distance only.
  c.filter = 'blur(2.1px)'
  c.drawImage(canvas, -7, -4, width + 14, height + 8)
  c.filter = 'none'
  rect(0, 0, width, 227, ramp(0, 227, '#e2edf516', '#fceaca55', '#fcdba188'))
  const floor = 222
  rect(0, floor, width, 110, ramp(floor, 99, '#ab9582', '#e7c89f', '#e5cbaa', '#c8aa8a'))
  for (let i = -7; i < 8; i++) {
    const a = 600 + 95 * i,
      b = 600 + 233 * i
    line(a, floor, b, 315, '#70543c66', 1)
    line(a + 2, floor, b + 2, 315, '#faf0d070', 1)
  }
  for (const y of [231, 249, 278, 313]) {
    rect(0, y, width, 1, '#65473566')
    rect(0, y + 1, width, 1, '#fff5d787')
  }
  rect(0, 263, width, 5, '#fff4cd')
  rect(0, 264, width, 2, accent)
  // Foreground shadows cast by the dock roof.
  line(-200, 239, 1400, 208, '#453e4e60', 27)
  for (let i = -1; i <= 9; i++) line(173 * i - 63, 214, 173 * i, 252, '#453e4e37', 8)
  let seed = 1819
  const rand = () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  for (let i = 0; i < 8000; i++)
    rect(rand() * width, floor + rand() * 93, rand() * 4 + 0.4, 0.2 + rand(), i % 2 ? '#76553731' : '#ffffeb42')
  wash(257, 6, 374, 272, '#fff2c987')
  wash(931, 114, 299, 220, '#d2edff42')
  const edge = c.createLinearGradient(0, 0, width, 0)
  for (const x of [0, 0.17, 0.83, 1]) edge.addColorStop(x, x === 0 || x === 1 ? '#251f244d' : '#251f2400')
  rect(0, 0, width, height, edge)
  const shadow = (x: number, y: number) => {
    c.save()
    c.translate(x, y)
    c.transform(1, -0.08, 0, 1, 0, 0)
    wash(0, 0, 68, 5, '#191525cc')
    wash(72, 0, 117, 8, '#302637a6')
    wash(121, 2, 69, 9, '#3529377d')
    c.restore()
  }
  return { canvas, shadow, wash }
}

export function createLineup(sides: number[], map: number) {
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(
    T.MathUtils.radToDeg(2 * Math.atan(span / (2 * distance))),
    aspect,
    0.1,
    30,
  )
  camera.position.set(0, eye, distance)
  camera.updateMatrixWorld()
  const plate = backdrop(map === 1)
  const key = new T.DirectionalLight(0xffedce, 3.4)
  key.position.set(-4, 5, 3)
  const bounce = new T.DirectionalLight(0xb4daff, 1.3)
  bounce.position.set(4, 3, 3)
  const rim = new T.DirectionalLight(0xffdfb0, 5)
  rim.position.set(2, 3, -4)
  scene.add(new T.HemisphereLight(0xe5f4ff, 0xe8b389, 1.9), key, bounce, rim)
  const row = sides.slice(0, 5)
  row.forEach((side, i) => {
    const guard = new Guard()
    guard.setSide(side)
    guard.hero = true
    guard.update(i * 0.57, 0, 0, 0)
    const offset = i - Math.floor(row.length / 2)
    const x = ((i + 0.5) / row.length - 0.5) * span * aspect
    const angle = Math.atan2(-x, distance)
    if(style && offset===0){
      let operator=models.get(style);if(!operator){operator=new Swat(style);models.set(style,operator)}
      operator.colors(uniform,trim)
      operator.rest()
      operator.root.position.set(x,0,0)
      operator.root.rotation.y=-.16
      scene.add(operator.root)
      const center=new T.Vector3(x,0,0).project(camera)
      plate.shadow(((center.x+1)*width)/2,((1-center.y)*height)/2)
      return
    }
    const actor = guard.root
    actor.position.x = x
    actor.rotation.y = angle + [0.13, -0.17, 0, 0.14, -0.12][offset + 2]
    for (const name of ['visor', 'head']) {
      const head = actor.getObjectByName(name)!
      head.rotation.y = angle - actor.rotation.y + 0.32 + [0.05, -0.09, 0.02, 0.12, -0.1][offset + 2]
      head.rotation.x = offset === 0 ? 0.07 : 0.1 + 0.04 * offset
    }
    for (const name of ['arms', 'rifle']) {
      const part = actor.getObjectByName(name)!
      part.rotation.x = [0.24, 0.49, 0.34, 0.19, 0.42][offset + 2]
    }
    scene.add(actor)
    actor.updateMatrixWorld()
    const center = new T.Vector3(x, 0, 0).project(camera)
    plate.shadow(((center.x + 1) * width) / 2, ((1 - center.y) * height) / 2)
    for (const name of ['boot-1', 'boot1']) {
      const contact = actor
        .getObjectByName(name)!
        .localToWorld(new T.Vector3(0, -110, 53))
        .project(camera)
      plate.wash(((1 + contact.x) * width) / 2, ((1 - contact.y) * height) / 2, 26, 4, '#120f18ff')
    }
  })
  const texture = new T.CanvasTexture(plate.canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.generateMipmaps = false
  texture.minFilter = T.LinearFilter
  scene.background = texture
  return {
    scene,
    camera,
    dispose() {
      // Operator meshes and materials belong to the shared Guard pool.
      scene.clear()
      scene.background = null
      texture.dispose()
    },
  }
}
