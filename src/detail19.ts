import * as T from 'three'
import hi0 from '../assets/detail19/rif_ak474096.webp'
import lo0 from '../assets/detail19/rif_ak471024.webp'
import uv0 from '../assets/detail19/rif_ak47.json'
import hi1 from '../assets/detail19/rif_m4a14096.webp'
import lo1 from '../assets/detail19/rif_m4a11024.webp'
import uv1 from '../assets/detail19/rif_m4a1.json'
import hi2 from '../assets/detail19/rif_m4a1_s4096.webp'
import lo2 from '../assets/detail19/rif_m4a1_s1024.webp'
import uv2 from '../assets/detail19/rif_m4a1_s.json'
import hi3 from '../assets/detail19/pist_glock184096.webp'
import lo3 from '../assets/detail19/pist_glock181024.webp'
import uv3 from '../assets/detail19/pist_glock18.json'
import hi4 from '../assets/detail19/pist_2234096.webp'
import lo4 from '../assets/detail19/pist_2231024.webp'
import uv4 from '../assets/detail19/pist_223.json'
const layouts: Record<string, { kit?: number; uv: string[]; low: string; high: string }> = {
  rif_ak47: { kit: 3, uv: uv0, low: lo0, high: hi0 },
  rif_m4a1: { kit: 104, uv: uv1, low: lo1, high: hi1 },
  rif_m4a1_s: { kit: 21, uv: uv2, low: lo2, high: hi2 },
  pist_glock18: { kit: 8, uv: uv3, low: lo3, high: hi3 },
  pist_223: { kit: undefined, uv: uv4, low: lo4, high: hi4 },
}
// UV0 stays intact for finishes, original normal maps and seeded wear.
// The second UV set uses triangle corners because atlas seams split vertices.
const prepared = new WeakSet<T.Object3D>()
const fallback = new WeakMap<T.Material, T.MeshStandardMaterial>()
type Entry = {
  texture: T.Texture
  materials: Map<T.MeshStandardMaterial, T.MeshStandardMaterial>
  ready: boolean
}
const low = new Map<string, Entry>()
// Keep one factory atlas per equipped slot, including in-flight decodes.
// A knife inspection must not evict either gun.
const high = new Map<string, Entry>()
let revision = 0
let previous: T.Object3D | undefined,
  previousRevision = -1,
  previousLean = false
function load(url: string, done?: () => void) {
  const texture = new T.TextureLoader().load(
    url,
    () => {
      entry.ready = true
      done?.()
      revision++
    },
    undefined,
    () => {
      texture.dispose()
      entry.ready = false
    },
  )
  texture.channel = 1
  texture.flipY = false
  texture.anisotropy = 4
  const entry: Entry = { texture, materials: new Map(), ready: false }
  return entry
}
function release(id: string, entry: Entry) {
  high.delete(id)
  for (const m of entry.materials.values()) m.dispose()
  entry.materials.clear()
  entry.texture.dispose()
  entry.texture.image = null
}
export function resetDetail() {
  previous = undefined
  for (const [id,entry] of high) release(id,entry)
}
function requestDetail(id: string, upload?: (texture:T.Texture)=>void) {
  const current = high.get(id)
  if (current) {
    if (current.ready) upload?.(current.texture)
    return current
  }
  const pistol = id.startsWith('pist_')
  for (const [key,entry] of high)
    if (key.startsWith('pist_') === pistol) release(key,entry)
  const next = load(layouts[id].high, () => {
    if (high.get(id) !== next) {
      next.texture.dispose()
      next.texture.image = null
    } else upload?.(next.texture)
  })
  high.set(id,next)
  return next
}
export function warmDetail(id:string, kit:number|undefined, upload:(texture:T.Texture)=>void) {
  if (layouts[id] && layouts[id].kit === kit) requestDetail(id,upload)
}
export function detail(model: T.Object3D, lean: boolean) {
  if (previous === model && previousLean === lean && previousRevision === revision) return
  previous = model
  previousLean = lean
  previousRevision = revision
  const id = model.userData.factory,
    layout = layouts[id]
  if (lean && high.size) resetDetail()
  if (!layout || layout.kit !== model.userData.kit) return
  const parts: T.Mesh[] = []
  model.traverse((p) => {
    if (p instanceof T.Mesh && !p.userData.art && !p.userData.pulse) parts.push(p)
  })
  if (parts.length !== layout.uv.length) return
  if (!prepared.has(model)) {
    const bytes = layout.uv.map((encoded) => atob(encoded))
    if (
      parts.some(
        ({ geometry: g }, i) => bytes[i].length !== 4 * (g.index?.count ?? g.attributes.position.count),
      )
    )
      return
    parts.forEach((part, i) => {
      const old = part.geometry
      const geometry = old.index ? old.toNonIndexed() : old
      const data = Uint8Array.from(bytes[i], (c) => c.charCodeAt(0))
      geometry.setAttribute('uv1', new T.BufferAttribute(new Uint16Array(data.buffer), 2, true))
      part.geometry = geometry
    })
    prepared.add(model)
  }
  const factory = model.userData.factoryPaint as T.MeshStandardMaterial
  if (!factory) {
    for (const part of parts)
      if (!Array.isArray(part.material)) {
        const base = fallback.get(part.material)
        if (base) part.material = base
      }
    return
  }
  if (!low.has(id)) low.set(id, load(layout.low))
  const full = lean ? undefined : requestDetail(id)
  const entry = full?.ready ? full : low.get(id)!
  for (const part of parts) {
    if (!(part.material instanceof T.MeshStandardMaterial)) continue
    const original = fallback.get(part.material) ?? part.material
    if (original !== factory && !part.userData.detailTrim) continue
    if (!entry.ready) {
      part.material = original
      continue
    }
    let mat = entry.materials.get(original)
    if (!mat) {
      mat = original.clone() as T.MeshStandardMaterial
      mat.roughnessMap = mat.metalnessMap = entry.texture
      if (mat.aoMap) mat.aoMap = entry.texture
      mat.roughness = 1
      mat.metalness = 1
      entry.materials.set(original, mat)
      fallback.set(mat, original)
    }
    part.material = mat
  }
}
export function changedPaint(model: T.Object3D) {
  if (previous === model) previous = undefined
}
