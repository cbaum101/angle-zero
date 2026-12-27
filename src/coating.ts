// Catalog order is shared by firearms and gloves. Every finish has a
// distinct print family as well as its own shell, ink and thread colors.
import * as T from 'three'

export const swatches = [
  ['#1f140e', '#b6491c', '#ff8830', '#fff1c1', '#79432f'], // Ember Relay
  ['#08111b', '#d3efff', '#05aed2', '#152939', '#345867'], // Polar Static
  ['#330622', '#d1117b', '#32ffe3', '#fff3fc', '#61184f'], // Pink Noise
  ['#181817', '#59554b', '#ffcf03', '#fff7ae', '#393638'], // Solar Rift
  ['#240510', '#ae0826', '#ff2741', '#fffbef', '#5e2434'], // Blood Circuit
  ['#080c25', '#272263', '#cc943e', '#ffecb2', '#262858'], // Night Tide
]
type Paint = T.MeshStandardMaterial
type Ctx = CanvasRenderingContext2D
function dice(seed: number) {
  let x = (seed | 0) ^ 0x71cf453
  return () => (x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 4294967296
}
export const grade = (n: number) => Math.max(0, Math.min(3, n | 0))

// Bounded texture lifetime when cycling through a large inventory. Share
// textures between every panel of one finish, independent of weapon model.
export class PaintCache {
  private items = new Map<string, Paint>()
  constructor(private capacity: number) {}
  get(key: string, create: () => Paint) {
    const existing = this.items.get(key)
    if (existing) {
      this.items.delete(key)
      this.items.set(key, existing)
      return existing
    }
    if (this.items.size >= this.capacity) {
      const [old, mat] = this.items.entries().next().value!
      this.items.delete(old)
      mat.map?.dispose()
      mat.roughnessMap?.dispose()
      mat.dispose()
    }
    const result = create()
    this.items.set(key, result)
    return result
  }
}

// Draw a wrapped 512² print. Primitives crossing tile borders are repeated
// with the same random choices so longitudinal model UVs share a seam.
export function print(ctx: Ctx, id: number, seed: number) {
  const [base, panel, accent, lace, trim] = swatches[id - 1]
  const rnd = dice(seed + id * 517)
  const poly = (color: string, d: string, width = 0) => {
    const path = new Path2D(d)
    if (width) {
      ctx.lineWidth = width
      ctx.strokeStyle = color
      ctx.stroke(path)
    } else {
      ctx.fillStyle = color
      ctx.fill(path)
    }
  }
  const box = (color: string, x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = color
    ctx.fillRect(x, y, w, h)
  }
  function wrap(x: number, y: number, r: number, paint: () => void) {
    x = (x + 1024) % 512
    y = (y + 1024) % 512
    for (let u = x > 512 - r ? -512 : 0; u <= (x < r ? 512 : 0); u += 512)
      for (let v = y > 512 - r ? -512 : 0; v <= (y < r ? 512 : 0); v += 512) {
        ctx.save()
        ctx.translate(x + u, y + v)
        paint()
        ctx.restore()
      }
  }
  const ox = rnd() * 512,
    oy = rnd() * 512
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, 512, 512)
  ctx.clip()
  box(base, 0, 0, 512, 512)
  switch (id) {
    case 1: // Mosaic of copper tiles interrupted by streaking embers.
      for (let y = 0; y < 8; y++)
        for (let x = 0; x < 8; x++) {
          const ink = rnd() > 0.45 ? trim : panel
          wrap(ox + x * 64 + y * 32, oy + y * 64, 46, () => {
            poly(ink, 'M-29 -19L0 -39L29 -19V19L0 39L-29 19Z')
            poly(base, 'M-25 -15L0 -33L25 -15V15L0 33L-25 15Z')
            poly(ink, 'M-20 -5L0 -24L20 -5L0 12Z')
          })
        }
      for (let i = 0; i < 16; i++)
        wrap(rnd() * 512, rnd() * 512, 154, () => {
          poly(panel, 'M-152 55L40 -31L13 -4L103 -35L9 19L25 0Z')
          poly(accent, 'M-126 44L45 -36L19 -12L112 -42L-8 10L10 -8Z')
          poly(lace, 'M-61 22L29 -23L-1 -4Z')
        })
      break
    case 2: // Angular ice facets with short registration ticks.
      for (let y = 0; y < 8; y++)
        for (let x = 0; x < 8; x++) {
          const a = ~~(rnd() * 4),
            b = rnd() > 0.45 ? trim : panel
          wrap(ox + 64 * x, oy + 64 * y, 49, () => {
            ctx.rotate((a * Math.PI) / 2)
            poly(panel, 'M-33 -33H33V33Z')
            poly(b, 'M-33 -33L33 33H-33Z')
            poly(accent, 'M-33 33L25 -14L-33 4Z')
            poly(base, 'M-33 33L7 7L33 33Z')
            for (let j = 0; j < 5; j++) box(base, -26 + 6 * j, -27, 3, 7)
          })
        }
      break
    case 3: // Misregistered halftone starbursts and scanline blocks.
      for (let j = 0; j < 210; j++) {
        const w = 8 + rnd() * 112,
          h = 1 + rnd() * 24,
          ink = j % 11 === 0 ? accent : j % 3 === 0 ? panel : trim
        wrap(rnd() * 512, rnd() * 512, 130, () => box(ink, -w / 2, -h / 2, w, h))
      }
      for (let j = 0; j < 14; j++)
        wrap(rnd() * 512, rnd() * 512, 92, () => {
          ctx.rotate(-0.22)
          for (let i = 0; i < 6; i++)
            for (let k = 0; k < 5; k++) box(accent, i * 11 - 56, k * 11 - 44, 5 - k * 0.6, 5 - k * 0.6)
          const star = 'M0 -64L10 -11L63 -17L19 4L29 48L-4 15L-51 45L-17 1L-58 -28L-10 -14Z'
          poly(accent, star)
          ctx.translate(7, 4)
          poly(panel, star)
          ctx.scale(0.5, 0.5)
          poly(lace, star)
        })
      break
    case 4: // A broken yellow solar disc over hard diagonal fault lines.
      for (let j = 0; j < 8; j++)
        wrap(ox + 64 * j, oy + j * 128, 209, () => {
          ctx.rotate(-0.63)
          box(trim, -140, -53, 280, 106)
          box(panel, -140, -48, 280, 75)
          box(accent, -140, -34, 280, 53)
          for (let i = 0; i < 12; i++) box(base, -140 + i * 12, -30, 5, 16)
          box(base, -20, -3, 130, 7)
          box(lace, 53, 11, 58, 4)
        })
      for (let j = 0; j < 5; j++)
        wrap(rnd() * 512, rnd() * 512, 110, () => {
          for (let i = 0; i < 24; i++) {
            ctx.rotate(Math.PI / 12)
            box(accent, -2, 38, 4, i % 3 ? 24 : 56)
          }
          poly(base, 'M-49 0A49 49 0 1 0 49 0A49 49 0 1 0 -49 0')
          poly(accent, 'M-37 0A37 37 0 1 0 37 0A37 37 0 1 0 -37 0')
          poly(base, 'M-51 0L38 -23L15 -2L63 -8L-14 23L-2 7Z')
        })
      break
    case 5: // Pulse traces and circuit pads.
      box(panel, 0, 0, 512, 512)
      for (let j = 0; j < 32; j++) {
        const h = rnd() * 512,
          ink = j % 7 === 0 ? lace : j % 3 ? base : accent
        wrap(rnd() * 512, h, 192, () => {
          const d = 'M-158 22H-67L-32 -13H7L39 -45H110L143 -12H167'
          poly(trim, d, 17)
          poly(ink, d, 8)
          box(ink, -169, 12, 19, 19)
          box(base, -163, 18, 7, 7)
          box(ink, 157, -22, 19, 19)
          box(base, 163, -16, 7, 7)
        })
      }
      for (let y = 0; y < 3; y++)
        wrap(ox + y * 190, oy + y * 176, 146, () => {
          const d = 'M-131 2H-41L-24 -23L-4 35L19 -70L39 16L51 0H134'
          poly(panel, d, 29)
          poly(accent, d, 19)
          poly(lace, d, 9)
        })
      break
    case 6: // Layered nocturnal waves, gilt crests and a star field.
      for (let y = 0; y < 8; y++) {
        const x0 = ox + 80 * y
        for (let x = 0; x < 3; x++)
          wrap(x0 + (x * 512) / 3, oy + y * 64, 142, () => {
            for (let j = 0; j < 7; j++) {
              ctx.translate(0, 7)
              poly(
                j === 0 ? accent : j === 1 ? lace : j % 2 ? panel : trim,
                'M-90 14Q-37 -56 10 -9T91 -25',
                j === 0 ? 8 : 3,
              )
            }
          })
      }
      for (let i = 0; i < 140; i++)
        wrap(rnd() * 512, rnd() * 512, 25, () => {
          if (i % 7) box(lace, -1, -1, 3, 3)
          else {
            poly(accent, 'M0 -24L5 -5L19 0L5 5L0 24L-5 5L-19 0L-5 -5Z')
            box(lace, -2, -4, 4, 8)
          }
        })
  }
  ctx.restore()
}

// Chips expose a metal undercoat on guns and dull textile on the glove.
// Levels use nested damage marks, so comparing one seed across four grades
// keeps its print aligned and adds wear instead of shuffling the pattern.
export function abrade(ctx: Ctx, level: number, seed: number, cloth = false) {
  const wear = grade(level)
  if (!wear) return
  const w = ctx.canvas.width,
    h = ctx.canvas.height
  const rnd = dice(seed ^ 0x3139)
  ctx.save()
  ctx.globalAlpha = [0, 0.09, 0.22, 0.39][wear]
  ctx.fillStyle = cloth ? '#867967' : '#767778'
  ctx.fillRect(0, 0, w, h)
  for (let j = 0; j < ([0, 31, 92, 177][wear] * w) / 512; j++) {
    const x = rnd() * w,
      y = rnd() * h
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(-0.7 + rnd() * 2)
    const span = rnd() ** 2 * 33 + 4
    for (let i = 0; i < 29; i++) {
      const dx = (rnd() - 0.5) * span,
        dy = (rnd() - 0.5) * (2 + span * 0.42)
      const l = 1 + rnd() * 9,
        b = 0.5 + rnd() * 3.8
      ctx.globalAlpha = 0.32 + rnd() * 0.56
      ctx.fillStyle = cloth ? '#302d2e' : '#1b1b20'
      ctx.fillRect(dx, dy, l, b + 1.3)
      ctx.fillStyle = cloth ? '#a19381' : '#98a0ab'
      ctx.fillRect(dx, dy, l, b)
    }
    ctx.globalAlpha = 0.58
    ctx.fillStyle = cloth ? '#e7dfcf' : '#e6eaf3'
    ctx.fillRect(-span, 0, span * 1.6, 0.7)
    ctx.restore()
  }
  ctx.restore()
}

// Preview browsing cannot evict a live match's active GPU material.
const live = new PaintCache(3),
  viewer = new PaintCache(2)
export function coating(original: Paint, skin: number, level: number, seed: number, preview = false) {
  const id = swatches[skin - 1] ? skin : 0,
    wear = grade(level)
  if (!id && !wear && !seed) return original
  const key = [id, wear, seed | 0].join('/')
  return (preview ? viewer : live).get(key, () => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 512
    const ctx = canvas.getContext('2d')!
    if (id) print(ctx, id, seed | 0)
    else {
      const random = dice(seed)
      const x = Math.floor(random() * 512),
        y = Math.floor(random() * 512)
      for (let i = 0; i <= 1; i++)
        for (let j = 0; j <= 1; j++)
          ctx.drawImage(original.map!.image as HTMLCanvasElement, x - i * 512, y - j * 512, 512, 512)
    }
    // Bake a two-lobe paint mask once. Accent ink has a tougher clear coat.
    // Exposed substrate gets a separate reflection response from abraded ink.
    const under = ctx.getImageData(0, 0, 512, 512)
    abrade(ctx, wear, seed)
    const result = ctx.getImageData(0, 0, 512, 512)
    const mask = new Uint8Array(512 * 512 * 4)
    const baseMetal = [0.44, 0.69, 0.17, 0.22, 0.59, 0.34, 0.78][id]
    const satin = [0.35, 0.34, 0.48, 0.38, 0.28, 0.36, 0.26][id]
    const ink = new T.Color(swatches[id - 1]?.[2] ?? '#ffffff').convertLinearToSRGB()
    for (let j = 0; j < mask.length; j += 4) {
      const u = under.data,
        v = result.data
      const contrast =
        Math.abs(u[j] - ink.r * 255) + Math.abs(u[j + 1] - ink.g * 255) + Math.abs(u[j + 2] - ink.b * 255)
      const resist = Math.max(0, 1 - contrast / 95)
      let delta = 0
      for (let k = j; k < j + 3; k++) {
        v[k] += resist * (u[k] - v[k]) * 0.66
        delta += Math.abs(u[k] - v[k])
      }
      const chip = Math.min(1, Math.max(0, (delta - 70) / 150))
      const rough = satin + wear * 0.092 - resist * 0.1
      mask[j] = 255
      mask[j + 1] = Math.round(255 * (rough + chip * (0.49 - rough)))
      mask[j + 2] = Math.round(255 * (baseMetal + chip * (0.89 - baseMetal)))
      mask[j + 3] = 255
    }
    ctx.putImageData(result, 0, 0)
    const response = new T.DataTexture(mask, 512, 512)
    response.flipY = true
    response.magFilter = T.LinearFilter
    response.minFilter = T.LinearMipmapLinearFilter
    response.generateMipmaps = true
    response.needsUpdate = true
    const map = new T.CanvasTexture(canvas)
    map.colorSpace = T.SRGBColorSpace
    map.wrapS = map.wrapT = T.RepeatWrapping
    map.anisotropy = 4
    // UVs on all paintable parts share a world-size projection. Transform
    // the albedo and its linear data in lockstep, including in the locker.
    const random = dice(seed ^ 0x51bf23)
    const scale = [1, 0.91, 1.17, 0.85, 0.97, 1.06, 0.82][id]
    const angle = (random() - 0.5) * [0, 0.42, 0.1, 0.72, 0.32, 0.16, 0.24][id]
    for (const t of [map, response]) {
      t.wrapS = t.wrapT = T.RepeatWrapping
      t.center.set(0.5, 0.5)
      t.rotation = angle
      t.repeat.setScalar(scale)
    }
    const paint = new T.MeshStandardMaterial({
      map,
      metalness: 1,
      metalnessMap: response,
      roughness: 1,
      roughnessMap: response,
      emissiveMap: map,
      emissive: 0xffffff,
      emissiveIntensity: (id ? 0.12 : 0.56) * (1 - wear * 0.21),
    })
    paint.userData.coating = true
    return paint
  })
}
