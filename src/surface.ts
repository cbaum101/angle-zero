import * as T from 'three'

// Store height (red) and roughness (green) together in a linear RG8 texture.
// Only the colour canvas goes through the sRGB transfer function. Mask inputs
// are raw brush values, not a second colour sample converted to linear RGB.
export function finish(
  map: T.CanvasTexture,
  roughness: number,
  bumpScale: number,
  relief = map,
  tiles = 1,
): T.MeshStandardMaterialParameters {
  const canvas = relief.image as HTMLCanvasElement
  const { width, height } = canvas
  const pixels = canvas.getContext('2d')!.getImageData(0, 0, width, height).data
  const rg = new Uint8Array(2 * width * height)
  // Local contrast highlights grain, aggregate and recessed mortar without
  // converting painted lighting gradients into large changes of slope.
  let seed = 72074
  for (let y = 0; y < height; y++) {
    const base = y * width
    const up = ((y + height - 2) % height) * width
    const down = ((y + 2) % height) * width
    // DataTexture rows run bottom to top, unlike CanvasTexture inputs.
    let i = (height - 1 - y) * width * 2
    for (let x = 0; x < width; x++) {
      const j = base + x
      const value = pixels[4 * j]
      const row = pixels[4 * (base + ((x + width - 2) % width))] + pixels[4 * (base + ((x + 2) % width))]
      const column = pixels[4 * (up + x)] + pixels[4 * (down + x)]
      const grain = value - (row + column) * 0.25
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      const grit = (seed >>> 24) / 255 - 0.5
      rg[i++] = T.MathUtils.clamp(80 + value * 0.35 + grain * 0.63 + grit * 22, 0, 255)
      // The peaks are polished and catch a slightly tighter highlight.
      rg[i++] = T.MathUtils.clamp(roughness * 255 - grain * 0.72 - grit * 37, 66, 255)
    }
  }
  const data = new T.DataTexture(rg, width, height, T.RGFormat)
  data.colorSpace = T.NoColorSpace
  data.wrapS = data.wrapT = T.RepeatWrapping
  data.repeat.set(tiles, tiles)
  data.magFilter = T.LinearFilter
  data.minFilter = T.LinearMipmapLinearFilter
  data.generateMipmaps = true
  data.anisotropy = 2
  data.needsUpdate = true
  return { map, roughness: 1, roughnessMap: data, ...(bumpScale ? { bumpMap: data, bumpScale } : {}) }
}

// Fit the directional shadow to the playing field instead of the skyline.
// Use world-space texel width to keep contact offset consistent across maps.
export function fitSun(
  sun: T.DirectionalLight,
  halfWidth: number,
  halfDepth: number,
  ceiling: number,
  resolution: number,
  softness: number,
  floor = 0,
) {
  const shadow = sun.shadow
  const camera = shadow.camera
  camera.position.copy(sun.position)
  camera.lookAt(sun.target.position)
  camera.updateMatrixWorld()
  const padding = 0.55
  const bounds = new T.Box3(new T.Vector3(-halfWidth, floor, -halfDepth), new T.Vector3(halfWidth, ceiling, halfDepth))
    .applyMatrix4(camera.matrixWorldInverse)
    .expandByScalar(padding)
  const w = bounds.max.x - bounds.min.x
  const h = bounds.max.y - bounds.min.y
  camera.left = bounds.min.x
  camera.right = bounds.max.x
  camera.bottom = bounds.min.y
  camera.top = bounds.max.y
  camera.near = Math.max(0.1, -bounds.max.z)
  camera.far = -bounds.min.z
  camera.updateProjectionMatrix()
  const height = Math.ceil((resolution * h) / (w * 64)) * 64
  shadow.mapSize.set(resolution, height)
  const texel = w / resolution
  shadow.normalBias = 0.76 * texel
  shadow.bias = (-0.32 * texel) / (camera.far - camera.near)
  shadow.radius = softness
  sun.castShadow = true
}

// Bake a narrow ambient penumbra around architecture on flat sand maps.
// One ground decal per map, no extra light or render target per prop.
export function sandContacts(
  world: T.Scene,
  cover: { x: number; z: number; w: number; d: number; h: number }[],
  width: number,
  depth: number,
) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const c = canvas.getContext('2d')!
  c.scale(512 / width, 512 / depth)
  c.translate(width / 2, depth / 2)
  c.fillStyle = '#100d1a'
  for (const { x, z, w, h, d } of cover) {
    for (let i = 1; i <= 12; i++) {
      const r = (0.4 + Math.min(0.85, h * 0.18)) * (i / 12) ** 1.5
      c.globalAlpha = 0.068 * (1 - i / 14)
      c.beginPath()
      c.roundRect(x - w / 2 - r, z - d / 2 - r, w + 2 * r, d + 2 * r, r)
      c.fill()
    }
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const shade = new T.Mesh(
    new T.PlaneGeometry(width, depth).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
  )
  world.add(shade)
}
