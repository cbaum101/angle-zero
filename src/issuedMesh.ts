import { meshData } from '../assets/firearms'
import * as T from 'three'
const cache = new Map<string, { geometry: T.BufferGeometry; mag: boolean }[]>()
export function parts(id: string) {
  const found = cache.get(id)
  if (found) return found
  const list = (meshData[id]??[]).map(([count, mag, data]) => {
    const binary = atob(data)
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0))
    const src = new DataView(bytes.buffer)
    const position = new Float32Array(count * 3)
    const normal = new Float32Array(count * 3)
    const uv = new Float32Array(count * 2)
    for (let i = 0; i < count; i++) {
      const j = i * 9
      for (let d = 0; d < 3; d++) {
        position[i * 3 + d] = src.getInt16(j + 2 * d, true) * 0.0001
        normal[i * 3 + d] = src.getInt8(j + 6 + d) / 127
      }
      uv[i * 2] = 0.5 + position[3 * i] * 2.75 + 0.12 * position[3 * i + 2]
      uv[i * 2 + 1] = 0.5 + position[3 * i + 1] * 3 + position[3 * i + 2] * 1.3
    }
    const indices = new Uint16Array((bytes.length - count * 9) / 2)
    for (let i = 0; i < indices.length; i++) indices[i] = src.getUint16(count * 9 + i * 2, true)
    // Bake a subtle crevice tint into the unpainted base once. Dot each edge
    // with the source normal to identify locally recessed vertices. Keep the
    // silhouette, skin maps, mesh positions and animation anchors unchanged.
    const shade = new Float32Array(count),
      weight = new Uint16Array(count)
    for (let i = 0; i < indices.length; i += 3)
      for (let j = 0; j < 3; j++) {
        const a = indices[i + j],
          b = indices[i + ((j + 1) % 3)]
        const dx = position[3 * b] - position[3 * a],
          dy = position[3 * b + 1] - position[3 * a + 1],
          dz = position[3 * b + 2] - position[3 * a + 2]
        const len = Math.sqrt(dx * dx + dy * dy + dz * dz)
        if (len < 0.0001) continue
        const bend = (dx * normal[3 * a] + dy * normal[3 * a + 1] + dz * normal[3 * a + 2]) / len
        shade[a] += Math.max(-0.32, Math.min(0.55, bend))
        weight[a]++
      }
    const tones = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      const amount = 1 - (0.72 * shade[i]) / Math.max(1, weight[i])
      tones[3 * i] = tones[3 * i + 1] = tones[3 * i + 2] = amount
    }
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('color', new T.BufferAttribute(tones, 3))
    geometry.setAttribute('position', new T.BufferAttribute(position, 3))
    geometry.setAttribute('normal', new T.BufferAttribute(normal, 3))
    geometry.setAttribute('uv', new T.BufferAttribute(uv, 2))
    geometry.setIndex(new T.BufferAttribute(indices, 1))
    geometry.computeBoundingBox()
    return { geometry, mag }
  })
  cache.set(id, list)
  return list
}

// Rasterize the actual mesh silhouette once per model, on first category visit.
const icons = new Map<string, string>()
export function silhouette(id: string) {
  const cached = icons.get(id)
  if (cached) return cached
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 88
  const ctx = c.getContext('2d')!
  if(!parts(id).length){
 ctx.fillStyle='#b9d5e8'
 ctx.font='bold 30px sans-serif'
 ctx.fillText(id.split('_').pop()!.toUpperCase(),12,58,230)
 return c.toDataURL()
 }
 const bounds = new T.Box3()
  for (const { geometry: g } of parts(id)) bounds.union(g.boundingBox!)
  const ratio = Math.min(248 / (bounds.max.x - bounds.min.x), 82 / (bounds.max.y - bounds.min.y))
  const center = bounds.getCenter(new T.Vector3())
  ctx.translate(128, 44)
  ctx.scale(ratio, -ratio)
  ctx.translate(-center.x, -center.y)
  ctx.fillStyle = '#b9d5e8'
  ctx.lineWidth = 0.8 / ratio
  ctx.strokeStyle = '#b9d5e8'
  for (const { geometry: g } of parts(id)) {
    const p = g.getAttribute('position'),
      idx = g.getIndex()!
    for (let i = 0; i < idx.count; i += 3) {
      const a = idx.getX(i),
        b = idx.getX(i + 1),
        d = idx.getX(i + 2)
      if ((p.getX(b) - p.getX(a)) * (p.getY(d) - p.getY(a)) < (p.getX(d) - p.getX(a)) * (p.getY(b) - p.getY(a)))
        continue
      ctx.beginPath()
      ctx.moveTo(p.getX(a), p.getY(a))
      ctx.lineTo(p.getX(b), p.getY(b))
      ctx.lineTo(p.getX(d), p.getY(d))
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
    }
  }
  const url = c.toDataURL()
  icons.set(id, url)
  return url
}
