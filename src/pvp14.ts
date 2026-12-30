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
  // Estimate local occlusion using the imported level's own height profile.
  // Bake it into vertex colors, avoiding a screen-space AO pass each frame.
  const grid = new Float32Array(128 * 128).fill(-Infinity)
  const cell = (v: number) => Math.floor(v * 2) + 64
  for (let i = 0; i < positions.length; i += 3) {
    const x = cell(positions[i]), z = cell(positions[i + 2])
    if (x < 0 || x > 127 || z < 0 || z > 127) continue
    grid[x + z * 128] = Math.max(grid[x + z * 128], positions[i + 1])
  }
  const around = [-129, -128, -127, -1, 1, 127, 128, 129]
  for (let i = 0; i < positions.length; i += 3) {
    const x = cell(positions[i]), z = cell(positions[i + 2])
    if (x < 1 || x > 126 || z < 1 || z > 126) continue
    let occluded = 0
    for (const offset of around)
      if (grid[x + z * 128 + offset] > positions[i + 1] + 0.35) occluded++
    const shade = 1 - 0.035 * occluded
    for (let j = 0; j < 3; j++) colors[i + j] = Math.round(colors[i + j] * shade)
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
