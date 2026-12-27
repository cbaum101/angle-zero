// Converted third-person weapon meshes and sniper action. See docs/guns13.md.
import * as T from 'three'
import archive from '../assets/fieldkit/geometry.json'
import motion from '../assets/fieldkit/motion.json'
import { maps } from '../assets/fieldkit/maps'

import m4 from '../assets/m417.json'
import color from '../assets/m4-color.webp'
import normal from '../assets/m4-normal.webp'
import orm from '../assets/m4-orm.webp'
const options: Record<string, [number, string, boolean?]> = {
  rif_ak47: [3, 'AK-47', true],
  rif_m4a1: [104, 'M4A4', true],
  rif_m4a1_s: [21, 'M4A1 + suppressor', true],
  mach_m249: [2, 'M249', true],
  pist_glock18: [8, 'G18', true],
  pist_deagle: [6, 'Desert Eagle', true],
  pist_elite: [23, 'M9 pair', true],
  shot_xm1014: [16, 'M1014', true],
  shot_sawedoff: [18, 'M1873', true],
  snip_awp: [99, 'Animated sniper', true],
  snip_ssg08: [20, 'M24'],
  snip_scar20: [28, 'SCAR-L'],
  snip_g3sg1: [22, 'M82B'],
  rif_galilar: [0, 'AN94'],
  rif_sg556: [1, 'G36'],
  rif_aug: [9, 'Groza'],
  rif_famas: [17, 'M14'],
  smg_mac10: [24, 'Mini Uzi'],
  pist_revolver: [19, 'M1917'],
}
const variants: Record<string, [number, string]> = {
  snip_awp: [4, 'Pack AWP'],
  snip_ssg08: [11, 'Kar98K'],
}
const saved: Record<string, number> = {}
export let kitRevision = 0
for (const id of Object.keys(options)) {
  try {
    const val = localStorage.getItem('az-shell-' + id)
    if (val === '0') localStorage.removeItem('az-shell-' + id)
    if (val === '1' || (val === '2' && variants[id])) saved[id] = Number(val)
  } catch {}
}
function choice(id: string) {
  if(id==="rif_m4a1") return 1
  return saved[id] ?? (options[id] ? 1 : 0)
}
export function kitId(id: string) {
  return choice(id) === 2 ? variants[id]?.[0] : choice(id) === 1 ? options[id]?.[0] : undefined
}
export function kitSelect(id: string, name: string) {
  if(id==='rif_m4a1')return ''
  const model = options[id]
  if (!model || !variants[id]) return ''
  return (
    '<label class="kitSelect">Model<select aria-label="' +
    name +
    ' model" data-shell="' +
    id +
    '">' +
    [undefined, model[1], variants[id]?.[1]]
      .map((n, i) =>
        n ? '<option value="' + i + '" ' + (choice(id) === i ? 'selected' : '') + '>' + n + '</option>' : '',
      )
      .join('') +
    '</select></label>'
  )
}
export function pickKit(id: string, index: number) {
  if (!options[id] || ![1, 2].includes(index) || (index === 2 && !variants[id])) return
  saved[id] = index
  kitRevision++
  try {
    localStorage.setItem('az-shell-' + id, String(index))
  } catch {}
}
const cache = new Map<number, ReturnType<typeof decode>>()
function decode(id: number) {
  const table = archive as Record<number, (string | number)[][]>
  return (id===104 ? m4 : table[id]).map(([count, name, text]) => {
    const size = Number(count),
      src = Uint8Array.from(atob(String(text)), (c) => c.charCodeAt(0)),
      view = new DataView(src.buffer)
    const pos = new Float32Array(size * 3),
      norm = new Int8Array(size * 3),
      uv = new Float32Array(size * 2)
    for (let i = 0; i < size; i++) {
      const off = i * 13
      for (let j = 0; j < 3; j++) {
        pos[3 * i + j] = view.getInt16(off + j * 2, true) * 0.0001
        norm[3 * i + j] = view.getInt8(off + 6 + j)
      }
      uv[2 * i] = view.getInt16(off + 9, true) / 8192
      uv[2 * i + 1] = view.getInt16(off + 11, true) / 8192
    }
    const geom = new T.BufferGeometry()
    geom.setAttribute('position', new T.BufferAttribute(pos, 3))
    geom.setAttribute('normal', new T.BufferAttribute(norm, 3, true))
    geom.setAttribute('uv', new T.BufferAttribute(uv, 2))
    geom.setIndex(new T.BufferAttribute(new Uint16Array(src.slice(size * 13).buffer), 1))
    geom.computeBoundingBox()
    return { geometry: geom, mag: name === 'mag', name: String(name) }
  })
}
export function kitParts(id: number) {
  if (!cache.has(id)) cache.set(id, decode(id))
  return cache.get(id)!
}
const paints = new Map<number, T.MeshStandardMaterial>()
export function kitPaint(key: number) {
  if (paints.has(key)) return paints.get(key)!
  const texture = new T.TextureLoader().load(key===104?color:maps[key])
  texture.flipY = false
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 4
  const mat = new T.MeshStandardMaterial({
    map: texture,
    metalness: 0.29,
    roughness: 0.52,
    side: T.DoubleSide,
  })
  if(key===104){
    const loader=new T.TextureLoader()
    mat.normalMap=loader.load(normal)
    mat.metalnessMap=mat.roughnessMap=mat.aoMap=loader.load(orm)
    mat.normalMap.flipY=mat.aoMap.flipY=false
    mat.metalness=.72
    mat.roughness=.95
    mat.aoMapIntensity=.65
    mat.color.setScalar(1.35)
  }
  mat.userData.coating = true
  paints.set(key, mat)
  return mat
}

// Local transforms sampled from allanims at 30 fps, in AZ metres and rotation vectors.
// Groups store bind-space geometry, so compensate for off-origin source pivots.
const axis = new T.Vector3(),
  offset = new T.Vector3()
function move(obj: T.Object3D, x: number, y: number, z: number, rx: number, ry: number, rz: number) {
  const angle = axis.set(rx, ry, rz).length()
  if (angle > 1e-6) obj.quaternion.setFromAxisAngle(axis.multiplyScalar(1 / angle), angle)
  else obj.quaternion.identity()
  obj.position.set(x, y, z).sub(offset.set(x, y, z).applyQuaternion(obj.quaternion))
}
export function sniperAction(
  rig: T.Group,
  model: T.Group,
  mag: T.Group,
  trigger: T.Group,
  support: T.Group,
  elapsed: number,
  reload: number,
) {
  const frame =
    reload > 0
      ? 61 + 54 * Math.min(1, reload)
      : elapsed >= 0 && elapsed <= 1.28
        ? elapsed < 0.16
          ? (12 * elapsed) / 0.16
          : 12 + (48 * (elapsed - 0.16)) / 1.12
        : 0
  const a = Math.floor(frame),
    b = Math.min(a + 1, 115),
    k = frame - a
  const sample = (track: number[][], i = 0) => track[a][i] * (1 - k) + track[b][i] * k
  const bolt = model.getObjectByName('bolt')!,
    sleeve = model.getObjectByName('sleeve')!,
    release = model.getObjectByName('release')!,
    lever = model.getObjectByName('trigger')!
  const slide = sample(motion.boltbackt),
    roll = sample(motion.boltr)
  move(bolt, 0, 0.04527, 0, roll, 0, 0)
  bolt.position.x = slide
  sleeve.position.x = slide
  move(lever, -0.01436, -0.00165, 0, 0, 0, sample(motion.triggerr, 2))
  move(release, -0.054, -0.0106, 0, 0, 0, sample(motion.releaser, 2))
  move(mag, -0.09889, -0.01416, 0, sample(motion.magr), sample(motion.magr, 1), sample(motion.magr, 2))
  mag.position.add(offset.set(sample(motion.magt), sample(motion.magt, 1), sample(motion.magt, 2)))
  if (reload) {
    const grip = Math.max(0, Math.min(1, (frame - 64) / 10, (113 - frame) / 10))
    support.position.set(
      sample(motion.magt),
      sample(motion.magt, 1) + 0.045 * grip,
      sample(motion.magt, 2) + 0.065 * 4 * grip * (1 - grip),
    )
    support.quaternion.copy(mag.quaternion)
  }
  const grab = Math.max(0, Math.min(1, (frame - 12) / 8, (56 - frame) / 11))
  trigger.position.set((slide - 0.095) * grab, (0.055 + 0.04 * roll) * grab, -0.046 * grab)
  trigger.rotation.x = 0.42 * roll
  // Keep existing camera recoil and blend the imported weapon motion under it.
  rig.position.set(sample(motion.snipert), sample(motion.snipert, 1), sample(motion.snipert, 2))
  rig.rotation.x += sample(motion.sniperr)
  rig.rotation.z += sample(motion.sniperr, 2)
}
