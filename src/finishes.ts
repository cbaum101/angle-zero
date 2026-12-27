import * as T from 'three'
// Tiling, world-scaled surface grain. One packed RGBA map shared by all finishes.
let common: T.DataTexture | undefined
function grain() {
  if (common) return common
  const n = 1024,
    data = new Uint8Array(n * n * 4)
  let state = 3312
  function rand() {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return state / 4294967296
  }
  const g = new Float32Array(n * n)
  for (let k = 4; k <= 512; k *= 2) {
    const field = Float32Array.from({ length: k * k }, () => rand() - 0.5)
    const amp = 46 / Math.pow(k / 4, 0.15)
    for (let y = 0; y < n; y++) {
      const j = (y * k) / n,
        b = Math.floor(j) * k,
        d = (b + k) % (k * k),
        fy = j % 1
      for (let x = 0; x < n; x++) {
        const i = (x * k) / n,
          a = Math.floor(i),
          c = (a + 1) % k,
          fx = i % 1
        g[x + n * y] +=
          amp *
          ((field[b + a] * (1 - fx) + field[b + c] * fx) * (1 - fy) +
            (field[d + a] * (1 - fx) + field[d + c] * fx) * fy)
      }
    }
  }
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = x + n * y,
        h = g[i],
        grain = 48 * (rand() - 0.5),
        u = x + h * 0.055,
        v = y + h * 0.055
      const row = Math.floor(v / 64),
        dx = (u + 1024 + (row & 1) * 64) % 128,
        dy = (v + 1024) % 64
      const edge = Math.min(dx, 128 - dx, dy, 64 - dy)
      const brick = Math.sin(17 * (Math.floor((u + (row & 1) * 64) / 128) % 8) + 3 * (row % 16)) * 16
      const patina = 194 + h * 0.62 + grain
      data[i * 4] = Math.max(12, Math.min(255, patina - (h < -35 ? 21 : 0)))
      data[i * 4 + 1] = Math.min(255, Math.max(20, patina + brick + (edge < 1.65 ? -86 : edge < 3 ? 24 : 0)))
      data[i * 4 + 2] = Math.max(
        12,
        Math.min(
          255,
          201 + h * 0.46 + grain * 0.45 - (x % 64 < 7 ? 59 : x % 64 < 10 ? -25 : 0) - (y % 512 < 3 ? 55 : 0),
        ),
      )
      data[i * 4 + 3] = Math.max(
        12,
        Math.min(255, 184 + grain * 0.6 + h * 0.62 + Math.sin(x * 0.51 + h * 0.17) * 21 - (x % 128 < 5 ? 85 : 0)),
      )
    }
  common = new T.DataTexture(data, n, n)
  common.wrapS = common.wrapT = T.RepeatWrapping
  common.magFilter = T.LinearFilter
  common.minFilter = T.LinearMipmapLinearFilter
  common.generateMipmaps = true
  common.anisotropy = 4
  common.needsUpdate = true
  return common
}
export function surface(baked?: T.DataTexture) {
  const mat = new T.MeshStandardMaterial({
    map: grain(),
    roughness: 0.84,
    vertexColors: true,
    side: T.DoubleSide,
    aoMap: baked ?? null,
  })
  mat.onBeforeCompile = (s) => {
    s.vertexShader =
      'attribute vec4 finish; varying vec4 blend;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nblend=finish;')
    s.fragmentShader =
      'varying vec4 blend;\n' +
      s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
 vec4 texels=texture2D(map,vMapUv);
 float detail=dot(texels,blend);
 float stain=texture2D(map,vMapUv*.223).r;
 diffuseColor.rgb*=pow(detail,1.55)*(1.04+.37*stain);
 #ifdef USE_AOMAP
 float azLux=texture2D(aoMap,vAoMapUv).r;
 diffuseColor.rgb*=mix(vec3(.71,.82,1.),vec3(1.14,1.05,.93),azLux)*(.19+1.32*azLux);
 #endif
 `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          '#include <roughnessmap_fragment>\nroughnessFactor=clamp(.94-.4*blend.b+.25*(.7-detail),.3,1.);',
        )
  }
  mat.aoMapIntensity = 0
  return mat
}
export function sky() {
  const mesh = new T.Mesh(
    new T.SphereGeometry(114, 32, 16),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      vertexShader:
        'varying vec3 direction;void main(){direction=position;gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);}',
      fragmentShader: `varying vec3 direction;
 void main(){
 vec3 d=normalize(direction);
 float h=smoothstep(-.06,.72,d.y);
 float sun=pow(max(dot(d,normalize(vec3(.6,.55,.32))),0.),13.);
 gl_FragColor=vec4(mix(vec3(.88,.87,.79),vec3(.105,.37,.78),sqrt(h))+vec3(.46,.38,.23)*sun,1.);
 #include <colorspace_fragment>
 }`,
    }),
  )
  mesh.frustumCulled = false
  mesh.renderOrder = -5
  return mesh
}
