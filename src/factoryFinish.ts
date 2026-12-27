import * as T from 'three'

// A small, fixed set of wrapped factory finishes shared across first-person
// meshes and the locker. Inventory paints can replace these without mutation.
const inks = [
  ['#192430', '#32404c', '#4a6171', '#d57636', '#ffd496'],
  ['#111e28', '#1e3542', '#3b5767', '#2596ac', '#c8f8ed'],
  ['#252321', '#433d37', '#65594a', '#c3a672', '#ffeccb'],
  ['#151c22', '#293238', '#46565a', '#bb4436', '#ffceb6'],
]
const atlas = new Map<number, T.CanvasTexture>()
const stock = new Map<number, T.MeshStandardMaterial>()

function enamel(id: number) {
  if (atlas.has(id)) return atlas.get(id)!
  const canvas = document.createElement('canvas')
  const size = 768
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  const [dark, base, panel, accent, edge] = inks[id]
  let seed = 12317 + id * 79
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  ctx.fillStyle = base
  ctx.fillRect(0, 0, size, size)
  // Slivers of hard-edged camo wrap on both axes.
  for (let i = 0; i < 120; i++) {
    const x = size * random(),
      y = size * random()
    const length = 44 + 260 * random(),
      h = 5 + 68 * random()
    ctx.fillStyle = random() > 0.5 ? panel : dark
    ctx.globalAlpha = 0.16 + random() * 0.65
    for (const u of [-size, 0, size])
      for (const v of [-size, 0, size]) {
        ctx.beginPath()
        ctx.moveTo(x + u, y + v)
        ctx.lineTo(x + u + length, y + v - h)
        ctx.lineTo(x + u + length - h, y + v)
        ctx.lineTo(x + u - h, y + v + h * 0.3)
        ctx.fill()
      }
  }
  ctx.globalAlpha = 1
  // Indexed safety stripe, keyline, and etched registration marks.
  ctx.save()
  ctx.transform(1, 0, -1, 1, 0, 0)
  for (let i = 0; i < 2; i++) {
    const x = size * i + 262 + id * 29
    ctx.fillStyle = dark
    ctx.fillRect(x - 14, 0, 125, size)
    ctx.fillStyle = accent
    ctx.fillRect(x, 0, 55, size)
    ctx.fillRect(x + 69, 0, 8, size)
    ctx.fillStyle = edge
    ctx.fillRect(x, 0, 3, size)
    for (let j = 0; j < size; j += 12) ctx.fillRect(x + 87, j, j % 48 ? 7 : 16, 2)
    ctx.fillStyle = panel
    ctx.fillRect(x + 125, 0, 3, size)
    ctx.fillRect(x + 133, 0, 2, size)
  }
  ctx.restore()
  for (let i = 0; i < 2; i++)
    for (let j = 0; j < 4; j++) {
      const x = 66 + i * 384,
        y = 64 + j * 192
      ctx.fillStyle = dark
      ctx.fillRect(x - 6, y - 5, 122, 26)
      ctx.fillStyle = edge
      ctx.font = 'bold 15px monospace'
      ctx.fillText('AZ / 0' + (id + 1), x, y + 14)
      for (let k = 0; k < 14; k++) ctx.fillRect(x + 72 + k * 3, y, k % 3 ? 1 : 2, 16)
    }
  const image = ctx.getImageData(0, 0, size, size)
  const bytes = image.data
  for (let y = 0; y < size; y++) {
    const brush = (random() - 0.5) * 7
    for (let x = 0; x < size; x++) {
      const k = 4 * (y * size + x)
      const grain = brush + (random() - 0.5) * 16 + (random() > 0.998 ? 68 : 0)
      for (let j = 0; j < 3; j++) bytes[k + j] += grain
    }
  }
  ctx.putImageData(image, 0, 0)
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.anisotropy = 4
  atlas.set(id, tex)
  return tex
}

export function factoryFinish(base: T.MeshStandardMaterial, key: string) {
  let hash = 0
  for (const c of key) hash = (hash * 31 + c.charCodeAt(0)) >>> 0
  // Keep the heavy sidearm in the warm alloy family.
  const id = key === 'pist_deagle' ? 2 : hash % inks.length
  const index = id + (base.vertexColors ? inks.length : 0)
  if (stock.has(index)) return stock.get(index)!
  const mat = base.clone()
  mat.color.set(0xffffff)
  mat.map = enamel(id)
  mat.roughness = 0.55
  mat.metalness = 0.48
  stock.set(index, mat)
  return mat
}
