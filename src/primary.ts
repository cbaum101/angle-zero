import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// Game-space meshes. Keep the same grip anchors and two moving groups across all primaries.
type Paint = T.MeshStandardMaterial
const pi = Math.PI
const paint = (color: number, metalness = 0.52, roughness = 0.36, glow = 0) =>
  new T.MeshStandardMaterial({ color, metalness, roughness, emissive: color, emissiveIntensity: glow })
const rubber = paint(0x161623, 0.08, 0.71),
  dusk = paint(0x28273b),
  midnight = paint(0x171b2a, 0.68, 0.24),
  gunmetal = paint(0x535d78, 0.64, 0.29),
  silver = paint(0xb6c5dc, 0.7, 0.25),
  copper = paint(0xb77a4a, 0.65, 0.27),
  blue = paint(0x428aed, 0.42, 0.26),
  ice = paint(0x80dfff, 0.18, 0.23, 0.76),
  amber = paint(0xff8937, 0.22, 0.31, 0.6)
const glass = new Map<boolean, Paint>()
function opticGlass(warm: boolean) {
  if (glass.has(warm)) return glass.get(warm)!
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const b = c.getContext('2d')!
  const ramp = b.createRadialGradient(110, 98, 2, 132, 128, 131)
  const colors = warm
    ? ['#030409', '#0f0923', '#40103e', '#ca3b38', '#ffc976']
    : ['#020309', '#051535', '#23145a', '#214eae', '#76e1ee']
  colors.forEach((col, i) => ramp.addColorStop([0, 0.46, 0.75, 0.93, 1][i], col))
  b.fillStyle = ramp
  b.fillRect(0, 0, 256, 256)
  b.save()
  b.translate(105, 74)
  b.rotate(-0.42)
  const glint = b.createLinearGradient(0, -100, 0, 10)
  glint.addColorStop(0, '#ccf9ffc0')
  glint.addColorStop(1, '#fff0')
  b.fillStyle = glint
  b.fillRect(-180, -100, 360, 100)
  b.restore()
  b.strokeStyle = '#b0fafe55'
  b.lineWidth = 2
  b.beginPath()
  b.arc(132, 123, 107, 0.07, 1.29)
  b.stroke()
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  const glassPaint = new T.MeshStandardMaterial({
    map,
    metalness: 0.72,
    roughness: 0.14,
    emissiveMap: map,
    emissive: 0xffffff,
    emissiveIntensity: 0.5,
    envMapIntensity: 0.22,
  })
  glass.set(warm, glassPaint)
  return glassPaint
}
// Geometry is combined by surface once at model creation time.
export function augment(model: T.Group, id: number, magazine: T.Group, action: T.Group, nebula: Paint) {
  if (!id) return
  const warm = id === 2,
    sniper = id > 1
  const metal = warm ? copper : id === 1 ? blue : silver,
    light = warm ? amber : ice
  let target = model
  const batches = new Map<T.Group, Map<Paint, T.BufferGeometry[]>>()
  function put(g: T.BufferGeometry, m: Paint, x: number, y: number, z: number, roll = 0) {
    if (roll) g.rotateZ(roll)
    g.translate(x, y, z)
    if (m === nebula) {
      const p = g.attributes.position
      for (let i = 0; i < p.count; i++)
        g.attributes.uv.setXY(i, (p.getX(i) + p.getZ(i) * 0.35) * 4.7, (p.getY(i) + p.getZ(i) * 0.88) * 4.7)
    }
    if (!batches.has(target)) batches.set(target, new Map())
    const mats = batches.get(target)!
    if (!mats.has(m)) mats.set(m, [])
    mats.get(m)!.push(g.index ? g.toNonIndexed() : g)
  }
  function cub(m: Paint, x: number, y: number, z: number, w: number, h: number, d: number, r = 0, roll = 0) {
    put(r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d), m, x, y, z, roll)
  }
  function lathe(m: Paint, x: number, y: number, l: number, r: number, end = r, z = 0) {
    put(new T.CylinderGeometry(end, r, l, 24).rotateZ(pi / 2), m, x, y, z)
  }
  function side(m: Paint, coords: number[], thickness: number, z = 0, bevel = 0.001) {
    const shape = new T.Shape()
    shape.moveTo(coords[0], coords[1])
    for (let i = 2; i < coords.length; i += 2) shape.lineTo(coords[i], coords[i + 1])
    shape.closePath()
    put(
      new T.ExtrudeGeometry(shape, {
        depth: thickness,
        bevelEnabled: !!bevel,
        bevelThickness: bevel,
        bevelSize: bevel,
        bevelSegments: 1,
      }),
      m,
      0,
      0,
      z - thickness * 0.5,
    )
  }
  function stud(x: number, y: number, z: number, r = 0.0036) {
    put(new T.CylinderGeometry(r, r, 0.003, 8).rotateX(pi / 2), gunmetal, x, y, z)
    cub(midnight, x, y, z + Math.sign(z) * 0.00145, 0.001, 0.004, 0.00045, 0, -0.47)
  }
  // Shared palm contact and muzzle centreline.
  cub(rubber, 0.034, -0.054, 0, 0.049, 0.115, 0.036, 0.006, 0.21)
  cub(nebula, 0.033, -0.061, 0, 0.044, 0.086, 0.037, 0.005, 0.21)
  for (let i = 0; i < 6; i++)
    cub(rubber, 0.028 + 0.002 * i, -0.035 - 0.01 * i, 0, 0.024, 0.004, 0.039, 0.001, 0.22)
  cub(dusk, 0.044, -0.108, 0, 0.055, 0.012, 0.041, 0.002, 0.09)
  cub(midnight, -0.012, -0.035, 0, 0.051, 0.007, 0.018, 0.002)
  cub(midnight, -0.036, -0.013, 0, 0.007, 0.046, 0.018, 0.001, -0.1)
  cub(metal, -0.009, -0.012, 0, 0.008, 0.027, 0.01, 0.002, 0.32)
  cub(midnight, -0.043, 0.03, 0, 0.258, 0.084, 0.053, 0.007)
  cub(nebula, -0.047, 0.033, 0, 0.24, 0.069, 0.055, 0.006)
  cub(gunmetal, -0.032, 0.073, 0, 0.23, 0.008, 0.041)
  for (let i = 0; i < 19; i++) cub(midnight, 0.075 - i * 0.012, 0.08, 0, 0.007, 0.008, 0.04)
  cub(dusk, -0.086, -0.005, 0, 0.095, 0.034, 0.058, 0.004)
  for (const s of [-1, 1]) {
    side(metal, [-0.158, 0.067, -0.085, 0.067, -0.096, 0.055, -0.163, 0.055], 0.0018, 0.028 * s)
    for (let i = 0; i < 3; i++) cub(light, 0.037 + 0.011 * i, 0.042, s * 0.028, 0.004, 0.021, 0.002, 0, -0.42)
    cub(dusk, -0.127, 0.028, s * 0.028, 0.05, 0.017, 0.002, 0.001)
    for (const x of [0.069, 0.022, -0.142, -0.117]) stud(x, 0.028, 0.029 * s)
    side(dusk, [-0.045, 0.031, 0.013, 0.031, 0.006, 0.012, -0.05, 0.012], 0.001, 0.028 * s)
    cub(metal, -0.017, 0.022, 0.029 * s, 0.037, 0.002, 0.0007)
    for (let i = 0; i < 5; i++) cub(silver, -0.116 + i * 0.007, 0.008, 0.028 * s, 0.003, 0.004, 0.001)
    cub(gunmetal, -0.04, 0.002, 0.029 * s, 0.04, 0.003, 0.001)
    for (let i = 0; i < 3; i++) cub(dusk, 0.047 + i * 0.009, 0.014, 0.0275 * s, 0.003, 0.014, 0.002, 0, -0.49)
  }
  target = magazine
  cub(
    midnight,
    -0.087,
    sniper ? -0.042 : -0.08,
    0,
    0.068,
    sniper ? 0.075 : 0.146,
    0.046,
    0.005,
    sniper ? 0 : -0.12,
  )
  cub(nebula, -0.088, sniper ? -0.046 : -0.086, 0, 0.061, sniper ? 0.043 : 0.1, 0.047, 0.003, sniper ? 0 : -0.12)
  cub(dusk, sniper ? -0.087 : -0.096, sniper ? -0.079 : -0.155, 0, 0.076, 0.015, 0.05, 0.002, sniper ? 0 : -0.12)
  if (!sniper)
    for (let i = 0; i < 4; i++) cub(midnight, -0.105 + i * 0.012, -0.091, 0, 0.004, 0.088, 0.049, 0.001, -0.12)
  target = action
  cub(silver, -0.04, 0.046, 0, 0.084, 0.019, 0.06, 0.002)
  cub(midnight, -0.037, 0.046, 0.031, 0.044, 0.009, 0.003, 0.001)
  if (sniper) {
    lathe(gunmetal, 0.038, 0.05, 0.088, 0.006, 0.006, -0.035)
    cub(midnight, 0.079, 0.032, -0.049, 0.014, 0.055, 0.013, 0.004, 0.12)
    put(new T.SphereGeometry(0.014, 14, 10), metal, 0.081, 0.004, -0.049)
  } else cub(gunmetal, -0.012, 0.054, -0.037, 0.026, 0.012, 0.018, 0.002)
  target = model
  cub(nebula, -0.255, 0.031, 0, 0.208, 0.078, 0.059, 0.007)
  for (const s of [-1, 1]) {
    cub(dusk, -0.25, 0.058, s * 0.029, 0.194, 0.02, 0.004, 0.001)
    for (let i = 0; i < 10; i++)
      cub(midnight, -0.17 - i * 0.018, 0.058, s * 0.031, 0.012, 0.009, 0.001, 0.0004, 0.15)
    for (const x of [-0.17, -0.34]) stud(x, 0.02, 0.029 * s)
  }
  lathe(midnight, -0.336, 0.031, sniper ? 0.156 : 0.102, 0.024)
  if (sniper) {
    // Meridian's pale vented skeleton and Kestrel's curved dark cheek shell are deliberately distinct.
    if (warm) {
      side(
        nebula,
        [
          0.065, 0.066, 0.319, 0.061, 0.354, 0.041, 0.346, -0.082, 0.276, -0.072, 0.218, -0.032, 0.13, -0.031,
          0.086, -0.079, 0.073, -0.069, 0.089, -0.018, 0.065, -0.014,
        ],
        0.046,
        0,
        0.004,
      )
      side(
        rubber,
        [0.105, 0.049, 0.149, 0.079, 0.29, 0.079, 0.307, 0.046, 0.238, 0.033, 0.122, 0.032],
        0.053,
        0,
        0.003,
      )
      for (let i = 0; i < 4; i++) cub(midnight, 0.23 + 0.017 * i, -0.004, 0, 0.007, 0.054, 0.055, 0.001, 0.5)
      cub(metal, 0.333, -0.014, 0, 0.012, 0.13, 0.054, 0.003, 0.05)
      for (const s of [-1, 1]) {
        side(midnight, [0.091, 0.029, 0.177, 0.029, 0.17, 0.012, 0.098, 0.012], 0.002, s * 0.027)
        for (let i = 0; i < 6; i++) cub(metal, 0.109 + i * 0.01, 0.02, 0.029 * s, 0.004, 0.01, 0.0006, 0, -0.31)
        for (const x of [0.106, 0.302]) stud(x, -0.011, 0.027 * s)
      }
    } else {
      lathe(gunmetal, 0.209, 0.034, 0.29, 0.02)
      side(silver, [0.118, 0.019, 0.16, 0.063, 0.292, 0.063, 0.308, 0.038, 0.282, 0.014], 0.05)
      cub(rubber, 0.22, 0.068, 0, 0.128, 0.024, 0.054, 0.005)
      cub(nebula, 0.272, -0.021, 0, 0.16, 0.027, 0.036, 0.004, -0.33)
      cub(gunmetal, 0.209, 0.002, 0, 0.02, 0.045, 0.04, 0.002)
      cub(silver, 0.323, -0.015, 0, 0.036, 0.125, 0.05, 0.006)
      for (let i = 0; i < 6; i++) cub(midnight, 0.15 + i * 0.022, 0.038, 0, 0.011, 0.01, 0.054, 0.002, -0.57)
    }
    cub(rubber, 0.354, -0.018, 0, 0.023, 0.155, 0.059, 0.007)
    cub(metal, -0.377, 0.025, 0, 0.065, 0.068, 0.058, 0.004)
    for (let i = 0; i < 3; i++) cub(midnight, -0.36 - 0.016 * i, 0.032, 0, 0.008, 0.028, 0.06, 0.002, -0.38)
    lathe(gunmetal, -0.584, 0.031, 0.37, 0.019, 0.013)
    if (warm) {
      lathe(midnight, -0.747, 0.031, 0.126, 0.027)
      lathe(nebula, -0.747, 0.031, 0.085, 0.0277)
      for (const x of [-0.69, -0.79]) lathe(metal, x, 0.031, 0.006, 0.028)
      lathe(dusk, -0.451, 0.031, 0.054, 0.023)
    } else {
      lathe(nebula, -0.523, 0.031, 0.209, 0.0195)
      side(
        midnight,
        [-0.808, 0.058, -0.725, 0.058, -0.703, 0.042, -0.703, 0.014, -0.73, 0.006, -0.808, 0.006],
        0.048,
      )
      for (let i = 0; i < 3; i++) cub(silver, -0.79 + 0.023 * i, 0.031, 0, 0.009, 0.028, 0.053, 0.001, -0.33)
      for (const x of [-0.43, -0.58, -0.623]) lathe(silver, x, 0.031, 0.009, 0.021)
    }
    // Long optic, reflecting lens, recessed shoulder and twin elevation rings.
    const h = 0.136,
      back = warm ? 0.128 : 0.103
    for (const x of [-0.13, 0.014]) {
      cub(midnight, x, 0.099, 0, 0.043, 0.036, 0.055, 0.003)
      lathe(metal, x, h, 0.035, 0.034)
      for (const s of [-1, 1]) stud(x, 0.096, 0.028 * s, 0.006)
    }
    lathe(midnight, -0.075, h, 0.312, 0.026)
    lathe(gunmetal, -0.202, h, 0.066, 0.026, 0.041)
    lathe(nebula, -0.252, h, 0.047, 0.041)
    lathe(midnight, -0.281, h, 0.022, 0.043)
    lathe(opticGlass(warm), -0.293, h, 0.002, 0.036)
    lathe(metal, -0.27, h, 0.006, 0.042)
    lathe(nebula, -0.056, h, 0.062, 0.027)
    for (const [m, y, r, len] of [
      [midnight, h + 0.031, 0.022, 0.021],
      [metal, h + 0.042, 0.021, 0.005],
      [gunmetal, h + 0.051, 0.023, 0.014],
    ] as const) {
      put(new T.CylinderGeometry(r, r, len, 20), m, -0.056, y, 0)
      for (const s of [-1, 1])
        put(new T.CylinderGeometry(r, r, len, 20).rotateX(pi / 2), m, -0.056, h, s * (y - h))
    }
    for (const s of [-1, 1]) {
      put(new T.CylinderGeometry(0.017, 0.017, 0.0025, 24).rotateX(pi / 2), midnight, -0.056, h, 0.058 * s)
      put(new T.CylinderGeometry(0.012, 0.012, 0.002, 24).rotateX(pi / 2), dusk, -0.056, h, 0.06 * s)
      cub(light, -0.056, h + 0.012, s * 0.061, 0.002, 0.008, 0.001)
      for (const x of [-0.13, 0.014]) {
        cub(midnight, x, h, 0.033 * s, 0.023, 0.016, 0.003, 0.001)
        for (const dx of [-0.006, 0.006]) stud(x + dx, h, 0.035 * s, 0.003)
      }
    }
    for (let i = 0; i < 14; i++) {
      const a = (i * pi) / 7
      cub(midnight, -0.056 + 0.023 * Math.cos(a), h + 0.051, 0.023 * Math.sin(a), 0.003, 0.013, 0.003)
      for (const s of [-1, 1])
        cub(midnight, -0.056 + 0.023 * Math.cos(a), h + 0.023 * Math.sin(a), s * 0.051, 0.003, 0.003, 0.013)
    }
    lathe(gunmetal, 0.058, h, 0.045, 0.039, 0.027)
    lathe(midnight, (back + 0.079) / 2, h, back - 0.079, 0.039)
    lathe(metal, back - 0.017, h, 0.004, 0.04)
    lathe(rubber, back - 0.004, h, 0.01, 0.04)
    lathe(opticGlass(warm), back + 0.0013, h, 0.001, 0.032)
    for (let i = 0; i < 36; i++) {
      const a = (i * pi) / 18
      cub(gunmetal, 0.085, h + 0.039 * Math.cos(a), 0.039 * Math.sin(a), 0.014, 0.003, 0.003)
      if (!(i % 3))
        cub(
          i === 0 ? light : silver,
          back + 0.0014,
          h + 0.036 * Math.cos(a),
          0.036 * Math.sin(a),
          0.001,
          0.002,
          0.002,
        )
    }
  } else {
    // The blue carbine uses a telescopic silhouette and a slim open ring sight.
    lathe(gunmetal, 0.181, 0.036, 0.227, 0.021)
    for (let i = 0; i < 5; i++) lathe(midnight, 0.094 + 0.016 * i, 0.036, 0.007, 0.0214)
    side(
      nebula,
      [0.166, 0.059, 0.306, 0.059, 0.317, 0.046, 0.31, -0.074, 0.267, -0.063, 0.247, -0.012, 0.163, 0.012],
      0.046,
      0,
      0.003,
    )
    cub(dusk, 0.237, 0.06, 0, 0.144, 0.022, 0.054, 0.006, 0.015)
    for (let i = 0; i < 5; i++) cub(rubber, 0.2 + i * 0.018, 0.026, 0, 0.008, 0.02, 0.055, 0.002, -0.6)
    cub(rubber, 0.321, -0.015, 0, 0.018, 0.15, 0.053, 0.006, 0.03)
    cub(metal, 0.298, -0.025, 0, 0.009, 0.077, 0.055, 0.003)
    lathe(midnight, -0.479, 0.031, 0.162, 0.024)
    lathe(nebula, -0.473, 0.031, 0.12, 0.0246)
    for (const x of [-0.4, -0.421, -0.532, -0.551]) lathe(blue, x, 0.031, 0.005, 0.025)
    for (let i = 0; i < 14; i++) cub(midnight, -0.17 - i * 0.014, 0.075, 0, 0.008, 0.011, 0.039)
    cub(midnight, -0.003, 0.088, 0, 0.07, 0.011, 0.05)
    for (const s of [-1, 1]) {
      stud(0.273, -0.032, s * 0.026, 0.005)
      stud(0.175, 0.031, s * 0.026, 0.0036)
      cub(dusk, 0.301, -0.024, 0.03 * s, 0.014, 0.074, 0.001)
      for (let i = 0; i < 7; i++) cub(blue, 0.301, -0.053 + i * 0.01, 0.031 * s, 0.012, 0.004, 0.001)
      side(gunmetal, [-0.341, 0.041, -0.271, 0.041, -0.275, 0.03, -0.347, 0.03], 0.001, s * 0.03)
      for (let i = 0; i < 3; i++) cub(blue, -0.327 + i * 0.012, 0.035, 0.032 * s, 0.005, 0.012, 0.001, 0, -0.41)
    }
    const hoop = new T.TorusGeometry(0.022, 0.0044, 8, 24).rotateY(pi / 2)
    put(hoop, gunmetal, 0.004, 0.111, 0)
    cub(ice, -0.325, 0.107, 0, 0.005, 0.011, 0.003)
    cub(dusk, -0.325, 0.088, 0, 0.013, 0.031, 0.017, 0.002)
    for (const s of [-1, 1]) cub(ice, 0.009, 0.109, s * 0.022, 0.002, 0.005, 0.002)
  }
  for (const [group, surfaces] of batches)
    for (const [m, geos] of surfaces) {
      const mesh = new T.Mesh(mergeGeometries(geos), m)
      group.add(mesh)
    }
}
