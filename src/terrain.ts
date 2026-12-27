import snow from './snow15.json' with { type: 'json' }

// Layered solids are separate from the single-height cover used for crates and props.
// Coordinates are the GLB's transformed world metres (tools/map14.py).
type Slab = { l: number; b: number; n: number; r: number; t: number; s: number }
const stride = 56
const key = (x: number, z: number) => Math.floor(x) + 28 + stride * (Math.floor(z) + 28)
const rim = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [0.707, 0.707],
  [-0.707, 0.707],
  [0.707, -0.707],
  [-0.707, -0.707],
]
function index<T>(table: T[][], entry: T, l: number, n: number, r: number, s: number) {
  for (let z = Math.floor(n); z <= s; z++)
    for (let x = Math.floor(l); x <= r; x++) (table[key(x, z)] ??= []).push(entry)
}
const faces = snow.map(([x, y, z, X, Y, Z, u, v, w]) => {
  const a = X - x,
    b = Y - y,
    c = Z - z,
    d = u - x,
    e = v - y,
    f = w - z
  const nx = b * f - c * e,
    ny = c * d - a * f,
    nz = a * e - b * d
  return {
    x,
    y,
    z,
    a,
    b,
    c,
    d,
    e,
    f,
    nx,
    ny,
    nz,
    l: Math.min(x, X, u),
    r: Math.max(x, X, u),
    n: Math.min(z, Z, w),
    s: Math.max(z, Z, w),
  }
})
const snowGrid: (typeof faces)[] = []
for (const f of faces) if (f.ny > 1e-8) index(snowGrid, f, f.l, f.n, f.r, f.s)
const empty: never[] = []
function bank(x: number, z: number) {
  for (const p of snowGrid[key(x, z)] ?? empty) {
    const dx = x - p.x,
      dz = z - p.z
    const u = p.d * dz - p.f * dx,
      v = p.c * dx - p.a * dz
    if (u >= -1e-7 && v >= -1e-7 && u + v <= p.ny + 1e-7) return p.y + (p.b * u + p.e * v) / p.ny
  }
  return 0.02
}
class Terrain {
  base = 0
  snow = false
  solids: Slab[] = []
  grid: Slab[][] = []
  add(l: number, b: number, n: number, r: number, t: number, s: number) {
    const slab = { l, b, n, r, t, s }
    this.solids.push(slab)
    index(this.grid, slab, l - 1, n - 1, r + 1, s + 1)
  }
  ground(x: number, z: number, r: number) {
    if (!this.snow) return this.base
    if (Math.abs(x) > 15.3 + r || Math.abs(z) < 4.7 - r || Math.abs(z) > 14.9 + r) return 0.02
    let h = bank(x, z)
    if (r > 0 && h < 0.01999) for (const dir of rim) h = Math.max(h, bank(x + r * dir[0], z + r * dir[1]))
    return h
  }
  floor(x: number, z: number, y: number, r = 0) {
    let h = this.ground(x, z, r)
    if (h > y + 0.0001) h = -Infinity
    for (const p of r > 1 ? this.solids : (this.grid[key(x, z)] ?? empty))
      if (p.t > h && p.t <= y + 0.0001 && x > p.l - r && x < p.r + r && z > p.n - r && z < p.s + r) h = p.t
    return h
  }
  ceiling(x: number, z: number, y: number, r = 0) {
    let h = Infinity
    for (const p of r > 1 ? this.solids : (this.grid[key(x, z)] ?? empty))
      if (p.b < h && p.b > y + 0.0001 && x > p.l - r && x < p.r + r && z > p.n - r && z < p.s + r) h = p.b
    return h
  }
  blocked(x: number, z: number, y: number, r = 0.33, height = 1.78) {
    if (this.ground(x, z, r) > y + 0.001) return true
    for (const p of r > 1 ? this.solids : (this.grid[key(x, z)] ?? empty))
      if (
        p.t > y + 0.001 &&
        p.b < y + height - 0.001 &&
        x > p.l - r &&
        x < p.r + r &&
        z > p.n - r &&
        z < p.s + r
      )
        return true
    return false
  }
  cover(x: number, y: number, z: number, dx: number, dy: number, dz: number, margin = 0) {
    let hit = !this.snow && dy < 0 ? (this.base - y) / dy : Infinity
    const ix = 1 / (dx || 1e-11),
      iy = 1 / (dy || 1e-11),
      iz = 1 / (dz || 1e-11)
    for (const p of this.solids) {
      if ((dy >= 0 && y > p.t) || (dy <= 0 && y < p.b)) continue
      const a = ((dx < 0 ? p.r + margin : p.l - margin) - x) * ix,
        b = ((dx < 0 ? p.l - margin : p.r + margin) - x) * ix
      const c = ((dz < 0 ? p.s + margin : p.n - margin) - z) * iz,
        d = ((dz < 0 ? p.n - margin : p.s + margin) - z) * iz
      const enter = Math.max(0, a, c, ((dy < 0 ? p.t : p.b) - y) * iy)
      if (enter < hit && enter <= Math.min(b, d, ((dy < 0 ? p.b : p.t) - y) * iy)) hit = enter
    }
    if (this.snow && (y <= 0.02 || dy < 0))
      for (const p of faces) {
        const det = dx * p.nx + dy * p.ny + dz * p.nz
        if (Math.abs(det) < 1e-9) continue
        const t = ((p.x - x) * p.nx + (p.y - y) * p.ny + (p.z - z) * p.nz) / det
        if (t < 0 || t >= hit) continue
        const X = x + t * dx - p.x,
          Y = y + t * dy - p.y,
          Z = z + t * dz - p.z
        // Barycentrics projected onto a stable axis of each wall or ramp.
        const u =
          Math.abs(p.ny) > 1e-8
            ? (p.d * Z - p.f * X) / p.ny
            : Math.abs(p.nx) > 1e-8
              ? (Y * p.f - Z * p.e) / p.nx
              : (X * p.e - Y * p.d) / p.nz
        const v =
          Math.abs(p.ny) > 1e-8
            ? (p.c * X - p.a * Z) / p.ny
            : Math.abs(p.nx) > 1e-8
              ? (Z * p.b - Y * p.c) / p.nx
              : (Y * p.a - X * p.b) / p.nz
        if (u >= -1e-7 && v >= -1e-7 && u + v <= 1.0000001) hit = t
      }
    return hit
  }
}
export const terrains = Array.from({ length: 5 }, () => new Terrain())
const [city, jungle, winter, desert, warehouse] = terrains
winter.snow = true
city.base = -0.08
for (const x of [-19.6, 4.8]) for (const z of [-19.6, 4.8]) city.add(x, -0.12, z, x + 14.8, 0.12, z + 14.8)
city.add(5.4, 5.32, -15.4, 7.2, 5.72, -5.4)
city.add(5.49, 5.72, -14.03, 5.63, 7.1, -5.5)
for (const z of [-15.3, -5.62]) city.add(5.5, 5.72, z, 7, 7.1, z + 0.12)
city.add(12.4, 5.72, -15.6, 14.4, 7.72, -14.88)
city.add(7.68, 5.72, -14.8, 9.2, 6.92, -12.4)
city.add(8.8, 5.72, -11.2, 11.2, 6.76, -9.6)
city.add(7.6, 5.32, -15.6, 14.8, 5.72, -7.6)
city.add(14.8, 5.32, -8.8, 16.4, 5.72, -7.6)
city.add(7.2, 0.12, -7.6, 16.8, 11.32, -7.2)
city.add(16.4, 0.12, -15.6, 16.8, 11.32, -7.6)
// Clear the actual doorway apertures between the balcony, office and street.
city.add(7.2, 0.12, -16, 11.2, 11.32, -15.6)
city.add(12.8, 0.12, -16, 16.8, 11.32, -15.6)
city.add(11.2, 3.32, -16, 12.8, 11.32, -15.6)
city.add(7.2, 0.12, -15.6, 7.6, 11.32, -12.4)
city.add(7.2, 3.32, -12.4, 7.6, 11.32, -10.8)
city.add(7.2, 0.12, -10.8, 7.6, 5.72, -9.2)
city.add(7.2, 8.92, -10.8, 7.6, 11.32, -9.2)
city.add(7.2, 0.12, -9.2, 7.6, 11.32, -7.6)
for (let i = 0; i < 20; i++) {
  const x = 15.2 - i * 0.4,
    h = 0.12 + (i + 1) * 0.28
  city.add(x - 0.4, 0.12, -7, x, h, -5.4)
  city.add(x - 0.4, h, -5.53, x, h + 1.28, -5.43)
}
for (let i = 0; i < 17; i++) {
  const z = -8.8 + (i - 17) * 0.356
  city.add(14.8, 0.12, z, 16.4, 0.12 + ((i + 1) * 5.6) / 17, z + 0.356)
}
jungle.base = -0.32
jungle.add(-20, -0.8, -20, 20, 0, -2)
jungle.add(-20, -0.8, 2, 20, 0, 20)
for (let i = 0; i < 15; i++) {
  const z = 2.8 - i * 0.4
  jungle.add(
    -13.6,
    -0.6,
    z - 0.2,
    -12,
    [0.1, 0.1, -0.02, -0.07, -0.12, -0.15, -0.17, -0.18][Math.min(i, 14 - i)],
    z + 0.2,
  )
}
for (let i = 0; i < 4; i++)
  jungle.add(12.45, -0.6, 0.9 - i * 0.92, 13.15, i === 0 || i === 3 ? -0.08 : -0.01, 1.8 - i * 0.92)
for (let i = 0; i < 3; i++) {
  const width = 6 - 1.6 * i
  jungle.add(-width, -0.6, -width, width, (i + 1) * 0.8, width)
}
for (const sign of [-1, 1])
  for (let i = 0; i < 12; i++) {
    const z = sign * (7.4 - i * 0.4)
    jungle.add(-1.2, 0, z - 0.2, 1.2, (i + 1) * 0.2, z + 0.2)
  }
jungle.add(-0.6, 2.4, -0.48, 0.6, 3.04, 0.48)
jungle.add(-2.2, 5.2, -2.2, 2.2, 5.6, 2.2)
for (const k of [-1, 1]) {
  jungle.add(k * 1.3 - 0.5, 2.4, -1.8, k * 1.3 + 0.5, 5.2, 1.8)
  jungle.add(-0.8, 4.6, k * 1.6 - 0.2, 0.8, 5.2, k * 1.6 + 0.2)
  for (const side of [-1, 1])
    jungle.add(k * 3.6 - 0.32, 1.6, side * 3.6 - 0.32, k * 3.6 + 0.32, 3.2, side * 3.6 + 0.32)
}
desert.add(-3.44, 4.8, -4.4, 3.44, 5.2, 4.4)
desert.add(-2.72, 0, -3.92, 2.72, 0.1, 3.92)
for (const s of [-1, 1]) {
  for (let i = 0; i < 13; i++) {
    const x = 3.2 - i * 0.46
    desert.add(i === 12 ? -3.44 : x - 0.46, 0, s * 5.2 - 0.8, x, (i + 1) * 0.4, s * 5.2 + 0.8)
  }
  // Parapets flank the stair opening to the upper terrace.
  desert.add(-3.44, 5.2, s * 4.25 - 0.14, -3.12, 6.2, s * 4.25 + 0.14)
  desert.add(-1.84, 5.2, s * 4.25 - 0.14, 3.44, 6.2, s * 4.25 + 0.14)
  desert.add(-3.44, 5.2, s * 6.12 - 0.12, 3.2, 6.2, s * 6.12 + 0.12)
  desert.add(s * 1.8 - 0.2, 5.2, -2.4, s * 1.8 + 0.2, 8.8, 2.4)
  desert.add(-1.6, 5.2, s * 2.2 - 0.2, -0.8, 8.8, s * 2.2 + 0.2)
  desert.add(0.8, 5.2, s * 2.2 - 0.2, 1.6, 8.8, s * 2.2 + 0.2)
}
desert.add(-3.44, 5.2, -4.4, -3.12, 6.2, 4.4)
desert.add(3.12, 5.2, -4.4, 3.44, 6.2, 4.4)
desert.add(-2.2, 8.8, -2.6, 2.2, 9.12, 2.6)
warehouse.add(-3.6, 3.84, -0.6, 3.6, 4, 0.6)
for (const s of [-1, 1]) {
  const x = s * 2.86
  warehouse.add(s * 4.4 - 0.8, 3.84, -6.8, s * 4.4 + 0.8, 4, 6.8)
  warehouse.add(x - 0.74, 3.84, s * 6.4 - 0.4, x + 0.74, 4, s * 6.4 + 0.4)
  warehouse.add(-3.46, 4, s * 0.52 - 0.05, 3.46, 5.36, s * 0.52 + 0.05)
  warehouse.add(s * 3.68 - 0.07, 4, s < 0 ? -5.94 : -6.76, s * 3.68 + 0.07, 5.36, -0.56)
  warehouse.add(s * 3.68 - 0.07, 4, 0.56, s * 3.68 + 0.07, 5.36, s > 0 ? 5.94 : 6.76)
  for (let i = 0; i < 11; i++) {
    const z = s * (1.8 + i * 0.4),
      h = (i + 1) / 3
    warehouse.add(x - 0.5, h - 0.1, z - 0.2, x + 0.5, h, z + 0.2)
    for (const side of [-1, 1])
      warehouse.add(x + side * 0.55 - 0.05, h - 0.36, z - 0.2, x + side * 0.55 + 0.05, h + 1.25, z + 0.2)
  }
}

// The open shipping containers have a raised bed, two walls, a back and a roof.
for (const [x, s] of [
  [-10, 1],
  [9.6, -1],
]) {
  warehouse.add(x - 1.6, 0, s * 12.4 - 4, x + 1.6, 0.2, s * 12.4 + 4)
  warehouse.add(x - 1.6, 3.24, s * 12.4 - 4, x + 1.6, 3.44, s * 12.4 + 4)
  warehouse.add(x - 1.6, 0.2, s * 16.3 - 0.1, x + 1.6, 3.24, s * 16.3 + 0.1)
  for (const side of [-1, 1])
    warehouse.add(x + side * 1.5 - 0.1, 0.2, s * 12.4 - 4, x + side * 1.5 + 0.1, 3.24, s * 12.4 + 4)
}

// Ladder rungs are replaced by a single climb face ending flush with each deck.
// Keep the gap immediately behind every climb face open for a standing player.
city.add(5.16, 0.12, -15, 5.24, 5.72, -14.2)
city.add(-18.28, 0.12, -15.2, -18.2, 5.52, -14.4)
city.add(-18.08, 5.32, -16.2, -16.4, 5.52, -13.4)
for (const z of [-16.08, -13.52]) city.add(-18, 5.52, z - 0.07, -16.52, 6.85, z + 0.07)
city.add(-18.04, 5.52, -16.08, -17.88, 6.85, -15.32)
city.add(-18.04, 5.52, -14.28, -17.88, 6.85, -13.52)
winter.add(-4.8, 3.38, -3.6, 4.8, 4.14, 3.6)
for (const s of [-1, 1]) {
  winter.add(s * 5.02 - 0.04, 0.02, s * 2.4 - 0.36, s * 5.02 + 0.04, 4.68, s * 2.4 + 0.36)
  winter.add(s * 4.6 - 0.24, 4.14, -3.64, s * 4.6 + 0.24, 4.68, 3.64)
  winter.add(-4.36, 4.14, s * 3.4 - 0.24, 4.36, 4.68, s * 3.4 + 0.24)
  // Step down over the parapet on either side without requiring a jump back.
  winter.add(s * 4.23 - 0.14, 4.14, -3.16, s * 4.23 + 0.14, 4.4, 3.16)
}
desert.add(-6.44, 0, -0.42, -6.36, 6.24, 0.42)
desert.add(-10.2, 6, -1.8, -6.6, 6.24, 1.8)
desert.add(-10.48, 8.8, -2.08, -6.32, 8.96, 2.08)
desert.add(-10.2, 6.24, -1.8, -10.08, 7.58, 1.8)
for (const s of [-1, 1]) {
  desert.add(-10.2, 6.24, s * 1.74 - 0.06, -6.6, 7.58, s * 1.74 + 0.06)
  desert.add(-6.72, 6.24, s * 1.16 - 0.63, -6.6, 7.58, s * 1.16 + 0.63)
}
