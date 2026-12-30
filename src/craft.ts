import * as T from 'three'
import { DecalGeometry } from 'three/addons/geometries/DecalGeometry.js'
type Pin = { mesh: number; p: number[]; q: number[] }
type Stamp = { src: string; size: number; angle: number; pin?: Pin }
type Craft = { name: string; slots: Stamp[] }
const fresh = (): Craft => ({
  name: '',
  slots: Array.from({ length: 5 }, (_, i) => ({ src: '', size: i === 4 ? 85 : 57, angle: 0 })),
})
let owner = ''
export function craftOwner(name: string) {
  owner = name
}
const storage = (key: string) => 'az-art18/' + JSON.stringify([owner, key])
export function readCraft(key: string): Craft {
  try {
    const c = JSON.parse(localStorage.getItem(storage(key)) || 'null')
    if (
      c?.slots?.length === 5 &&
      typeof c.name === 'string' &&
      c.slots.every(
        (s: Stamp) =>
          s &&
          typeof s.src === 'string' &&
          (!s.src || /^data:image\/(webp|png);base64,/.test(s.src)) &&
          s.size > 0 &&
          s.size <= 200 &&
          Number.isFinite(s.angle),
      )
    )
      return c
  } catch {}
  return fresh()
}
export let craftRevision = 0
const meshes = (gun: T.Object3D) => {
  const parts: T.Mesh[] = []
  gun.traverse((m) => {
    if (m instanceof T.Mesh && !m.userData.art && !m.userData.pulse) parts.push(m)
  })
  return parts
}
export function clearArt(gun: T.Object3D, slot = -1) {
  const old: T.Mesh[] = []
  gun.traverse((m) => {
    if (m instanceof T.Mesh && m.userData.art && (slot < 0 || m.userData.slot === slot)) old.push(m)
  })
  for (const m of old) {
    m.removeFromParent()
    m.geometry.dispose()
    const ink = m.material as T.MeshBasicMaterial
    ink.map?.dispose()
    ink.dispose()
  }
}
export function decorate(gun: T.Object3D, c: Craft, only = -1) {
  clearArt(gun, only)
  const parts = meshes(gun)
  c.slots.forEach(({ src, size, angle, pin }, i) => {
    if ((only >= 0 && only !== i) || !src || !pin) return
    const part = parts[pin.mesh]
    if (!part) return
    // Project in the struck mesh's coordinates so the magazine and slide can move independently.
    const proxy = new T.Mesh(part.geometry, part.material)
    const q = new T.Quaternion()
      .fromArray(pin.q)
      .multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), (angle * Math.PI) / 180))
    const w = size / 1000
    const geometry = new DecalGeometry(
      proxy,
      new T.Vector3().fromArray(pin.p),
      new T.Euler().setFromQuaternion(q),
      new T.Vector3(w, i === 4 ? w / 5 : w, Math.min(0.026, w * 0.48)),
    )
    const map = new T.TextureLoader().load(src)
    map.colorSpace = T.SRGBColorSpace
    const ink = new T.MeshBasicMaterial({
      map,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2 - i,
      alphaTest: 0.025,
    })
    const decal = new T.Mesh(geometry, ink)
    decal.userData = { art: true, slot: i }
    decal.renderOrder = 30 + i
    part.add(decal)
  })
}
function tag(name: string) {
  if (!name.trim()) return ''
  const c = document.createElement('canvas')
  c.width = 640
  c.height = 128
  const g = c.getContext('2d')!
  g.fillStyle = '#101820'
  g.fillRect(0, 0, 640, 128)
  g.strokeStyle = '#e6bb72'
  g.lineWidth = 8
  g.strokeRect(5, 5, 630, 118)
  g.fillStyle = '#fff1ce'
  g.font = 'bold 76px sans-serif'
  g.textAlign = 'center'
  g.fillText(name, 320, 90, 584)
  return c.toDataURL()
}
async function sticker(file: File) {
  const image = new Image(),
    url = URL.createObjectURL(file)
  try {
    image.src = url
    await image.decode()
    const c = document.createElement('canvas')
    c.width = c.height = 256
    const scale = 256 / Math.max(image.naturalWidth, image.naturalHeight)
    const w = image.naturalWidth * scale,
      h = image.naturalHeight * scale
    c.getContext('2d')!.drawImage(image, (256 - w) / 2, (256 - h) / 2, w, h)
    return c.toDataURL('image/webp', 0.9)
  } finally {
    URL.revokeObjectURL(url)
  }
}
let close: (() => void) | undefined
export function cancelCraft() {
  if (close) {
    close()
    return true
  }
  return false
}
export function editor(key: string, gun: T.Object3D, camera: T.Camera, area: HTMLElement) {
  cancelCraft()
  const root = document.getElementById('armory')!,
    panel = document.createElement('div')
  const c = readCraft(key)
  let slot = 0,
    live = true
  root.classList.add('crafting')
  panel.id = 'craft18'
  root.append(panel)
  panel.innerHTML = `<small>ARSENAL &nbsp; / &nbsp; CRAFTS</small><h2>Customize gun</h2>
 <strong>Stickers</strong><div id="slots18">${[1, 2, 3, 4].map((n) => '<button aria-label="Sticker ' + n + '">' + n + '</button>').join('')}</div>
 <input type="file" accept="image/*" hidden><div class="tools18"><button id="upload18">Upload image</button><button id="erase18">Remove</button></div>
 <label>Name tag<input type="text" placeholder="Name your gun" maxlength="24"></label>
 <label>Size<input type="range" min="10" max="180"></label><label>Rotation<input type="range" min="-180" max="180"></label>
 <p role="status"></p><button id="save18">Save craft</button><button id="cancel18">Cancel</button><small>Saved on this browser · One craft per team and gun</small>`
  const [file, name, size, angle] = panel.querySelectorAll('input')
  const slots = [...panel.querySelectorAll<HTMLButtonElement>('#slots18 button')]
  const status = panel.querySelector('p')!,
    upload = panel.querySelector<HTMLButtonElement>('#upload18')!
  name.value = c.name
  function select(i: number) {
    slot = i
    const s = c.slots[i]
    slots.forEach((b, j) => {
      b.setAttribute('aria-pressed', String(j === i))
      b.style.backgroundImage = c.slots[j].src ? 'url(' + c.slots[j].src + ')' : ''
      b.textContent = c.slots[j].src ? '' : String(j + 1)
    })
    upload.disabled = i === 4
    name.classList.toggle('active', i === 4)
    size.value = String(s.size)
    angle.value = String(s.angle)
    status.textContent =
      'Click the gun to place ' + (i === 4 ? 'your tag' : 'sticker ' + (i + 1)) + '. Drag to rotate the gun.'
  }
  function place(x: number, y: number) {
    const s = c.slots[slot],
      ray = new T.Raycaster(),
      parts = meshes(gun)
    ray.setFromCamera(new T.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), camera)
    const hit = ray.intersectObjects(parts, false)[0]
    if (!hit?.face) return false
    const part = hit.object as T.Mesh
    const normal = hit.face.normal.clone()
    const up = new T.Vector3(0, 1, 0).transformDirection(part.matrixWorld.clone().invert())
    const q = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(normal, new T.Vector3(), up))
    s.pin = { mesh: parts.indexOf(part), p: part.worldToLocal(hit.point).toArray(), q: q.toArray() }
    return true
  }
  function redraw() {
    const s = c.slots[slot]
    if (s.src && !s.pin) {
      const box = area.getBoundingClientRect()
      const dx = [-0.14, -0.035, 0.065, 0.16, 0.04][slot]
      const y = slot === 4 ? 0.375 : 0.414 - dx * 0.1
      for (const dy of [0, -0.045, 0.045, -0.09, 0.09, 0.15, 0.22, -0.16]) {
        if (place(box.left + box.width * (0.5 + dx), box.top + box.height * (y + dy))) break
      }
    }
    decorate(gun, c, slot)
    select(slot)
    if (s.src && !s.pin) status.textContent = 'Click a solid part of the gun to place it.'
  }
  slots.forEach((b, i) => (b.onclick = () => select(i)))
  upload.onclick = () => file.click()
  file.onchange = async () => {
    const f = file.files?.[0],
      i = slot
    if (!f || i === 4) return
    file.value = ''
    try {
      const src = await sticker(f)
      if (!live) return
      c.slots[i].src = src
      slot = i
      redraw()
    } catch {
      status.textContent = 'Image could not be read. Try PNG, JPEG or WebP.'
    }
  }
  name.onfocus = name.onclick = () => select(4)
  name.oninput = () => {
    slot = 4
    c.name = name.value
    c.slots[4].src = tag(c.name)
    redraw()
  }
  size.oninput = angle.oninput = () => {
    const s = c.slots[slot]
    s.angle = +angle.value
    s.size = +size.value
    redraw()
  }
  panel.querySelector<HTMLButtonElement>('#erase18')!.onclick = () => {
    if (slot === 4) c.name = name.value = ''
    c.slots[slot] = fresh().slots[slot]
    redraw()
  }
  let x = 0,
    y = 0
  const down = (e: PointerEvent) => {
    x = e.clientX
    y = e.clientY
  }
  const up = (e: PointerEvent) => {
    if (e.button || Math.hypot(e.clientX - x, e.clientY - y) > 4) return
    if (!c.slots[slot].src) {
      status.textContent = 'Upload an image or enter a name first.'
      return
    }
    if (place(e.clientX, e.clientY)) redraw()
    else status.textContent = 'Missed the surface. Click directly on the gun.'
  }
  area.addEventListener('pointerdown', down)
  area.addEventListener('pointerup', up)
  close = () => {
    live = false
    close = undefined
    area.removeEventListener('pointerdown', down)
    area.removeEventListener('pointerup', up)
    panel.remove()
    root.classList.remove('crafting')
    decorate(gun, readCraft(key))
  }
  panel.querySelector<HTMLButtonElement>('#cancel18')!.onclick = cancelCraft
  panel.querySelector<HTMLButtonElement>('#save18')!.onclick = () => {
    const pending = c.slots.findIndex((s) => s.src && !s.pin)
    if (pending >= 0) {
      select(pending)
      status.textContent = 'Place this on the gun first.'
      return
    }
    try {
      localStorage.setItem(storage(key), JSON.stringify(c))
    } catch {
      status.textContent = 'Browser storage full or disabled. Craft was not saved.'
      return
    }
    craftRevision++
    cancelCraft()
    const button = document.getElementById('customize18')!
    button.textContent = 'Craft saved ✓'
    setTimeout(() => (button.textContent = 'Customize gun'), 1600)
  }
  select(0)
}
