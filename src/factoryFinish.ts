import * as T from 'three'

// A small, fixed set of wrapped factory finishes shared across first-person
// meshes and the locker. Inventory paints can replace these without mutation.
const inks = [
  ['#192430', '#41474e', '#4a6171', '#ffd496'],
  ['#111e28', '#383f43', '#3b5767', '#c8f8ed'],
  ['#252321', '#605a51', '#65594a', '#ffeccb'],
  ['#151c22', '#34393e', '#46565a', '#ffceb6'],
]
const atlas = new Map<number, T.CanvasTexture>()
const stock = new Map<number, T.MeshStandardMaterial>()

function enamel(id: number) {
  if (atlas.has(id)) return atlas.get(id)!
  const canvas = document.createElement('canvas')
  const size = 768
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  const [dark, base, panel, edge] = inks[id]
  let seed = 12317 + id * 79
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  ctx.fillStyle = base
  ctx.fillRect(0, 0, size, size)
  // Fine milling lines, worn streaks and scattered abrasions across matte blueing.
  for (let i = 0; i < 1900; i++) {
    const x = size * random(),
      y = size * random()
    ctx.strokeStyle = random() > 0.58 ? panel : dark
    ctx.globalAlpha = 0.08 + random() * 0.42
    ctx.lineWidth = 0.25 + random() * 1.25
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + 4 + 45 * random(), y + (random() - 0.5) * 6)
    ctx.stroke()
  }
  ctx.globalAlpha = 0.34
  ctx.fillStyle = edge
  ctx.font = '10px monospace'
  ctx.fillText('AZ  ' + (id + 1) + '   •   031827', 304, 332)
  ctx.globalAlpha = 1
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
  const id =
    key === 'pist_deagle'
      ? 2
      : key === 'pist_223' || key === 'rif_ak47' || key === 'snip_awp'
        ? 0
        : hash % inks.length
  const index = id + (base.vertexColors ? inks.length : 0)
  if (stock.has(index)) return stock.get(index)!
  const mat = base.clone()
  mat.color.set(0xffffff)
  mat.map = enamel(id)
  mat.roughness = 0.55
  mat.metalness = 0.62
  stock.set(index, mat)
  return mat
}
