import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Actor } from './sim'

// One shared set of rigid joint meshes per costume. The face and hands
// deform through the neck, elbow and wrist pivots rather than a billboard.
const skins = new Map<number, T.Group>()
const cloth = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, flatShading: true })
const luminous = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
function rig(style: number) {
  const cached = skins.get(style)
  if (cached) return cached.clone()
  const root = new T.Group(),
    boss = style >= 3
  const coat = [0x86755c, 0x485862, 0x795147, 0x291e22, 0x16274a][style],
    skin = boss ? 0x795354 : 0x929481,
    blood = 0x652429,
    ribs = 0xd5cba4,
    dark = 0x1f1e24,
    pants = 0x34353a,
    fire = style === 4 ? 0x41eaff : boss ? 0xff4811 : 0xffb723
  const batches = new Map<T.Group, [T.BufferGeometry[], T.BufferGeometry[]]>()
  const joint = (parent: T.Group, name: string, x: number, y: number, z: number) => {
    const j = new T.Group()
    j.name = name
    j.position.set(x, y, z)
    parent.add(j)
    batches.set(j, [[], []])
    return j
  }
  function oval(
    j: T.Group,
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    roll = 0,
    pitch = 0,
    lit = false,
  ) {
    const g = new T.SphereGeometry(1, w > 0.085 ? 12 : 7, w > 0.085 ? 8 : 5)
    g.scale(w, h, d).rotateZ(roll).rotateX(pitch).translate(x, y, z)
    const p = g.attributes.position,
      data = new Float32Array(p.count * 3)
    const c = new T.Color(color)
    for (let i = 0; i < p.count; i++) {
      const shade = lit
        ? 1
        : 0.86 + (0.13 * (p.getY(i) - y)) / h + 0.08 * Math.sin(p.getX(i) * 129 + p.getZ(i) * 81)
      data.set([shade * c.r, shade * c.g, shade * c.b], 3 * i)
    }
    g.setAttribute('color', new T.BufferAttribute(data, 3))
    batches.get(j)![+lit].push(g)
  }
  const spine = joint(root, 'spine', 0, 0.87, 0)
  oval(spine, pants, 0, 0, 0, 0.17, 0.128, 0.117)
  oval(spine, coat, 0, 0.225, 0, 0.165, 0.266, 0.11)
  oval(spine, coat, 0, 0.39, 0.02, 0.232, 0.187, 0.15)
  oval(spine, dark, 0, 0.049, 0, 0.185, 0.037, 0.123)
  oval(spine, blood, -0.055, 0.363, 0.143, 0.098, 0.148, 0.035, -0.27)
  for (let i = 0; i < 5; i++) {
    oval(
      spine,
      i === 2 ? blood : ribs,
      -0.07,
      0.432 - i * 0.032,
      0.17,
      0.062 - i * 0.005,
      0.009,
      0.014,
      -0.28,
    )
    oval(spine, 0x392c31, 0, 0.464 - i * 0.049, -0.12, 0.025, 0.032, 0.017)
  }
  oval(spine, skin, 0, 0.565, 0.084, 0.084, 0.119, 0.079, 0, 0.34)
  const skull = joint(spine, 'skull', 0, 0.682, 0.128)
  oval(skull, skin, 0, 0.031, 0, 0.116, 0.141, 0.123)
  oval(skull, 0x59514c, 0, 0.068, -0.028, 0.121, 0.119, 0.109)
  oval(skull, skin, 0, -0.042, 0.05, 0.091, 0.082, 0.076)
  oval(skull, 0x270f16, 0, -0.08, 0.11, 0.064, 0.038, 0.026)
  oval(skull, blood, 0, -0.118, 0.086, 0.071, 0.028, 0.043)
  oval(skull, 0x514239, 0, -0.026, 0.13, 0.019, 0.024, 0.016)
  for (let i = -3; i <= 3; i++) {
    oval(skull, ribs, i * 0.013, -0.058, 0.133, 0.006, 0.011 + (i % 2) * 0.003, 0.005)
    oval(skull, ribs, i * 0.012, -0.103, 0.131, 0.005, 0.01, 0.006)
  }
  for (const s of [-1, 1]) {
    oval(skull, skin, s * 0.107, 0, 0.005, 0.023, 0.042, 0.023)
    oval(skull, dark, s * 0.05, 0.008, 0.111, 0.043, 0.036, 0.024, s * 0.19)
    oval(skull, fire, s * 0.05, 0.008, 0.133, 0.023, 0.011, 0.009, s * 0.22, 0, true)
    oval(skull, 0xffedbb, s * 0.05, 0.008, 0.141, 0.007, 0.008, 0.003, 0, 0, true)
    oval(skull, skin, s * 0.05, 0.038, 0.126, 0.064, 0.024, 0.02, s * 0.34)
    oval(skull, 0x706758, s * 0.071, -0.033, 0.102, 0.04, 0.02, 0.027, s * 0.48)
    const arm = joint(spine, 'arm' + s, s * 0.21, 0.42, 0.012)
    oval(arm, coat, 0, -0.105, 0, 0.079, 0.185, 0.081)
    oval(arm, skin, 0, -0.257, 0, 0.056, 0.109, 0.055)
    for (let k = -1; k <= 1; k++) oval(arm, coat, k * 0.032, -0.216, 0.037, 0.019, 0.061 + k * 0.018, 0.022)
    const wrist = joint(arm, 'wrist' + s, 0, -0.303, 0)
    oval(wrist, skin, 0, -0.111, 0, 0.054, 0.163, 0.052)
    oval(wrist, blood, s * 0.034, -0.143, 0.018, 0.016, 0.064, 0.02, -s * 0.1)
    oval(wrist, skin, 0, -0.288, 0, 0.048, 0.073, 0.034)
    for (let k = -2; k <= 2; k++) {
      oval(
        wrist,
        k === 1 ? blood : skin,
        k * 0.023,
        -0.351 + Math.abs(k) * 0.011,
        0,
        0.012,
        0.058,
        0.013,
        k * 0.19,
      )
      oval(wrist, dark, k * 0.031, -0.398 + Math.abs(k) * 0.011, -0.009, 0.009, 0.021, 0.009, k * 0.19, 0.52)
    }
    const leg = joint(root, 'leg' + s, s * 0.106, 0.865, 0)
    oval(leg, pants, 0, -0.196, 0, 0.096, 0.259, 0.098)
    const shin = joint(leg, 'shin' + s, 0, -0.408, 0)
    oval(shin, pants, 0, -0.151, 0, 0.077, 0.214, 0.08)
    oval(shin, dark, 0, -0.334, 0, 0.076, 0.113, 0.08)
    oval(shin, dark, 0, -0.397, 0.048, 0.079, 0.062, 0.143)
    if (style === 2) {
      oval(arm, 0x374350, 0, -0.025, 0, 0.119, 0.16, 0.125)
      oval(spine, 0x2d3942, s * 0.09, 0.327, 0.129, 0.115, 0.17, 0.052)
      oval(spine, 0xe7a338, s * 0.09, 0.39, 0.18, 0.08, 0.016, 0.008)
    }
    if (style === 1) {
      oval(spine, 0xd43318, s * 0.12, 0.4, 0.144, 0.03, 0.139, 0.022, -s * 0.25)
    }
    if (style === 4) {
      for (let k = 0; k < 4; k++)
        oval(
          spine,
          fire,
          s * (0.12 + 0.06 * k),
          0.61 - 0.035 * k,
          -0.085,
          0.022,
          0.28 - 0.018 * k,
          0.03,
          -s * (0.3 + 0.14 * k),
          -0.42,
          true,
        )
    }
    if (boss) {
      oval(arm, 0x543435, s * 0.03, -0.064, 0, 0.144, 0.205, 0.138)
      for (let i = 0; i < 6; i++) {
        oval(
          arm,
          i % 2 ? ribs : blood,
          s * (0.07 + i * 0.016),
          0.075 - i * 0.028,
          0,
          0.039,
          0.139,
          0.046,
          -s * (0.35 + i * 0.19),
          -0.25,
        )
        oval(
          arm,
          fire,
          s * (0.019 + i * 0.017),
          -0.031 - i * 0.025,
          0.124 - i * 0.006,
          0.019,
          0.031,
          0.012,
          0,
          0,
          true,
        )
      }
      oval(skull, blood, s * 0.087, 0.087, 0, 0.066, 0.108, 0.106)
      oval(skull, ribs, s * 0.115, 0.155, -0.025, 0.032, 0.116, 0.04, -s * 0.39, -0.52)
    }
  }
  for (const [j, sets] of batches)
    sets.forEach((pieces, i) => {
      if (!pieces.length) return
      const mesh = new T.Mesh(mergeGeometries(pieces), i ? luminous : cloth)
      mesh.castShadow = !i
      mesh.receiveShadow = true
      j.add(mesh)
    })
  skins.set(style, root)
  return root.clone()
}

export class Infected {
  root = new T.Group()
  private style = -1
  private joints: Record<string, T.Object3D> = {}
  private phase = 0
  private last = -1
  update(a: Actor, time: number, boss: boolean, attack = 0, alpha = 1, windup = 0) {
    const style = boss ? (a.alias === 'Warden' ? 4 : 3) : a.id % 3
    if (this.style !== style) {
      this.root.clear().add(rig(style))
      this.root.traverse((j) => {
        if (j.name) this.joints[j.name] = j
      })
      this.style = style
      this.phase = a.id * 2.4
    }
    const move = Math.min(1, a.speed * 0.42),
      dt = Math.max(0, Math.min(0.1, time - this.last))
    this.last = time
    this.phase += dt * (2 + a.speed * 2.95)
    const pulse = this.phase,
      stride = Math.sin(pulse) * move,
      fall = Math.min(1, a.dead * 2.5)
    const reach = Math.min(1, Math.max(0, attack)),
      lean = Math.sin(a.id * 8.3)
    const j = this.joints
    this.root.scale.set(boss ? 1.45 : 1, boss ? 1.28 : 1, boss ? 1.45 : 1)
    this.root.position.set(
      T.MathUtils.lerp(a.lastX, a.x, alpha),
      T.MathUtils.lerp(a.lastY, a.y, alpha) + fall * 0.18,
      T.MathUtils.lerp(a.lastZ, a.z, alpha),
    )
    this.root.rotation.set(-fall * 1.55, a.yaw + Math.PI, fall * lean * 0.15, 'YXZ')
    j.spine.position.y = 0.87 - 0.055 * stride * stride + 0.008 * Math.sin(pulse)
    j.spine.rotation.set(0.116 + 0.069 * move + 0.28 * reach, -stride * 0.2, 0.098 * stride + lean * 0.056)
    j.skull.rotation.set(
      -0.16 + Math.sin(pulse * 2) * 0.063,
      0.19 * stride,
      -0.18 * lean + 0.11 * Math.sin(time * 3.1),
    )
    for (const s of [-1, 1]) {
      const step = stride * s
      j['leg' + s].rotation.x = -0.15 - 0.59 * step
      j['shin' + s].rotation.x = 0.27 + 0.8 * Math.max(0, -Math.cos(pulse) * s) * move
      j['arm' + s].rotation.set(
        -0.76 - 0.36 * s * lean + 0.44 * step - 0.47 * reach,
        0,
        s * (0.24 - 0.22 * reach),
      )
      if (boss && windup > 0) j['arm' + s].rotation.x = style === 4 ? -2.8 : -1.45
      j['wrist' + s].rotation.set(-0.48 - 0.23 * Math.sin(pulse + s) + 0.18 * reach, s * 0.09, -0.12 * s)
    }
  }
}
