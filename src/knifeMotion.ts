import * as T from 'three'
import source from '../assets/knife13.json'

// BURNER, FPS butterfly knife and DJMaesen, knife animated. CC BY 4.0.
// See docs/knives13.md for adaptations and tools/knife13.py for extraction.
let hardware: T.MeshStandardMaterial | undefined
const bodies: T.BufferGeometry[] = []
function bytes(data: string) {
  const raw = atob(data)
  const result = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) result[i] = raw.charCodeAt(i)
  return result.buffer
}
function part(id: number) {
  if (bodies[id]) return bodies[id]
  const [vertices, faces] = source.parts[id]
  const v = new Int16Array(bytes(vertices))
  const a = new Float32Array(v.length)
  for (let i = 0; i < v.length; i++) a[i] = v[i] / (i % 8 < 3 ? 100000 : i % 8 < 6 ? 32000 : 16000)
  const data = new T.InterleavedBuffer(a, 8)
  const shape = new T.BufferGeometry()
  shape.setAttribute('position', new T.InterleavedBufferAttribute(data, 3, 0))
  shape.setAttribute('normal', new T.InterleavedBufferAttribute(data, 3, 3))
  shape.setAttribute('uv', new T.InterleavedBufferAttribute(data, 2, 6))
  shape.setIndex(new T.BufferAttribute(new Uint16Array(bytes(faces)), 1))
  return (bodies[id] = shape)
}
export function balisong(model: T.Group, blade: T.Group, handle: T.Group, finish: T.Material) {
  if (!hardware) {
    const map = new T.TextureLoader().load('data:image/webp;base64,' + source.texture)
    map.flipY = false
    map.colorSpace = T.SRGBColorSpace
    map.anisotropy = 4
    hardware = new T.MeshStandardMaterial({ map, metalness: 0.28, roughness: 0.34, side: T.DoubleSide })
  }
  model.userData.issued = true // clone interleaved buffers before rendering disposable previews
  model.add(new T.Mesh(part(1), hardware))
  blade.add(new T.Mesh(part(0), finish))
  handle.add(new T.Mesh(part(2), hardware))
}
function track(values: number[], t: number) {
  const u = Math.min(1, Math.max(0, t)) * (values.length - 1)
  const k = Math.min(values.length - 2, Math.floor(u))
  return values[k] + (u - k) * (values[k + 1] - values[k])
}
function pivot(node: T.Group, angle: number, x: number, y: number) {
  node.rotation.z = angle
  const c = 1 - Math.cos(angle),
    s = Math.sin(angle)
  node.position.set(c * x + s * y, c * y - s * x, 0)
}
export class KnifeMotion {
  private held = 0
  private free = 0
  private spin = 0
  private roll = 0
  reset() {
    this.held = this.free = this.spin = this.roll = 0
  }
  apply(
    model: T.Group,
    blade: T.Group,
    handle: T.Group,
    kind: number,
    time: number,
    dt: number,
    draw: number,
  ) {
    const alpha = 1 - Math.exp(-Math.max(0, dt) * 26)
    if (kind === 2) {
      // Keep the lower rail in the glove. Move blade and loose rail around their own pins.
      const t = (time - 0.1) / 0.72
      const blend = Math.min(1, Math.max(0, (0.92 - time) / 0.12))
      this.held += (track(source.held, t) * blend + 0.55 * draw - this.held) * alpha
      this.free += (track(source.free, t) * blend - 1.15 * draw - this.free) * alpha
      pivot(blade, this.held, 0, -0.00921)
      pivot(handle, this.held - this.free, 0, 0.00922)
      handle.position.x -= 0.01843 * Math.sin(this.held)
      handle.position.y += 0.01843 * (Math.cos(this.held) - 1)
      return Math.min(1, (Math.abs(this.free) + Math.abs(this.held)) * 0.35)
    }
    if (kind === 1) {
      // Unwrap the last revolution so a cancelled inspect takes the shortest route home.
      const t = Math.max(0, Math.min(1, (time - 0.14) / 0.41))
      const target = -Math.PI * 2 * t * t * (3 - 2 * t)
      const d = target - this.spin
      this.spin += Math.atan2(Math.sin(d), Math.cos(d)) * alpha
      pivot(model, this.spin, 0.146, -0.019)
      // The ring sits on the fourth finger rather than past the wrist.
      model.position.x -= 0.041
      model.position.y += 0.02
      return Math.abs(Math.sin(this.spin * 0.5))
    }
    // A slow edge reveal replaces the clip's abrupt reverse-grip jumps.
    const phase = Math.max(0, Math.min(1, (time - 0.14) / 0.72))
    const reveal = Math.sin(Math.PI * phase) ** 2
    this.roll += (reveal - this.roll) * alpha
    return this.roll
  }
}
