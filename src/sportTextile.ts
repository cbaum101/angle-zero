import * as T from 'three'
import { abrade, swatches } from './coating'
import { sportPalettes } from './sportPalettes'

const palettes = [
  ['#1c2622', '#31ba63', '#bcf492', '#ecffdc', '#384a43'],
  ['#221b33', '#9633e9', '#c5b2fe', '#e1ccff', '#43395b'],
  ['#152635', '#12b5db', '#aaf7ff', '#d2ffff', '#35556a'],
  ...swatches.slice(0, 6),
  ...sportPalettes,
]

// A single atlas for the padded back, gussets, wrist closure and sleeve.
// Shell seams live on the palm side, away from the dorsal print.
export function sportTextile(id: number, wear: number, seed: number) {
  const [base, panel, accent, lace, trim] = palettes[id] ?? palettes[0]
  const canvas = document.createElement('canvas')
  canvas.width = 1536
  canvas.height = 512
  const a = canvas.getContext('2d')!
  const ink = '#141921'
  const edge = '#0a0e15'
  const cord = accent
  const shell = id >= 3 && id < 9 && id !== 4 && id !== 5 ? accent : panel
  const rect = (x: number, y: number, w: number, h: number, r = 0) => {
    const p = new Path2D()
    p.roundRect(x, y, w, h, r)
    return p
  }
  const draw = (p: Path2D, fill: string | CanvasPattern, stroke?: string, width = 1) => {
    a.fillStyle = fill
    a.fill(p)
    if (stroke) {
      a.strokeStyle = stroke
      a.lineWidth = width
      a.stroke(p)
    }
  }
  const line = (p: Path2D, color: string, width: number) => {
    a.lineWidth = width
    a.strokeStyle = color
    a.stroke(p)
  }
  function hem(p: Path2D) {
    line(p, '#080c11ba', 5)
    a.setLineDash([5, 4])
    line(p, lace + 'b0', 1.75)
    a.setLineDash([])
  }
  function rib(x: number, y: number, w: number, h: number, color = cord, tilt = 0) {
    a.save()
    a.translate(x, y)
    a.rotate(tilt)
    const r = rect(-w / 2, 0, w, h, w / 2)
    draw(r, color, '#040b1299', 2.8)
    draw(rect(-w / 2 + 1, 2, w * 0.34, h - 5, w / 5), '#ffffff65')
    draw(rect(w / 2 - 2, 2, 2, h - 3, 1), '#00000039')
    a.restore()
  }
  // Repeating molded cells, with a recessed edge and an upper highlight.
  function tread(size: number) {
    const tile = document.createElement('canvas')
    tile.width = size * 2
    tile.height = size * 2
    const b = tile.getContext('2d')!
    b.scale(size / 24, size / 24)
    b.lineJoin = 'round'
    for (let y = -24; y <= 48; y += 24)
      for (let x = -24; x <= 48; x += 24) {
        b.save()
        b.translate(x + 12, y + 12)
        if ((x + y) % 48) b.rotate(Math.PI / 2)
        const ribs = new Path2D('M-8 -9L8 -9L-8 7ZM8 9L-8 9L8 -7Z')
        b.fillStyle = '#ffffff0d'
        b.fill(ribs)
        b.translate(0, 1.2)
        b.strokeStyle = '#ffffff52'
        b.lineWidth = 2.4
        b.stroke(ribs)
        b.translate(0, -1.2)
        b.strokeStyle = '#00000070'
        b.lineWidth = 2.25
        b.stroke(ribs)
        b.restore()
      }
    const pat = a.createPattern(tile, 'repeat')!
    pat.setTransform(new DOMMatrix().translate(seed % size, (seed * 7) % size))
    return pat
  }
  function vents(x: number, y: number, w: number, h: number, pitch: number) {
    const p = new Path2D()
    for (let j = 0; j < h; j += pitch)
      for (let i = ((j / pitch) % 2) * pitch * 0.5; i < w; i += pitch) p.roundRect(x + i, y + j, 3.7, 5.5, 1.8)
    a.save()
    a.translate(0, 1.6)
    draw(p, '#ffffff67')
    a.translate(0, -1.6)
    draw(p, '#060a13a8')
    a.restore()
  }
  const cells = tread(24)
  const soft = tread(19)
  a.lineJoin = 'round'
  a.lineCap = 'round'
  draw(rect(0, 0, 1536, 512), ink)
  // Palm grip, then the woven sidewalls, heel tab and lengthwise tension ribs.
  for (const sign of [1, -1]) {
    a.save()
    if (sign === -1) {
      a.translate(512, 0)
      a.scale(-1, 1)
    }
    draw(rect(0, 0, 120, 512), trim)
    vents(5, 20, 94, 462, 13)
    const heel = new Path2D('M10 60Q80 61 82 114L93 233Q88 279 11 246Z')
    const pad = new Path2D('M11 296Q77 272 84 341L81 429L11 441Z')
    for (const grip of [heel, pad]) {
      draw(grip, ink)
      draw(grip, soft)
      hem(grip)
    }
    draw(rect(23, 104, 8, 102, 4), panel)
    draw(rect(39, 125, 4, 76, 2), accent)
    const gusset = new Path2D('M78 0H254V512H72Q107 355 84 316Q50 245 85 183Z')
    draw(gusset, panel, edge, 7)
    const insert = new Path2D('M148 76Q186 179 171 355Q127 362 122 279Q135 233 148 76Z')
    draw(insert, accent, base, 6)
    const side = new Path2D('M142 0H216L207 467H146Q178 286 149 175Z')
    draw(side, shell, base, 3)
    draw(side, soft)
    const patch = new Path2D('M148 46L172 55L182 138L150 120Z')
    draw(patch, base, edge, 3)
    line(new Path2D('M153 57L166 64L175 121L154 110Z'), accent, 4)
    a.restore()
  }
  const back = new Path2D(
    'M185 0H327Q340 59 318 166Q304 256 332 353L313 459H199L180 353Q208 256 194 166Q172 59 185 0Z',
  )
  draw(back, trim, ink, 9)
  draw(back, cells)
  hem(back)
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 25
    rib(256 + x, 135, 8, 201 - Math.abs(x) * 0.52, cord, -x * 0.0016)
  }
  const strap = new Path2D('M175 10Q257 31 337 10L330 119Q256 139 182 119Z')
  draw(strap, base, edge, 9)
  draw(strap, cells)
  hem(strap)
  for (let i = 0; i < 7; i++) rib(190 + i * 20, 44, 7, 55, cord, -0.19)
  draw(rect(106, 0, 300, 15, 4), accent)
  // Separate middle and ring finger tread from the colored outer fingers.
  const digitTread = tread(38)
  for (const center of [640, 896]) {
    const reinforced = center === 640
    a.save()
    a.translate(center, 0)
    draw(rect(-128, 0, 256, 512), trim)
    draw(rect(-89, 0, 178, 512), panel)
    for (const x of [-125, 92]) {
      draw(rect(x, 50, 33, 266, 12), base)
      draw(rect(x, 334, 33, 135, 12), base)
      for (let y = 62; y < 463; y += 12) draw(rect(x, y, 33, 3, 1.5), '#ffffff32')
    }
    const top = rect(-57, -8, 114, 408, 19)
    draw(top, reinforced ? trim : shell, ink, 5)
    if (reinforced) draw(top, digitTread)
    for (const joint of [181, 332]) {
      const flex = new Path2D('M-73 ' + joint + 'q73 12 146 0')
      line(flex, ink, 8)
      hem(flex)
    }
    if (reinforced) {
      rib(0, 18, 16, 143)
      rib(0, 209, 16, 103)
      rib(0, 357, 16, 42)
    } else {
      for (let i = 0; i < 41; i++) line(new Path2D('M-46 ' + i * 9 + 'l91 13'), '#ffffff24', 2)
    }
    const cap = rect(-91, 405, 182, 118, 28)
    draw(cap, shell, base, 6)
    hem(cap)
    if (reinforced) vents(-7, 435, 12, 8, 9)
    draw(rect(-51, 427, 7, 44, 3), '#ffffff49')
    a.restore()
  }
  a.translate(1024, 0)
  draw(rect(0, 0, 512, 399), base)
  draw(rect(0, 72, 512, 244), panel)
  vents(0, 80, 512, 225, 10)
  for (const y of [78, 286]) {
    draw(rect(0, y, 512, 19), accent)
    hem(new Path2D('M0 ' + (y + 9) + 'H512'))
  }
  for (const x of [4, 175, 346]) {
    draw(rect(x, 105, 163, 163, 31), ink, edge, 4)
    const tab = rect(x + 5, 113, 153, 147, 30)
    draw(tab, trim)
    draw(tab, cells)
    hem(tab)
    for (let i = 0; i < 5; i++) rib(x + 25 + i * 26, 145, 8, 80, cord, -0.21)
  }
  // Compression sleeves use a separate strip so forearms never repeat the closure.
  draw(rect(0, 400, 512, 112), ink)
  for (let i = 0; i < 512; i += 8) draw(rect(i, 400, 2, 112), '#ffffff14')
  for (const x of [66, 324]) {
    draw(rect(x, 400, 42, 112), base)
    draw(rect(x + 8, 400, 6, 112), panel)
    draw(rect(x + 20, 400, 3, 112), accent)
  }
  a.resetTransform()
  abrade(a, wear, seed, true)
  const pixels = a.getImageData(0, 0, canvas.width, canvas.height)
  const weave = [1, 0.97, 0.9, 1.09]
  for (let y = 0; y < 512; y++)
    for (let x = 0; x < canvas.width; x++) {
      const k = (y * canvas.width + x) * 4
      const n = weave[(x + y) % 4] * (1 + 0.04 * ((x - y) & 1))
      pixels.data[k] *= n
      pixels.data[k + 1] *= n
      pixels.data[k + 2] *= n
    }
  a.putImageData(pixels, 0, 0)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.flipY = false
  map.anisotropy = 4
  return new T.MeshStandardMaterial({
    map,
    side: T.DoubleSide,
    vertexColors: true,
    roughness: 0.72 + 0.045 * wear,
    metalness: 0.04,
  })
}
