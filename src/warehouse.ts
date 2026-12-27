import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { depotBoxes, shops } from './depot'
import { fitSun, finish } from './surface'

const pi = Math.PI,
  steel = 0x394955,
  iron = 0x202934,
  yellow = 0xe59b37,
  red = 0xac3f2d,
  cyan = 0x64f9ff,
  white = 0xf2eee0
function canvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c.getContext('2d')!
}
function map(ctx: CanvasRenderingContext2D) {
  const t = new T.CanvasTexture(ctx.canvas)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  t.wrapS = t.wrapT = T.RepeatWrapping
  return t
}
export function buildWarehouse(world: T.Scene) {
  let seed = 96171
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  world.background = new T.Color(0x71849b)
  world.fog = new T.FogExp2(0x627789, 0.026)
  const sun = new T.DirectionalLight(0xffc28f, 2.3)
  sun.position.set(16, 21, 12)
  fitSun(sun, 18, 22, 10, 1536, 1.3)
  const rim = new T.DirectionalLight(0x8ddaff, 1.13)
  rim.position.set(-6, 7, -10)
  world.add(sun, rim, new T.HemisphereLight(0xcbe0fb, 0x635459, 1.24))
  const batches: T.BufferGeometry[][] = [[], [], []]
  const grain = canvas(512, 512)
  grain.fillStyle = '#eee'
  grain.fillRect(0, 0, 512, 512)
  for (let scale = 4; scale <= 512; scale *= 2) {
    const noise = canvas(scale, scale),
      data = noise.createImageData(scale, scale)
    for (let k = 0; k < data.data.length; k += 4) {
      const shade = rand() * 255
      data.data.set([shade, shade, shade, 255], k)
    }
    noise.putImageData(data, 0, 0)
    grain.globalAlpha = scale === 512 ? 0.22 : 0.052
    grain.drawImage(noise.canvas, 0, 0, 512, 512)
  }
  for (let i = 0; i < 1100; i++) {
    grain.fillStyle = rand() < 0.4 ? '#fff' : '#392a22'
    grain.globalAlpha = rand() * 0.24
    grain.fillRect(rand() * 512, rand() * 512, rand() * 2, rand() * 14)
  }
  const tex = map(grain)
  function put(
    g: T.BufferGeometry,
    color: number,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
    mode = 0,
  ) {
    g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z)
    const p = g.attributes.position,
      n = g.attributes.normal,
      c = new T.Color(color)
    const colors = new Float32Array(p.count * 3)
    for (let i = 0; i < p.count; i++) {
      const xx = p.getX(i),
        yy = p.getY(i),
        zz = p.getZ(i)
      g.attributes.uv.setXY(
        i,
        (Math.abs(n.getX(i)) > 0.7 ? zz : xx) * 0.35,
        (Math.abs(n.getY(i)) > 0.7 ? zz : yy) * 0.35,
      )
      const shade = mode === 2 ? 1 : (0.64 + 0.36 * Math.min(1, yy * 2.1)) * (zz < 7 ? 0.79 : 1)
      colors.set([c.r * shade, c.g * shade, c.b * shade], 3 * i)
    }
    g.setAttribute('color', new T.BufferAttribute(colors, 3))
    batches[mode].push(g)
  }
  function box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: number,
    mode = 0,
    rz = 0,
    ry = 0,
  ) {
    put(new T.BoxGeometry(w, h, d), c, x, y, z, 0, ry, rz, mode)
  }
  function pipe(x: number, y: number, z: number, r: number, l: number, color: number, axis = 'y', mode = 0) {
    put(
      new T.CylinderGeometry(r, r, l, 16),
      color,
      x,
      y,
      z,
      axis === 'z' ? pi / 2 : 0,
      0,
      axis === 'x' ? pi / 2 : 0,
      mode,
    )
  }
  function sign(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    yaw: number,
    text: string,
    color = '#ffbb55',
    gun = '',
  ) {
    const ctx = canvas(768, 256)
    ctx.fillStyle = '#111d27'
    ctx.fillRect(0, 0, 768, 256)
    ctx.strokeStyle = ctx.fillStyle = color
    ctx.lineWidth = 6
    ctx.strokeRect(7, 7, 754, 242)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = '900 ' + (gun ? 58 : 149) + 'px sans-serif'
    ctx.fillText(text, 384, gun ? 205 : 134, 710)
    if (gun) {
      const designs: Record<string, string> = {
        rif_ak47:
          'M138 72H200L208 45H216V66H312L325 50H457L477 69L620 85V134L505 97H444L462 149H432L412 97H392Q382 139 353 163L316 148Q343 124 347 96H312V86H138Z',
        shot_nova:
          'M108 56H390V49H478V61H508L647 96V147L516 100H457L478 143H447L423 98H339V112H201V87H121V74H108Z',
        mach_m249:
          'M108 67H208V47H286L309 29H427V45H490V58L637 79V127L502 89H460L470 145H438L414 88H386V152H291V88H108Z',
        smg_mp5sd:
          'M147 60H260V51H310V34H329V48H468V38H485V58H567L605 67V129H581L565 84H475L493 140H456L441 85H383Q382 124 397 149H367Q348 122 349 85H147Z',
      }
      ctx.lineJoin = 'round'
      ctx.stroke(new Path2D(designs[gun]))
    }
    const mesh = new T.Mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({ map: map(ctx), toneMapped: false }),
    )
    mesh.position.set(x, y, z)
    mesh.rotation.y = yaw
    world.add(mesh)
  }
  // A single floor atlas bakes occlusion and work-light spill into the traffic lanes.
  const floor = canvas(1536, 1872)
  floor.fillStyle = '#525960'
  floor.fillRect(0, 0, 1536, 1872)
  floor.save()
  floor.scale(1536 / 36, 1872 / 44)
  floor.translate(18, 22)
  floor.fillStyle = '#656662'
  floor.fillRect(-18, 7, 36, 15)
  for (let i = -22; i <= 22; i += 3) {
    floor.fillStyle = '#383f43'
    floor.fillRect(-18, i, 36, 0.026)
    floor.fillRect(i, -22, 0.024, 44)
  }
  for (const s of [-1, 1]) {
    for (const x of [5.7, 10.35, 16.9]) ((floor.fillStyle = '#eeb459'), floor.fillRect(s * x, -20, 0.094, 25))
    for (let z = -20; z < 20; z += 2) ((floor.fillStyle = '#c7b792'), floor.fillRect(s * 2.66, z, 0.11, 1.12))
    for (let z = 9; z < 22; z += 3)
      ((floor.fillStyle = '#d5cdb6'), floor.fillRect(s > 0 ? 10 : -17, z, 7, 0.09))
  }
  for (const b of depotBoxes) {
    floor.shadowBlur = 44
    floor.shadowColor = '#030918'
    floor.fillStyle = '#171a22'
    floor.fillRect(b.x - b.w / 2, b.z - b.d / 2, b.w, b.d)
  }
  floor.shadowBlur = 0
  function pool(x: number, z: number, r: number, col: string) {
    const g = floor.createRadialGradient(x, z, 0, x, z, r)
    g.addColorStop(0, col)
    g.addColorStop(1, '#0000')
    floor.fillStyle = g
    floor.fillRect(x - r, z - r, r * 2, r * 2)
  }
  for (const z of [-17, -8, 1]) for (const x of [-13, 0, 13]) pool(x, z, 6, '#b3f5ff66')
  for (const q of shops) pool(q.x, q.z, 3.4, q.id === 'forge' ? '#bf63ffbb' : '#55ffff88')
  for (const x of [-9, 9]) pool(x, 7, 5, '#ff6b3566')
  floor.restore()
  for (let i = 0; i < 23000; i++) {
    floor.fillStyle = rand() < 0.5 ? '#1117' : '#fff4'
    floor.fillRect(rand() * 1536, rand() * 1872, rand() * 3, rand() * 2)
  }
  const slab = new T.Mesh(
    new T.PlaneGeometry(36, 44).rotateX(-pi / 2),
    new T.MeshStandardMaterial(finish(map(floor), 0.71, 0.015, tex, 12)),
  )
  slab.receiveShadow = true
  world.add(slab)
  // Concrete dado, high factory glazing, ribs, cargo doors and a loading apron.
  for (const s of [-1, 1]) {
    box(s * 18.16, 4, -7.5, 0.32, 8, 29, 0x849198, 1)
    box(s * 18.19, 2.1, 14.5, 0.38, 4.2, 15, 0x666a72, 1)
    box(s * 17.99, 1.12, -7.5, 0.025, 2.24, 29, 0x3d636b, 1)
    box(s * 17.96, 2.27, -7.5, 0.04, 0.105, 29, yellow, 1)
    for (let z = -21; z <= 6; z += 3) {
      box(s * 17.93, 5.68, z, 0.08, 1.91, 2.75, 0x819fae, 2)
      for (let k = -1; k <= 1; k++) box(s * 17.85, 5.68, z + k * 0.87, 0.07, 2.02, 0.045, iron, 1)
      box(s * 17.79, 5.64, z, 0.1, 0.057, 3, iron, 1)
      box(s * 17.88, 3.95, z + 1.45, 0.21, 7.9, 0.16, steel)
    }
    box(0, s < 0 ? 4 : 2.1, s * 22.2, 36, s < 0 ? 8 : 4.2, 0.4, 0x76828a, 1)
    for (let x = -16; x <= 16; x += 4) {
      box(x, 2, s * 21.95, 0.23, 4, 0.17, steel)
      box(x, 0.76, s * 21.86, 0.25, 1.52, 0.1, yellow)
    }
    for (const z of [-16, -5, 4]) {
      pipe(s * 17.77, 3.66, z, 0.11, 3.8, red, 'z')
      for (let i = -1; i <= 1; i++) pipe(s * 17.77, 3.66, z + i, 0.134, 0.07, steel, 'z')
    }
    for (const x of [9 * s]) {
      box(x, 6.2, 7, 6, 3.6, 0.4, steel)
      for (let i = 0; i < 18; i++) box(x, 4.5 + i * 0.19, 7, 5.98, 0.11, 0.46, 0x66717a)
      for (const dir of [-1, 1]) {
        sign(
          x,
          5.23,
          7 + dir * 0.25,
          3.6,
          0.77,
          dir === 1 ? 0 : pi,
          dir === 1 ? 'RECEIVING' : 'YARD   ' + (s === 1 ? '02' : '01'),
        )
        box(x, 4.31, 7 + dir * 0.2, 5.8, 0.064, 0.09, 0xff7136, 2)
        box(x + dir * 3.06, 2.16, 7, 0.18, 4.32, 0.56, yellow)
        for (let i = 0; i < 8; i++) box(x + dir * 3.06, 0.25 + i * 0.5, 7, 0.185, 0.21, 0.57, iron)
      }
    }
    for (let i = 0; i < 10; i++) {
      const h = 4 + rand() * 9
      box(s * (24 + rand() * 6), h / 2, 9 + i * 2.9, 5, h, 7, 0x455866, 1)
      box(-23 + i * 5, h / 2, 31 + rand() * 4, 5.3, h, 5, 0x39495e, 1)
    }
    pipe(s * 11, 10, 30, 0.59, 20, 0x5a5c61, 'y', 1)
    for (let j = 0; j < 4; j++) pipe(s * 11, 19 - j * 1.2, 30, 0.61, 0.57, red, 'y', 1)
    box(s * 9, 2.1, -21.9, 6.1, 4.2, 0.15, steel)
    for (let j = 0; j < 20; j++) box(s * 9, 0.13 + j * 0.2, -21.79, 5.91, 0.096, 0.14, 0x75858c)
    sign(s * 9, 5, -21.7, 4.7, 1.18, 0, s < 0 ? 'A   /   01' : 'B   /   02')
  }
  sign(0, 4, -21.65, 6.1, 1.4, 0, 'OVERDRIVE', '#efaaff')
  sign(0, 3.4, 21.92, 5, 1, pi, 'NO EXIT', '#ff775f')
  for (let z = -21; z < 8; z += 4.5) {
    box(0, 7.92, z, 36, 0.17, 4.52, 0x35404a, 1)
    for (const y of [6.44, 7.61]) box(0, y, z, 36, 0.14, 0.19, steel, 1)
    for (let i = 0; i < 24; i++)
      box(-17.25 + i * 1.5, 7.02, z, 1.89, 0.093, 0.092, steel, 1, (i % 2 === 0 ? 1 : -1) * 0.67)
    for (const x of [-13, 0, 13]) {
      box(x, 6.19, z, 3.42, 0.24, 0.68, iron, 1)
      for (const s of [-1, 1]) box(x, 6.03, z + s * 0.19, 3.18, 0.088, 0.115, 0xb7edff, 2)
    }
  }
  for (const x of [-16, -8, 8, 16]) pipe(x, 6.81, -7.5, 0.11, 29, red, 'z', 1)
  // Industrial props use the exact extents of the collision solids.
  for (const { x, z, w, h, d, kind } of depotBoxes) {
    if (kind === 'generator') continue
    if (kind === 'wall') {
      box(x, h / 2, z, w, h, d, 0x75828b, 1)
      box(x, 1.11, z, w, 2.22, d + 0.025, 0x375766, 1)
      for (let u = 0.2; u < w; u += 0.4) box(x - w / 2 + u, 5.17, z, 0.068, 5.62, d + 0.056, steel, 1)
      if (x === 0) {
        sign(x, 3.61, z - 0.25, 6.8, 1.31, pi, 'LOADING  /  07')
        sign(x, 4.31, z + 0.25, 7, 1.46, 0, 'DEPOT   17')
      }
    } else if (kind === 'rack') {
      box(x, 1.98, z, w - 0.47, 3.91, d - 0.28, iron)
      for (let row = 0; row < 3; row++) {
        const y = 0.03 + row * 1.33
        box(x, y + 0.077, z, w, 0.154, d, red)
        for (let i = 0; i < 6; i++) {
          const zz = z - 4.15 + i * 1.66
          box(
            x,
            y + 0.69,
            zz,
            w - 0.24,
            1.04,
            1.55,
            [0xae875a, 0xb3997b, 0x52727b, 0x8f6950][Math.floor(rand() * 4)],
          )
          for (const s of [-1, 1]) box(x, y + 0.69, zz + s * 0.43, w - 0.21, 1.07, 0.05, iron)
        }
      }
      for (const s of [-1, 1])
        for (let i = 0; i <= 4; i++) box(x + s * 1.42, 2, z - 4.92 + i * 2.46, 0.15, 4, 0.145, steel)
      for (const s of [-1, 1])
        sign(x, 2.09, z + s * (d / 2 + 0.02), 2.19, 0.82, s === 1 ? 0 : pi, x < 0 ? 'A-01' : 'B-02')
    } else if (kind === 'crate') {
      box(x, h / 2, z, w - 0.1, h - 0.1, d - 0.1, 0xb79468)
      for (const s of [-1, 1]) {
        box(x + s * (w / 2 - 0.22), h / 2, z, 0.14, h, d, steel)
        box(x, h / 2, z + s * (d / 2 - 0.21), w, h, 0.13, steel)
        box(x, h / 2 + s * (h / 2 - 0.19), z, w, 0.16, d, 0x876346)
      }
      sign(x, h * 0.56, z + d / 2 + 0.01, 0.91, 0.33, 0, 'CARGO')
    } else if (kind === 'forge') {
      box(x, 1.12, z, w, 2.24, d, iron)
      box(x, 1.17, z + 0.81, 2.11, 1.23, 0.048, 0x593879)
      for (const s of [-1, 1]) {
        box(x + s * 1.16, 1.2, z, 0.25, h, d + 0.14, 0x775883)
        box(x + s * 1.16, 1.27, z + 0.883, 0.077, 2, 0.036, 0xec85ff, 2)
        for (let j = 0; j < 6; j++)
          box(x + s * 0.81, 0.77 + 0.15 * j, z + 0.882, 0.22, 0.056, 0.11, 0xedaaff, 2)
      }
      box(x, 0.65, z + 0.85, 2, 0.16, 0.35, steel)
      box(x, 0.61, z + 1.03, 1.94, 0.04, 0.02, 0xca94ff, 2)
      pipe(x, 1.24, z + 0.869, 0.46, 0.12, iron, 'z')
      put(new T.TorusGeometry(0.36, 0.034, 6, 32), 0xea89ff, x, 1.24, z + 0.94, 0, 0, 0, 2)
      for (const s of [-1, 1]) box(x + s * 0.084, 1.24, z + 0.94, 0.08, 0.27, 0.064, 0xffffff, 2, s * 0.75)
      sign(
        x,
        2.04,
        z + 0.86,
        2.05,
        0.45,
        0,
        'OVERDRIVE   /   ' + shops.find((q) => q.id === 'forge')!.price,
        '#ed9eff',
      )
    } else if (kind === 'van') {
      box(x, 0.64, z, 2.5, 0.6, 5.83, iron)
      box(x, 1.6, z + 0.87, 2.53, 1.84, 4.12, 0xc3c6bc)
      box(x, 1.41, z - 1.49, 2.49, 1.7, 1.64, 0xd0cfc0)
      box(x, 1.06, z - 2.49, 2.52, 0.69, 0.91, 0xc7c9bc)
      box(x, 1.88, z - 2.337, 2.25, 0.78, 0.12, 0x263945)
      box(x, 0.94, z - 2.965, 1.41, 0.48, 0.06, iron)
      for (let i = 0; i < 5; i++) box(x, 0.78 + i * 0.08, z - 3, 1.3, 0.027, 0.028, 0x9cabae)
      for (const s of [-1, 1]) {
        box(x + s * 0.98, 1.09, z - 2.978, 0.41, 0.23, 0.05, 0xffdf9c, 2)
        box(x + s * 1.27, 1.85, z - 1.71, 0.036, 0.71, 1.03, 0x243743)
        box(x + s * 1.27, 1.33, z + 0.28, 0.025, 0.203, 5.15, red)
        box(x + s * 0.58, 1.57, z + 2.95, 1.09, 1.73, 0.06, 0x979d9d)
        box(x + s * 0.58, 1.96, z + 2.99, 0.89, 0.51, 0.03, 0x28363a)
        box(x + s * 1.18, 1.13, z + 2.965, 0.14, 0.55, 0.07, 0xff2411, 2)
        sign(x + s * 1.289, 1.82, z + 0.83, 2.88, 0.61, (s * pi) / 2, 'FIELD  SERVICES', '#e9e8d9')
        for (const v of [-1, 1]) {
          pipe(x + s * 1.13, 0.47, z + v * 1.95, 0.47, 0.33, 0x12161a, 'x')
          pipe(x + s * 1.31, 0.47, z + v * 1.95, 0.272, 0.039, 0x858887, 'x')
          pipe(x + s * 1.34, 0.47, z + v * 1.95, 0.13, 0.04, iron, 'x')
        }
      }
      box(x, 2.54, z - 0.78, 1.44, 0.12, 0.36, iron)
      for (const s of [-1, 1])
        box(x + s * 0.48, 2.64, z - 0.78, 0.46, 0.113, 0.29, s < 0 ? 0xff3922 : 0x398bff, 2)
    }
  }
  for (const q of shops)
    if (q.id !== 'forge') {
      sign(q.x, 1.56, q.z, 3.1, 1.24, q.yaw, q.label + '    /    ' + q.price, '#79ffff', q.id)
      box(q.x, 2.29, q.z, 3.12, 0.066, 0.08, cyan, 2, 0, q.yaw)
    }
  const solid = new T.MeshStandardMaterial({ ...finish(tex, 0.76, 0.012), vertexColors: true })
  batches.forEach((arr, i) => {
    const mesh = new T.Mesh(
      mergeGeometries(arr),
      i === 2 ? new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false }) : solid,
    )
    mesh.castShadow = i === 0
    mesh.receiveShadow = i !== 2
    world.add(mesh)
  })
}
