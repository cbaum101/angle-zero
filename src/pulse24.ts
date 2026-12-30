import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { abrade, grade, PaintCache } from './coating'

const palettes = [
  ['#060f2a', '#1552bd', '#15edff', '#e1feff'],
  ['#1d0b19', '#ce2612', '#ff7d12', '#fff799'],
  ['#100735', '#7127ca', '#ff47df', '#fff2ff'],
  ['#081c23', '#0b7065', '#a8ff27', '#defff3'],
]
const live = new PaintCache(3)
const previews = new PaintCache(2)
const tau = Math.PI * 2
const collar = new T.MeshStandardMaterial({ color: 0x213045, metalness: 0.82, roughness: 0.24 })
const motion = new WeakMap<
  T.Object3D,
  {
    skin: number
    paint: T.MeshStandardMaterial
    shroud: T.Mesh
    glow: T.Mesh
  }
>()

// One fixed, worn substrate and one repeating emissive layer. Scrolling the
// second sampler leaves the paint, stickers, metal chips and wear stationary.
function makeFinish(theme: number, wear: number, seed: number) {
  const [dark, mid, light, white] = palettes[theme]
  let state = (seed | 0) ^ 0x5bad3
  const random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296
  const sheet = () => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 512
    return canvas.getContext('2d')!
  }
  const base = sheet(),
    energy = sheet()
  function fill(ctx: CanvasRenderingContext2D, color: string) {
    ctx.fillStyle = color
    ctx.fillRect(0, 0, 512, 512)
    ctx.lineJoin = 'round'
  }
  fill(base, dark)
  fill(energy, '#000')
  const paint = (ctx: CanvasRenderingContext2D, color: string, d: string, weight = 0) => {
    const path = new Path2D(d)
    if (weight) {
      ctx.strokeStyle = color
      ctx.lineWidth = weight
      ctx.stroke(path)
    } else {
      ctx.fillStyle = color
      ctx.fill(path)
    }
  }
  const motif = (ctx: CanvasRenderingContext2D, x: number, y: number, path: () => void) => {
    for (let dx = -512; dx <= 512; dx += 512)
      for (let dy = -512; dy <= 512; dy += 512) {
        ctx.save()
        ctx.translate(x + dx, y + dy)
        path()
        ctx.restore()
      }
  }
  if (theme === 0) {
    // Ion Cascade. Ceramic rails and an offset ladder of electrical arcs.
    for (let i = 0; i < 4; i++) {
      motif(base, 128 * i, 128 * i, () => {
        paint(base, mid, 'M-196 3H-91L-27 -61H163L88 14H8L-66 88H-273Z')
        paint(base, white, 'M-220 29H-84L-13 -42H85L69 -26H-1L-75 48H-243Z')
        paint(base, dark, 'M-236 57H-62L-25 19H-7L-55 67H-238Z')
        paint(base, light, 'M-236 78H-58L8 12H104', 4)
        for (let j = 0; j < 7; j++) paint(base, dark, `M${j * 10} -7h5l-8 10h-5Z`)
      })
      const x = random() * 512
      motif(energy, x, 128 * i, () => {
        const arc = 'M-174 38L-38 -6L-55 19L47 -21L36 -4L141 -56L9 8L19 -10L-81 32L-65 8Z'
        paint(energy, mid, arc, 10)
        paint(energy, light, arc, 4)
        paint(energy, white, arc)
      })
    }
  } else if (theme === 1) {
    // Solar Flare. Fissures divide individually shaded obsidian scales.
    fill(base, light)
    const nodes = Array.from({ length: 36 }, () => [random() * 40, random() * 36])
    function point(i: number, j: number) {
      const [dx, dy] = nodes[(j % 6) * 6 + (i % 6)]
      return [(i * 512) / 6 + dx + (j % 2) * 34, (j * 512) / 6 + dy]
    }
    for (let i = 0; i < 6; i++)
      for (let j = 0; j < 6; j++) {
        const a = point(i, j),
          b = point(i + 1, j),
          c = point(i + 1, j + 1),
          d = point(i, j + 1)
        const body = `M${a}L${b}L${c}L${d}Z`
        const lava = random() > 0.7
        motif(base, 0, 0, () => {
          paint(base, lava ? '#762415' : dark, body)
          paint(base, lava ? mid : '#55101d', `M${a}L${b}L${d}Z`)
          paint(base, mid, body, 12)
          paint(base, light, body, 5)
          paint(base, white, `M${a}L${d}`, 2)
        })
      }
    for (let i = 0; i < 24; i++) {
      const x = random() * 512,
        y = random() * 512
      const ramp = energy.createRadialGradient(0, 0, 0, 0, 0, 51)
      ramp.addColorStop(0, white)
      ramp.addColorStop(0.08, light)
      ramp.addColorStop(0.3, mid)
      ramp.addColorStop(1, '#b00a0000')
      motif(energy, x, y, () => {
        energy.rotate(-0.52)
        energy.scale(1, 0.33)
        energy.fillStyle = ramp
        energy.fillRect(-51, -51, 102, 102)
      })
    }
  } else if (theme === 2) {
    // Phase Shift. A field of opal facets under a moving holographic lattice.
    for (let y = 0; y < 6; y++)
      for (let x = 0; x < 4; x++) {
        const a = 128 * x + 64 * (y % 2),
          b = (512 * y) / 6
        const ink = [mid, '#401275', '#2d2759', light][Math.floor(random() * 4)]
        const hex = 'M-64 -28L0 -57L64 -28V28L0 57L-64 28Z'
        motif(base, a, b, () => {
          paint(base, ink, hex)
          paint(base, '#f1a2ff66', 'M-64 -28L0 -57L64 -28L0 -13Z')
          paint(base, '#110346aa', 'M0 -13L64 -28V28L0 57Z')
          paint(base, dark, hex, 6)
          paint(base, light, 'M-53 23L0 47L53 23', 3)
        })
        if (random() < 0.6)
          motif(energy, a, b, () => {
            paint(energy, mid, hex, 14)
            paint(energy, light, hex, 5)
            paint(energy, white, 'M-64 -28L0 -57L27 -45', 3)
          })
      }
  } else {
    // Reactor Bloom. Tapered mint leaves and flowing filaments.
    for (let i = 0; i < 8; i++) {
      const x = random() * 512,
        y = i * 64
      motif(base, x, y, () => {
        paint(base, mid, 'M-207 45Q-65 57 32 -20Q47 13 167 -64Q87 38 1 25Q-96 70 -207 45')
        paint(base, light, 'M-176 50Q-6 39 115 -34Q23 38 -176 50')
        paint(base, white, 'M14 9Q99 -8 163 -63Q113 6 14 9')
        paint(base, dark, 'M-97 33Q-16 7 51 -43', 5)
      })
      motif(energy, x, y, () => {
        const d = 'M-90 21Q-33 -41 49 -15T169 -5'
        paint(energy, mid, d, 13)
        paint(energy, light, d, 4)
        paint(energy, white, 'M4 -25L27 -17L5 -10L-8 -17Z')
      })
    }
  }
  for (let i = 0; i < 144; i++) {
    energy.fillStyle = i % 3 ? light : white
    energy.fillRect(random() * 512, random() * 512, 1 + random() * 9, 1 + random() * 2)
  }
  abrade(base, wear, seed)
  function texture(ctx: CanvasRenderingContext2D) {
    const map = new T.CanvasTexture(ctx.canvas)
    map.channel = 2
    map.colorSpace = T.SRGBColorSpace
    map.wrapS = map.wrapT = T.RepeatWrapping
    map.anisotropy = 4
    return map
  }
  const map = texture(base),
    emissiveMap = texture(energy)
  map.offset.set(random(), random())
  const paintMat = new T.MeshStandardMaterial({
    map,
    emissiveMap,
    emissive: 0xffffff,
    emissiveIntensity: 1.2,
    roughness: 0.22 + wear * 0.09,
    metalness: 0.36,
    side: T.DoubleSide,
  })
  paintMat.userData.coating = true
  paintMat.userData.strength = 1.25 - wear * 0.17
  paintMat.addEventListener('dispose', () => emissiveMap.dispose())
  return paintMat
}

// Keep the original UVs (including UV1 for the factory detail atlas) intact.
// Use the same physical paint scale on the receiver and the detachable magazine.
export function projectFinish(mesh: T.Mesh) {
  const geometry = mesh.geometry
  if (geometry.hasAttribute('uv2')) return
  const position = geometry.attributes.position
  const uv = new Float32Array(position.count * 2)
  for (let i = 0; i < position.count; i++) {
    uv[2 * i] = (position.getX(i) + 0.37 * position.getZ(i)) * 5.4
    uv[2 * i + 1] = (position.getY(i) + 0.81 * position.getZ(i)) * 5.4
  }
  geometry.setAttribute('uv2', new T.BufferAttribute(uv, 2))
}

type Kit = { housing: T.BufferGeometry; emitters: T.BufferGeometry; light: T.MeshStandardMaterial }
const kits: Kit[] = []
function assembly(index: number): Kit {
  if (kits[index]) return kits[index]
  const housing: T.BufferGeometry[] = [],
    emitters: T.BufferGeometry[] = []
  function band(x: number, r: number, d: number, lit = false, sides = 16) {
    const geo = new T.TorusGeometry(r, d, 6, sides).rotateY(Math.PI / 2).translate(x, 0, 0)
    ;(lit ? emitters : housing).push(geo)
  }
  function fin(
    theta: number,
    x: number,
    r: number,
    w: number,
    h: number,
    d: number,
    tilt: number,
    lit = false,
  ) {
    const geo = new T.BoxGeometry(w, h, d).rotateZ(tilt).translate(x, r, 0).rotateX(theta)
    ;(lit ? emitters : housing).push(geo)
  }
  band(0.009, 0.017, 0.005)
  band(0.031, 0.017, 0.005)
  if (index === 0) {
    for (let i = 0; i < 3; i++) {
      const x = 0.006 + 0.014 * i
      band(x, 0.022, 0.004, false, 12)
      band(x, 0.025, 0.002, true, 12)
      fin((tau * i) / 3, 0.02, 0.023, 0.045, 0.003, 0.006, 0.1)
    }
  } else if (index === 1) {
    for (let i = 0; i < 8; i++) {
      const angle = (tau * i) / 8,
        tilt = i % 2 ? -0.28 : -0.18
      fin(angle, 0.007, 0.021, 0.057, 0.007, 0.009, tilt)
      fin(angle, 0.007, 0.025, 0.044, 0.002, 0.004, tilt, true)
    }
    band(0.026, 0.018, 0.003, true)
  } else if (index === 2) {
    for (let i = 0; i < 3; i++) {
      const angle = (tau * i) / 20,
        x = 0.014 * i
      for (let k = 0; k < 4; k++) {
        fin(angle + (k * tau) / 4, x, 0.019, 0.009, 0.005, 0.043, 0)
        fin(angle + (k * tau) / 4, x, 0.022, 0.004, 0.003, 0.028, 0, true)
      }
    }
  } else {
    for (let i = 0; i < 6; i++) {
      const angle = (tau * i) / 6
      fin(angle, 0.024, 0.022, 0.056, 0.008, 0.012, 0.32)
      fin(angle, 0.024, 0.027, 0.044, 0.003, 0.006, 0.32, true)
    }
    band(0.006, 0.023, 0.002, true)
  }
  const tint = palettes[index][2]
  return (kits[index] = {
    housing: mergeGeometries(housing),
    emitters: mergeGeometries(emitters),
    light: new T.MeshStandardMaterial({
      color: tint,
      emissive: tint,
      emissiveIntensity: 1.3,
      metalness: 0.25,
      roughness: 0.2,
    }),
  })
}

export function pulseFinish(model: T.Group, skin: number, level: number, seed: number, preview: boolean) {
  const last = motion.get(model)
  if (last && last.skin !== skin) {
    last.shroud.removeFromParent()
    last.glow.removeFromParent()
    motion.delete(model)
  }
  if (skin < 7 || skin > 10) return
  const theme = skin - 7,
    wear = grade(level)
  const paint = (preview ? previews : live).get([theme, wear, seed].join('/'), () =>
    makeFinish(theme, wear, seed),
  )
  if (last?.skin === skin) {
    last.paint = paint
    return paint
  }
  const kit = assembly(theme)
  const shroud = new T.Mesh(preview ? kit.housing.clone() : kit.housing, collar)
  const glow = new T.Mesh(preview ? kit.emitters.clone() : kit.emitters, kit.light)
  const { factory, tip, muzzleY = 0.033, muzzleZ = 0 } = model.userData
  const short = factory.startsWith('pist_') && factory !== 'pist_223'
  const wide =
    factory === 'rif_m4a1_s' ||
    factory === 'pist_223' ||
    factory === 'smg_mp5sd' ||
    factory.startsWith('shot_')
  for (const part of [shroud, glow]) {
    part.userData.pulse = true
    part.position.set(tip, muzzleY, muzzleZ)
    part.scale.setScalar(short ? 0.8 : wide ? 1.28 : 1)
    model.add(part)
  }
  motion.set(model, { skin, paint, shroud, glow })
  return paint
}

export function animateFinish(model: T.Object3D, t: number, kick = 0) {
  const parts = motion.get(model)
  if (!parts) return
  const { skin, paint, shroud, glow } = parts
  const phase = skin - 7
  const pulse = 0.5 + 0.5 * Math.sin(t * (2.4 + phase * 0.6))
  const offset = paint.emissiveMap!.offset
  if (phase === 0) offset.set(t * 0.44, t * 0.024)
  else if (phase === 1) offset.set(t * 0.23, t * -0.13)
  else if (phase === 2) offset.set(t * 0.12, Math.sin(t * 1.6) * 0.08)
  else offset.set(-t * 0.26, t * 0.041)
  paint.emissiveIntensity = paint.userData.strength * (0.79 + pulse * 0.43 + kick * 0.5)
  ;(glow.material as T.MeshStandardMaterial).emissiveIntensity = 1.05 + pulse * 0.85 + kick
  const angle = phase === 0 ? t * 0.58 : phase === 2 ? t * -0.38 : Math.sin(t * 2) * 0.055
  shroud.rotation.x = glow.rotation.x = angle
}
