import { kitId, kitParts } from './fieldKit'
import { meshData } from '../assets/firearms'
import * as T from 'three'
const cache = new Map<string, { geometry: T.BufferGeometry; mag: boolean; name?: string }[]>()
export function parts(id: string) {
  const kit = kitId(id)
  if (kit !== undefined) return kitParts(kit)
  const found = cache.get(id)
  if (found) return found
  const list = (meshData[id] ?? []).map(([count, mag, data]) => {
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
      const x = position[3 * i],
        y = position[3 * i + 1],
        z = position[3 * i + 2]
      const amount = 1 - (1.22 * shade[i]) / Math.max(1, weight[i])
      // Factory paint only. Stock furniture, moulded grips and the optic
      // are tinted independently, retaining the user's finish UVs.
      const wood =
        !mag &&
        id === 'rif_ak47' &&
        (x > 0.072 || (x < -0.205 && x > -0.36 && y < 0.073 && Math.abs(z) > 0.011))
      const olive = !mag && id === 'snip_awp' && y < 0.034 && x > -0.44
      const grip = !mag && y < 0 && x > -0.012 && x < 0.079
      const slide = !mag && id.startsWith('pist_') && y > 0.019 && x > -0.16
      const glass = id.startsWith('snip_') && count < 50 && !mag && y > 0.06
      const level = amount * (grip ? 0.43 : slide ? 1.48 : 1)
      tones[3 * i] = wood ? amount * 4.9 : olive ? amount * 1.36 : glass ? 0.18 : level
      tones[3 * i + 1] = wood ? amount * 1.08 : olive ? amount * 1.56 : glass ? 0.64 : level
      tones[3 * i + 2] = wood ? amount * 0.31 : olive ? amount * 0.68 : glass ? 1.4 : level
    }
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('color', new T.BufferAttribute(tones, 3))
    geometry.setAttribute('position', new T.BufferAttribute(position, 3))
    geometry.setAttribute('normal', new T.BufferAttribute(normal, 3))
    geometry.setAttribute('uv', new T.BufferAttribute(uv, 2))
    geometry.setIndex(new T.BufferAttribute(indices, 1))
    geometry.computeBoundingBox()
    return { geometry, mag, name: undefined }
  })
  cache.set(id, list)
  return list
}

// Rasterize the actual mesh silhouette once per model, on first category visit.
const icons = new Map<string, string>()
export function silhouette(id: string) {
  const iconKey = id + ':' + kitId(id)
  const cached = icons.get(iconKey)
  if (cached) return cached
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 88
  const ctx = c.getContext('2d')!
  if (!parts(id).length) {
    // Original category silhouettes for builds without imported geometry.
    const shapes: Record<string, string> = {
      pist: 'M54 9H171L181 18V28H170L188 76H154L140 44H105L98 29H54Z M111 29L116 39H138L134 29Z',
      rif: 'M6 31H49L53 18H57V28H92L103 22H171L184 30L246 36V62L193 43H170L178 65H160L151 43H135L122 78L98 71L111 43H53V38H6Z',
      snip: 'M3 40H87V34H134V26H106V13H132V16H154V12H165V26H144V34H188L249 37V62H224L191 49H174L181 67H164L156 49H139V58H118V49H87V46H3Z',
      mach: 'M3 28H54L62 21H98V15H176V24L246 34V62L196 43H168L175 69H157L150 43H139V74H85V43H54V36H3Z',
      shot: 'M4 26H139L155 32H176L248 47V69L171 43H155L166 70H149L138 43H114V48H59V42H18V34H4Z',
      smg: 'M34 27H55V17H69V24H153V19H166V29L219 34V64H209V43H159L169 71H150L140 45H107L103 79H87L90 45H55V37H34Z',
    }
    ctx.fillStyle = '#b9d5e8'
    ctx.fill(new Path2D(shapes[id.split('_')[0]]), 'evenodd')
    const url = c.toDataURL()
    icons.set(iconKey, url)
    return url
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
      if (
        (p.getX(b) - p.getX(a)) * (p.getY(d) - p.getY(a)) <
        (p.getX(d) - p.getX(a)) * (p.getY(b) - p.getY(a))
      )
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
  icons.set(iconKey, url)
  return url
}
