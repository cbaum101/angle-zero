import {drawUtility} from './utilityFx'
import {observer, spectator} from './squadView'
import {western} from './showdown'
import {Hound} from './props20'
const hounds:Hound[]=[]
import {buildDust} from './dust'
import {detail,resetDetail,warmDetail} from './detail19'
import {clearArt,craftRevision,decorate,editor,readCraft} from './craft'
const artCamera=new T.PerspectiveCamera()
export function customize(key:string){
 if(model)editor(key,model.children[0],artCamera,studioArea)
}
import {buildPvp} from './pvp14'
import {Swat} from './swat'
import {style,uniform,trim} from './operator'
import {peers} from './transport'
const remotes=new Map<number,Swat>()
import { buildWarehouse, updateCrate } from './warehouse'
import { Infected } from './infected'
const infected: Infected[] = []
import { drawObjective } from './objectiveFx'
import { drawDrops } from './combatFx'
import { buildCourse, previewCamera, previewTarget } from './course'
import { blood } from './splatter'
import * as T from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { FirstPersonBody } from './body'
import { buildCrossline } from './crossline'
import { Guard } from './guard'
import { type Item, slotFor, handPaint, gunPaint } from './vault'
import { animateFinish } from './pulse24'
import {kitRevision,kitId} from './fieldKit'
import { Arsenal, showcase, gloveShowcase } from './weapons'
import { buildArena } from './arena'
import { clamp, type Match } from './sim'

export const canvas = document.querySelector<HTMLCanvasElement>('#world')!
type Backend = T.WebGLRenderer | import('three/webgpu').WebGPURenderer
let renderer: Backend
const worlds: T.Scene[] = []
const actors = new T.Group()
const station = new T.Group()
actors.add(station)
function casing(x: number, y: number, z: number, w: number, h: number, d: number, color: number) {
  const mesh = new T.Mesh(
    new T.BoxGeometry(w, h, d),
    new T.MeshStandardMaterial({ color, roughness: 0.47, metalness: 0.28 }),
  )
  mesh.position.set(x, y, z)
  station.add(mesh)
  return mesh
}
casing(0, 0.57, 0, 0.89, 1.14, 0.76, 0x1b292d)
for (const s of [-1, 1]) {
  casing(s * 0.42, 0.57, 0, 0.095, 1.22, 0.85, 0xf49d32)
  for (let i = 0; i < 6; i++) casing(0, 0.23 + i * 0.085, s * 0.4, 0.59, 0.047, 0.045, 0x566568)
}
const lamp = casing(0, 1.27, 0, 0.28, 0.22, 0.28, 0xffffff)
const beacon = casing(0, 2, 0, 0.21, 0.21, 0.21, 0xffffff)
beacon.rotation.z = 0.79
beacon.material = lamp.material

// One draw for soft occlusion under grounded operators. This also anchors
// their feet when dynamic sun shadows are disabled.
function contactShadows() {
  const pixels = new Uint8Array(64 * 64 * 4)
  for (let i = 0; i < 4096; i++) {
    const d = (((i % 64) - 31.5) ** 2 + (Math.floor(i / 64) - 31.5) ** 2) / 1024
    pixels[i * 4 + 3] = 130 * Math.max(0, 1 - d) ** 3
  }
  const map = new T.DataTexture(pixels, 64, 64)
  map.magFilter = T.LinearFilter
  map.needsUpdate = true
  const mesh = new T.InstancedMesh(
    new T.PlaneGeometry(1.42, 1.21).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      map,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    9,
  )
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.frustumCulled = false
  mesh.count = 0
  return mesh
}
const contacts = contactShadows()
const contact = new T.Matrix4()
actors.add(contacts)
const localLegs=new Map<number,Swat>()
const body = new FirstPersonBody()
actors.add(body.root, blood.root)
export const thumbnails: string[] = []
const squad: HTMLSpanElement[] = []
const labelX = new Float32Array(4),
  labelY = new Float32Array(4)
const anchor = new T.Vector3()
let current = -1
const camera = new T.PerspectiveCamera(70, 1, 0.045, 130)
const hand = new T.Scene(),
  eyes = new T.PerspectiveCamera(60, 1, 0.012, 5)
const studio = new T.Scene(),
  lens = new T.PerspectiveCamera(35, 1, 0.01, 30)
let model: T.Group,
  weapon: Arsenal,
  lamps: T.Mesh[] = [],
  guards: Guard[] = []
export const spin = { x: 0, y: 0, zoom: 1 }
let index = 0,
  lastKey = '',
  aspect = 1.7778
export let gpu = false
let lean = false
const materials: { mesh: T.Mesh; detail: T.MeshStandardMaterial; fast: T.MeshLambertMaterial }[] = []
export function performanceMode(enabled: boolean) {
  if(lean!==enabled && !gpu){
    // Keep the color atlas shared. Retire only inactive material programs
    // and data textures. Three can re-upload them from CPU data on demand.
    const retired = new Set<T.Material>()
    const masks = new Set<T.Texture>()
    for(const {detail,fast} of materials){
      retired.add(enabled?detail:fast)
      if(enabled)for(const map of [detail.bumpMap,detail.roughnessMap])
        if(map instanceof T.DataTexture && map!==detail.map)masks.add(map)
    }
    for(const mat of retired)mat.dispose()
    for(const map of masks)map.dispose()
    if(enabled)releaseShadows(hand)
  }
  if(enabled&&!lean)resetDetail()
  lean = enabled
  if (handKey) handKey.castShadow = !lean
  for (const entry of materials) entry.mesh.material = enabled ? entry.fast : entry.detail
}
const impacts: Array<{ mesh: T.Mesh; life: number }> = []
export function impact(x: number, y: number, z: number) {
  const dot = impacts[index++ % impacts.length]
  dot.mesh.position.set(x, y, z)
  dot.mesh.visible = true
  dot.life = 0.38
}
// WebGL allocates a framebuffer and a depth attachment for each shadow
// caster. Release inactive maps, leaving shared map textures intact. Three
// checks for a null target to re-create it when the user switches back.
function releaseShadows(scene: T.Scene) {
  if (gpu) return
  scene.traverse((light) => {
    if (!(light instanceof T.DirectionalLight) || !light.shadow.map) return
    light.shadow.dispose()
    light.shadow.map = null
    light.shadow.mapPass = null
  })
}
// Three caches the shader variant from the first render. An unshadowed
// thumbnail must not lock the same material into that variant for gameplay.
function refreshShadowPrograms(scene: T.Object3D) {
  scene.traverse((mesh) => {
    if (!(mesh instanceof T.Mesh) || !mesh.receiveShadow) return
    if (Array.isArray(mesh.material)) {
      for (const material of mesh.material) material.needsUpdate = true
    } else mesh.material.needsUpdate = true
  })
}
export function resize(scale: number, ratio: string, shadows: boolean, playing: boolean) {
  if (!renderer) return
  const w = Math.max(1, window.innerWidth),
    h = Math.max(1, window.innerHeight)
  aspect =
    !playing || ratio === 'Native' ? w / h : ratio.includes('4:3') ? 4 / 3 : ratio === '16:10' ? 1.6 : 16 / 9
  const fit = ratio.includes('stretch') && playing ? w / h : aspect
  const width = Math.min(w, h * fit),
    height = width / fit
  canvas.style.width = width + 'px'
  canvas.style.height = height + 'px'
  // Bound multisampled colour/depth allocations on high-DPI or oversized
  // windows, while retaining native 4K on the full graphics preset.
  const budget = lean ? 2560 * 1440 : 3840 * 2160
  const px = Math.min(Math.min(devicePixelRatio, 1.5) * scale, Math.sqrt(budget / (height * height * aspect)))
  const rw = Math.max(1, Math.round(height * aspect * px)),
    rh = Math.max(1, Math.round(height * px))
  if (canvas.width !== rw || canvas.height !== rh) renderer.setSize(rw, rh, false)
  if (!shadows && renderer.shadowMap.enabled) {
    worlds.forEach(releaseShadows)
    releaseShadows(hand)
  }
  if (renderer.shadowMap.enabled !== shadows) {
    renderer.shadowMap.enabled = shadows
    worlds.forEach(refreshShadowPrograms)
    refreshShadowPrograms(hand)
    // Include the inactive preset too, so toggling back picks up shadows.
    for (const entry of materials) (lean ? entry.detail : entry.fast).needsUpdate = true
  }
  for (const c of [camera, eyes, lens]) {
    c.aspect = aspect
    c.updateProjectionMatrix()
  }
  eyes.fov = (2 * Math.atan(Math.tan(Math.PI / 6) * Math.max(1, 1.6 / aspect)) * 180) / Math.PI
  eyes.updateProjectionMatrix()
}
let handKey: T.DirectionalLight | undefined
function studioLight(s: T.Scene) {
  const key = new T.DirectionalLight(0xffeee5, 2.35),
    edge = new T.DirectionalLight(0x9bccff, 3.1)
  key.position.set(-3, 4, 2)
  edge.position.set(3, 1, -3)
  if (s === hand) {
    // A camera-space light keeps the tiny bevels and glove contacts sharp.
    // Skip this second depth pass on the performance preset.
    handKey = key
    key.castShadow = !lean
    key.target.position.z = -0.52
    s.add(key.target)
    const shadow = key.shadow
    shadow.mapSize.set(768, 768)
    Object.assign(shadow.camera, { left: -0.92, right: 0.92, top: 0.92, bottom: -0.92, near: 3, far: 8 })
    shadow.camera.updateProjectionMatrix()
    shadow.normalBias = 0.0014
    shadow.bias = -0.00014
    shadow.radius = 1.25
    shadow.intensity = 0.74
  }
  s.add(new T.HemisphereLight(0xffffff, 0x9c92ad, 1.35), key, edge)
}
// MSAA is a context setting, independent of the viewmodel texture size.
function smoothEdges(lightweight: boolean) {
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory
  return !lightweight || ((!memory || memory > 4) && !matchMedia('(pointer: coarse)').matches)
}
export async function initialize(lightweight = false) {
  const antialias = smoothEdges(lightweight)
  let env: T.Texture | undefined
  const room = new RoomEnvironment()
  if (
    new URLSearchParams(location.search).get('renderer') === 'webgpu' &&
    navigator.gpu &&
    (await navigator.gpu
      .requestAdapter()
      .then((a) => !!a && (!a.info?.isFallbackAdapter || location.search === '?renderer=webgpu'))
      .catch(() => false))
  ) {
    try {
      const api = await import('three/webgpu')
      const device = new api.WebGPURenderer({ canvas, antialias, alpha: false })
      await device.init()
      const pm = new api.PMREMGenerator(device)
      env = pm.fromScene(room, 0.035).texture
      pm.dispose()
      const reportLoss = device.onDeviceLost.bind(device)
      device.onDeviceLost = (info) => {
        reportLoss(info)
        canvas.dispatchEvent(new Event('azdevicelost'))
      }
      renderer = device
      gpu = !!(device.backend as any).isWebGPUBackend
    } catch (e) {
      console.warn('GPU init failed', e)
    }
  }
  if (!renderer) {
    renderer = new T.WebGLRenderer({ canvas, antialias, powerPreference: 'high-performance' })
    const pm = new T.PMREMGenerator(renderer)
    env = pm.fromScene(room, 0.035).texture
    pm.dispose()
  }
  room.dispose()
  // Bilinear comparison interpolation avoids the stair steps of fixed
  // PCF taps while panning. Keep native PCF on the opt-in WebGPU path.
  renderer.shadowMap.type = gpu ? T.PCFShadowMap : T.PCFSoftShadowMap
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.1

  lean = lightweight
  weapon = new Arsenal()
  weapon.set(0, 0, 0)
  hand.add(weapon.root)
  for (const s of [hand, studio]) {
    studioLight(s)
    s.environment = env!
    s.environmentIntensity = 0.85
  }
  studio.background = new T.Color(0x101923)
  for (let i = 0; i < 9; i++) {
    const g = new Guard()
    g.root.visible = false
    actors.add(g.root)
    guards.push(g)
    const tag = document.createElement('span')
    tag.className = 'squad'
    tag.hidden = true
    document.getElementById('hud')!.appendChild(tag)
    squad.push(tag)
    const spark = new T.Mesh(new T.OctahedronGeometry(0.096), new T.MeshBasicMaterial({ color: 0xffdf8e }))
    g.root.add(spark)
    spark.position.set(0, 1.44, 0.93)
    lamps.push(spark)
  }
  const geo = new T.IcosahedronGeometry(0.055),
    mat = new T.MeshBasicMaterial({ color: 0xffdc8e })
  for (let i = 0; i < 18; i++) {
    const mesh = new T.Mesh(geo, mat)
    actors.add(mesh)
    mesh.visible = false
    impacts.push({ mesh, life: 0 })
  }
  prepareMap(0)
  weapon.update(0, 0, { inspect: 0, reload: 0, draw: 0, land: 0, kick: 0, speed: 0, aim: 0, swing: 0 })
  renderer.render(hand, eyes)
}
// All survival sites use the same light setup. Prime a single detached clone
// (shared geometry, textures and materials) once, never the full horde.
let houndBackend: Backend | undefined
async function primeHound(world: T.Scene) {
  const backend = renderer
  if (houndBackend === backend) return
  houndBackend = backend
  try {
    const model = new Hound().root
    model.position.set(0, 0, 0)
    model.updateMatrixWorld()
    await backend.compileAsync(model, camera, world)
  } catch (error) {
    // Optional prewarming must not prevent deployment after context loss.
    console.warn('Hound warm-up unavailable', error)
  }
}
export function prepareMap(map: number) {
  if (thumbnails[map]) return
  const world = (worlds[map] = new T.Scene())
  if (map === 0) buildCrossline(world)
  else if (map === 2 || map === 16) buildCourse(world,map===16)
  else if (map === 4) buildWarehouse(world)
  else if(map===14||map===15)buildWarehouse(world,map-13)
  else if(map===11)western(world)
  else if(map===10)buildDust(world)
  else if(map>=5)buildPvp(world,map-5)
  else buildArena(world)
  world.traverse((mesh) => {
    if (!(mesh instanceof T.Mesh) || !(mesh.material instanceof T.MeshStandardMaterial)) return
    const detail = mesh.material
    if (detail.map) detail.map.anisotropy = Math.max(4, detail.map.anisotropy)
    // Share the colour texture. A clone with a different sampler uploaded
    // a second full copy of every atlas when switching graphics presets.
    const fast = new T.MeshLambertMaterial({
      map: detail.map,
      aoMap: detail.aoMap,
      aoMapIntensity: detail.aoMapIntensity,
      emissive: detail.emissive,
      emissiveIntensity: detail.emissiveIntensity,
      emissiveMap: detail.emissiveMap,
      vertexColors: detail.vertexColors,
      color: detail.color,
      side: detail.side,
    })
    materials.push({ mesh, detail, fast })
    if (lean) mesh.material = fast
  })
  renderer.setSize(480, 256, false)
  camera.aspect = 480 / 256
  camera.updateProjectionMatrix()
  if (map === 0) camera.position.set(6.2, 4.5, 11.67)
  else camera.position.set(-5.1, 3.45, 12.2)
  if (map === 0) camera.lookAt(-1.7, 1.55, -1.2)
  else camera.lookAt(1.3, 2.25, -2)
  if (map === 4) {
    camera.position.set(3.4, 2.6, 4)
    camera.lookAt(-2, 1.8, -10)
  }
  if (map === 2 || map === 16) {
    camera.position.copy(previewCamera)
    camera.lookAt(previewTarget)
  }
  if(map>=5&&map!==16){camera.position.set(11,14,19);camera.lookAt(0,0,0)}
  // A 480px thumbnail does not need its own full-size shadow atlas.
  const previousShadows = renderer.shadowMap.enabled
  try {
    renderer.shadowMap.enabled = false
    renderer.render(world, camera)
    thumbnails[map] = 'url(' + canvas.toDataURL('image/jpeg', 0.9) + ')'
  } finally {
    renderer.shadowMap.enabled = previousShadows
    if (previousShadows) refreshShadowPrograms(world)
  }
  if (map === 4 || map === 14 || map === 15) void primeHound(world)
}
const buyPics = new Map<string, string>()
export function cosmeticPic(item: Item) {
  return buyPic(0, item)
}
export function buyPic(id: number, item?: Item, legacy = false) {
  const k = [id, legacy, item?.id, item?.wear, item?.seed, item?.souvenir, item?.exclusive].join('-')
  if (buyPics.has(k)) return buyPics.get(k)!
  const size = renderer.getSize(new T.Vector2())
  const saved = lens.aspect
  renderer.setSize(456, 180, false)
  lens.aspect = 456 / 180
  lens.updateProjectionMatrix()
  const keep = model
  if (keep) studio.remove(keep)
  model =
    item && slotFor(item.id) === 'blade'
      ? showcase(2, Math.floor((item.id - 12) / 4), item.id % 4, 0, 0, 0, 0, item, 'card')
      : item && slotFor(item.id) === 'hands'
        ? gloveShowcase(handPaint(item.id), item.wear, item.seed)
        : showcase(0, 0, 0, id, item ? gunPaint(item.id) : legacy ? -1 : 0, item?.wear, item?.seed)
  studio.add(model)
  lens.position.set(0, 0, 1.52)
  model.position.set(0, 0, 0)
  model.rotation.set(0.08, -0.1, 0.05)
  renderer.render(studio, lens)
  const shot = canvas.toDataURL('image/jpeg', 0.93)
  if (buyPics.size >= 40) buyPics.delete(buyPics.keys().next().value!)
  buyPics.set(k, shot)
  studio.remove(model)
  model.traverse((m) => {
    if (m instanceof T.Mesh) m.geometry.dispose()
  })
  model = keep
  if (keep) studio.add(keep)
  lens.aspect = saved
  lens.updateProjectionMatrix()
  renderer.setSize(size.x, size.y, false)
  return shot
}
const studioArea = document.getElementById('viewarea')!
const studioBox = new T.Box3(),
  rotated = new T.Box3(),
  previewSize = new T.Vector3()
let studioKey = ''
export function preview(
  id: number,
  finish: number,
  primary = 0,
  item?: Item,
  legacy = false,
  glove = 0,
  knifeItem?: Item,
  firearm?:string,artKey?:string,
) {
  const key = [firearm,artKey,craftRevision,kitRevision,
    id,
    finish,
    primary,
    item?.id,
    item?.wear,
    item?.seed,
    legacy,
    glove,
    knifeItem?.id,
    knifeItem?.wear,
    knifeItem?.seed,
    knifeItem?.souvenir,
    knifeItem?.exclusive,
  ].join('/')
  if (key === studioKey) return
  studioKey = key
  if (model) {
    clearArt(model)
    studio.remove(model)
    model.traverse((m) => {
      if (m instanceof T.Mesh) m.geometry.dispose()
    })
  }
  model =
    id === 6
      ? gloveShowcase(item ? handPaint(item.id) : glove, item?.wear, item?.seed)
      : showcase(
          Math.min(2, id),
          Math.max(0, id - (id >= 8 ? 5 : 2)),
          finish,
          primary,
          id < 2 && item ? gunPaint(item.id) : legacy ? -1 : 0,
          item?.wear,
          item?.seed,
          knifeItem,"studio",firearm,
        )
  studioBox.setFromObject(model, true)
  if(artKey)decorate(model.children[0],readCraft(artKey))
  studio.add(model)
}
export function drawStudio(_t: number) {
  if (!model) return
  // Use the interactive region as a shifted frustum so a long barrel or
  // rotated pistol stays inside it on both 4:3 and ultrawide displays.
  const box = studioArea.getBoundingClientRect()
  if (!box.width || !box.height) return
  const cx = box.left + box.width / 2,
    cy = box.top + box.height / 2
  lens.setViewOffset(
    innerWidth,
    innerHeight,
    innerWidth / 2 - cx,
    innerHeight / 2 - cy,
    innerWidth,
    innerHeight,
  )
  lens.position.set(0, 0, 5)
  model.scale.setScalar(1)
  model.rotation.set(spin.x, spin.y, 0.105, 'YXZ')
  model.updateMatrix()
  rotated.copy(studioBox).applyMatrix4(model.matrix).getSize(previewSize)
  const focal = innerHeight / (2 * Math.tan(T.MathUtils.degToRad(lens.fov / 2)))
  const fit = (width: number, height: number, depth: number) =>
    lens.position.z / (focal * Math.max(width / box.width, height / box.height) + depth / 2)
  const max = fit(previewSize.x, previewSize.y, previewSize.z)
  studioBox.getSize(previewSize)
  const normal = fit(previewSize.x, previewSize.y + previewSize.x * 0.105, previewSize.z)
  model.scale.setScalar(Math.min(max * 0.965, normal * 0.77 * spin.zoom))
  animateFinish(model.children[0], _t)
  detail(model.children[0],lean)
  renderer.render(studio, lens)
  artCamera.copy(lens)
  lens.clearViewOffset()
}
export function draw(
  m: Match,
  dt: number,
  alpha: number,
  knife: number,
  finish: number,
  fov: number,
  bob: number,
  left: boolean,
  glove: number,
  gun?: Item,
  hands?: Item,
  legacy = false,
  knifeItem?: Item,
) {
  const world = worlds[m.sceneId]
  drawObjective(m, world)
  if (current !== m.sceneId) {
    if (current >= 0 && worlds[current]) releaseShadows(worlds[current])
    world.add(actors)
    current = m.sceneId
    for (const fx of impacts) {
      fx.life = 0
      fx.mesh.visible = false
    }
  }
  const p = m.player
  const watched = spectator(m, dt)
  const view = watched ?? p
  // Interpolate translations only. Mouse look stays current on every render.
  const lerp = T.MathUtils.lerp
  camera.position.set(
    lerp(view.lastX, view.x, alpha),
    watched
      ? lerp(view.lastY, view.y, alpha) + view.eye
      : lerp(p.lastY + m.lastStairOffset, p.y + m.stairOffset, alpha) + p.eye - Math.min(1, p.dead * 3) * 1.18,
    lerp(view.lastZ, view.z, alpha),
  )
  if (watched) camera.rotation.set(observer.pitch, observer.yaw, 0, 'YXZ')
  else camera.rotation.set(p.pitch + m.recoil, p.yaw + m.kickX, p.dead ? Math.min(p.dead, 0.45) : 0, 'YXZ')
  localLegs.forEach(op=>op.root.visible=false)
  body.root.visible=false
  if(style && p.hp && (p.pitch<-.3 || renderer.shadowMap.enabled)){
    let op=localLegs.get(style)
    if(!op){op=new Swat(style).lowerBody();localLegs.set(style,op);actors.add(op.root)}
    op.colors(uniform,trim)
    op.root.visible=true
    op.root.position.copy(camera.position)
    op.root.position.y-=p.eye
    op.root.rotation.y=p.yaw+Math.PI
    op.update(m.elapsed,p.ground?p.speed:0,0,0,(1.61-p.eye)/.59,{dt,yaw:p.yaw,vx:p.ground?p.vx:0,vz:p.ground?p.vz:0})
  } else if(!style && !watched) body.update(
    p,
    dt,
    m.hop || m.sceneId === 3 ? undefined : m.field,
    camera.position.x,
    camera.position.y - (p.eye - Math.min(1, p.dead * 3) * 1.18),
    camera.position.z,
    renderer.shadowMap.enabled,
  )
  const degrees = watched ? fov : fov - m.aim * (m.sniper && m.slot === 0 ? fov * 0.74 : 13)
  if (camera.fov !== degrees) {
    camera.fov = degrees
    camera.updateProjectionMatrix()
  }
  camera.updateMatrixWorld()
  let placed = 0
  const em = clamp(window.innerHeight * 0.0172, 12, 24)
  contacts.count = 0
  station.visible = !!m.horde
  if (m.horde) {
    const h = m.horde
    updateCrate(world,h.boxPhase)
    station.position.set(h.station.x, 0, h.station.z)
    lamp.material.emissive.setHex(h.underAttack ? 0xff2211 : 0x9fff32)
    lamp.material.emissiveIntensity = 2 + Math.sin(m.elapsed * 7)
    beacon.position.y = 2 + 0.1 * Math.sin(m.elapsed * 3)
  }
  remotes.forEach(op=>op.root.visible=false)
  guards.forEach((g, i) => {
    g.infected = false
    const a = m.actors[i + 1]
    g.root.visible = !!a && !(m.horde && !a.hp && a.dead > 1.2) && !(m.training.mode >= 2 && !a.hp)
    const tag = squad[i]
    let visibleTag = false
    if (hounds[i]) hounds[i].root.visible=false
    if (infected[i]) infected[i].root.visible = false
    if (m.horde && a && a.id >= m.horde.first) {
      if (!tag.hidden) tag.hidden = true
      lamps[i].visible = false
      g.root.visible = false
      if (!a.hp && a.dead > 1.2) return
      if (m.horde.isDog(a.id)) {
        if(!hounds[i]){hounds[i]=new Hound();actors.add(hounds[i].root)}
        hounds[i].update(a,dt,alpha)
        if(a.hp) contacts.setMatrixAt(contacts.count++,contact.makeTranslation(a.x,a.y+.005,a.z))
        return
      }
      if (!infected[i]) {
        infected[i] = new Infected()
        actors.add(infected[i].root)
      }
      const z = infected[i]
      z.root.visible = true
      z.update(a, m.elapsed, a.id === m.horde.boss, Math.max(0, a.cool - 0.72) * 2, alpha, m.horde.windup)
      if (a.hp) contacts.setMatrixAt(contacts.count++, contact.makeTranslation(a.x, a.y + 0.005, a.z))
      return
    }
    if (watched && watched === a) {
      g.root.visible = lamps[i].visible = false
      if (!tag.hidden) tag.hidden = true
      return
    }
    if (a && a.hp && m.friendly(view, a)) {
      anchor.set(a.x, a.y + 1.97, a.z).project(camera)
      if (anchor.z < 1 && anchor.z > 0 && Math.abs(anchor.x) < 0.97 && Math.abs(anchor.y) < 1 && m.visible(view, a)) {
        const x = anchor.x * parseFloat(canvas.style.width) * 0.5
        let y = anchor.y * parseFloat(canvas.style.height) * 0.5
        // Stack overlapping tags, including at the far end of a lane.
        for (let pass = 0; pass < placed; pass++)
          for (let j = 0; j < placed; j++)
            if (Math.abs(labelX[j] - x) < em * 6 && Math.abs(labelY[j] - y) < em * 1.35)
              y = labelY[j] + em * 1.5
        labelX[placed] = x
        labelY[placed++] = y
        visibleTag = true
        if (!tag.textContent) tag.textContent = 'BOT  ' + a.name
        tag.style.left = 'calc(50% + ' + x + 'px)'
        tag.style.top = 'calc(50% - ' + y + 'px)'
      }
    }
    if (tag.hidden === visibleTag) tag.hidden = !visibleTag
    if (a) g.setSide(a.side)
    if (!a) return
    g.root.position.set(lerp(a.lastX, a.x, alpha), lerp(a.lastY, a.y, alpha), lerp(a.lastZ, a.z, alpha))
    if (a.ground && a.hp) {
      const pos = g.root.position
      contacts.setMatrixAt(contacts.count++, contact.makeTranslation(pos.x, pos.y + 0.005, pos.z))
    }
    const look=peers.get(m)?.style || Number(!!peers.get(m)?.swat)
    if(i===0 && g.root.visible && m.online && look){
      let remoteOperator=remotes.get(look)
      if(!remoteOperator){remoteOperator=new Swat(look);remotes.set(look,remoteOperator);actors.add(remoteOperator.root)}
      g.root.visible=false
      const op=remoteOperator
      op.colors(peers.get(m)?.uniform,peers.get(m)?.trim)
      op.root.visible=true
      op.root.position.copy(g.root.position)
      const fall=a.hp?0:Math.min(1,a.dead*2.7)
      op.root.position.y+=fall*.19
      op.root.rotation.set(-fall*1.56,a.yaw+Math.PI,0,"YXZ")
      op.update(m.elapsed,a.speed,a.pitch,a.flash,clamp((1.61-a.eye)/.59,0,1),{dt,yaw:a.yaw,vx:a.vx,vz:a.vz})
      return
    }
    g.setDistance(camera.position.distanceTo(g.root.position) * Math.min(1, degrees / 63) * (lean ? 1.95 : 1))
    g.root.rotation.y = a.yaw + Math.PI // Mesh faces +Z, simulation faces -Z.
    lamps[i].visible = a.flash > 0.66
    g.update(dt, clamp(a.speed / 4, 0, 1), a.flash, Math.min(1, a.dead * 2.7),a)
  })
  for (const fx of impacts)
    if (fx.life > 0) {
      fx.life -= dt
      fx.mesh.scale.setScalar(Math.max(0, fx.life * 2.6))
      fx.mesh.visible = fx.life > 0
      fx.mesh.position.y += dt * 0.29
    }
  contacts.visible = contacts.count > 0
  if (contacts.visible) contacts.instanceMatrix.needsUpdate = true
  if (m.sceneId === 3 && tourSun && renderer.shadowMap.enabled) {
    // Follow the player in small increments. The level already has baked
    // architectural lighting, so only the moving operator needs a depth pass.
    const target = tourSun.target.position
    target.set(Math.round(p.x * 8) / 8, Math.round(p.y * 8) / 8, Math.round(p.z * 8) / 8)
    tourSun.position.copy(target).add(tourLightOffset)
  }
  if (m.hop && renderer.shadowMap.enabled) {
    // Keep a small pool of detailed shadows moving down the long course.
    // Shift in whole metres to avoid continuous depth-map shimmer.
    const light: T.DirectionalLight = world.userData.courseLight
    const z = Math.round(p.z) - 6
    light.target.position.z = z
    light.position.z = z + 8
  }
  drawDrops(m, actors, left)
  drawUtility(m,actors,!(renderer instanceof T.WebGLRenderer),dt===0&&m.elapsed===0)
  renderer.render(world, camera)
  if (!p.hp || m.scoped) return
  const key = [
    m.slot,
    knife,
    finish,
    m.primaryModel,
    kitRevision,craftRevision,
    m.loadout[m.slot]?.id,
    glove,
    m.side,
    legacy,
    gun?.id,
    gun?.wear,
    gun?.seed,
    hands?.id,
    hands?.wear,
    hands?.seed,
    knifeItem?.id,
    knifeItem?.wear,
    knifeItem?.seed,
    knifeItem?.souvenir,
    knifeItem?.exclusive,
  ].join('-')
  if (lastKey !== key) {
    weapon.set(
      m.slot,
      knife,
      finish,
      m.primaryModel,
      hands ? handPaint(hands.id) : glove,
      m.side,
      gun ? gunPaint(gun.id) : legacy ? -1 : 0,
      gun?.wear,
      hands?.wear,
      gun?.seed,
      hands?.seed,
      knifeItem,
      m.loadout[m.slot]?.id,
    )
    lastKey = key
  }
  const lower = clamp((-p.pitch - 0.87) / 0.54, 0, 1)
  weapon.root.position.y = -0.105 * lower
  weapon.root.position.x = (left ? -1 : 1) * 0.059 * lower
  weapon.setLeftHanded(left)
  weapon.update(dt, m.elapsed, {
    inspect: m.inspect,
    reload: m.reload,
    draw: m.draw,
    land: m.land * bob,
    kick: p.flash,
    actionTime: m.draw || p.cool<=0 ? -1 : m.spec(m.slot).interval-p.cool,
    speed: Math.min(1, p.speed / 6) * bob,
    aim: m.aim,
    swing: m.swing,
    heavy: m.heavy,
  })
  renderer.autoClear = false
  try {
    renderer.clearDepth()
    detail(weapon.activeModel,lean)
    renderer.render(hand, eyes)
  } finally {
    renderer.autoClear = true
  }
}

// Use squad selection time for first-use texture uploads. WebGPU manages
// its own upload lifecycle, but can still start decoding the same assets.
export function warmLoadout(id:string) {
  if (lean) return
  warmDetail(id,kitId(id),texture=>{
    if (renderer instanceof T.WebGLRenderer && !renderer.getContext().isContextLost())
      renderer.initTexture(texture)
  })
}
export function drawBriefing(map: number, stage: T.Scene, lens: T.PerspectiveCamera, picking: boolean) {
  const scene = worlds[map]
  const bg = new T.PerspectiveCamera(82, lens.aspect, 0.05, 120)
  bg.position.set(0, picking ? 4.15 : 4.75, map ? 20 : 16)
  bg.lookAt(0, picking ? 2 : 2.9, 0)
  if(map===10){bg.position.set(-17,16,22);bg.lookAt(0,1,0)}else if(map>=5){bg.position.set(7,7,15);bg.lookAt(0,2,0)}
  const show = current === map
  if (show) actors.visible = false
  try {
    renderer.render(scene, bg)
  } finally {
    if (show) actors.visible = true
  }
  stage.environment = studio.environment
  stage.environmentIntensity = 0.65
  renderer.autoClear = false
  try {
    renderer.clearDepth()
    renderer.render(stage, lens)
  } finally {
    renderer.autoClear = true
  }
}

import { createLineup } from './lineup'
let lastLineup = '',
  lastPhoto = ''
export function lineupPhoto(sides: number[], map: number) {
  if (!renderer) return ''
  const key = [style,uniform,trim].join('.')+'-'+map + '-' + sides.join('')
  if (key === lastLineup) return lastPhoto
  const stage = createLineup(sides, map)
  const size = renderer.getSize(new T.Vector2())
  try {
    renderer.setSize(1440, 378, false)
    renderer.render(stage.scene, stage.camera)
    const url = canvas.toDataURL('image/jpeg', 0.95)
    lastLineup = key
    lastPhoto = url
    return url
  } finally {
    renderer.setSize(size.x, size.y, false)
    stage.dispose()
  }
}
let tourSun: T.DirectionalLight | undefined
const tourLightOffset = new T.Vector3(6, 12, 4)
export function installExpedition(scene: T.Scene) {
  if (tourSun && tourSun.parent !== scene) tourSun.shadow.dispose()
  tourSun = scene.children.find((child): child is T.DirectionalLight => child instanceof T.DirectionalLight)
  if (tourSun) {
    const sun = tourSun
    sun.castShadow = true
    sun.shadow.mapSize.set(512, 512)
    Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 8, far: 20 })
    sun.shadow.camera.updateProjectionMatrix()
    sun.shadow.normalBias = 0.008
    sun.shadow.bias = -0.0003
    sun.shadow.radius = 1.4
    sun.shadow.intensity = 0.8
    scene.add(sun.target)
    for (const mesh of scene.children)
      if (mesh instanceof T.Mesh && mesh.material instanceof T.MeshStandardMaterial) mesh.receiveShadow = true
  }
  worlds[3] = scene
  current = -1
}

// Compile the real game lighting and weapons before the first round, when
// a player is still on the briefing. Keep the active MSAA and shadow settings.
export async function primeMatch(m:Match, knife:number, finish:number, glove:number,
  hands:Item|undefined, blade:Item|undefined, gunFor:(slot:number)=>[Item|undefined,boolean],
  left:boolean, valid:()=>boolean) {
  const backend=renderer
  if (!(backend instanceof T.WebGLRenderer)) return
  const scene=worlds[m.sceneId]
  const slot=m.slot
  for(const next of (slot===1?[2,0,1]:[2,1,0])){
    if(!valid())return
    const [gun,legacy]=gunFor(next)
    m.slot=next
    const scissor=backend.getScissor(new T.Vector4())
    const clipped=backend.getScissorTest()
    try{
      // Compile and warm vertex buffers, morph textures and shadow programs.
      // Limit fragments to one pixel on the default target behind the overlay.
      backend.setScissor(0,0,1,1)
      backend.setScissorTest(true)
      draw(m,0,0,knife,finish,70,0,left,glove,gun,hands,legacy,blade)
    } finally {
      m.slot=slot
      backend.setScissor(scissor)
      backend.setScissorTest(clipped)
    }
    if(next===2)await backend.compileAsync(scene,camera)
    await backend.compileAsync(hand,eyes)
    await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()))
  }
}
