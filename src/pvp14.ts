import * as T from 'three'
import { atmosphere } from './arena.ts'
import { fitSun } from './surface.ts'
import data from './pvp14Data.json' with { type: 'json' }
import layout from './pvp14Cover.json' with { type: 'json' }

// Shuriken Studio PvP Battle Maps. Bake only game-specific geometry and
// expand the selected environment once, without a runtime GLTF loader.
export function buildPvp(world: T.Scene, index: number) {
  const [count, encoded] = data[index] as [number, string]
  const raw = atob(encoded)
  const bytes = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
  const view = new DataView(bytes.buffer)
  const size = (raw.length - count * 9) / 2
  const positions = new Float32Array(size * 3)
  const colors = new Uint8Array(size * 3)
  for (let i = 0; i < size; i++) {
    const p = view.getUint16(count * 9 + 2 * i, true) * 9
    for (let k = 0; k < 3; k++) {
      positions[i * 3 + k] = view.getInt16(p + 2 * k, true) * 0.001
      colors[i * 3 + k] = view.getUint8(p + 6 + k)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.BufferAttribute(positions, 3))
  geo.setAttribute('color', new T.BufferAttribute(colors, 3, true))
  geo.computeVertexNormals()
  geo.computeBoundingBox()
  const mesh = new T.Mesh(
    geo,
    new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.9 }),
  )
  mesh.castShadow = mesh.receiveShadow = true
  world.add(mesh)
  let seed = 230 + index
  atmosphere(world, () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296, false, true)
  const sun = world.children.find((o) => o instanceof T.DirectionalLight)!
  const { w, d } = layout[index]
  fitSun(sun, w, d, Math.max(10, geo.boundingBox!.max.y), 1920, 1.3, Math.min(0,geo.boundingBox!.min.y))
  if (index === 2) sun.color.set(0xeaf7ff)
  if (index === 3) sun.color.set(0xffdeb2)
}
