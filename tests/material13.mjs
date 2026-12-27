// Instrument WebGL object lifetimes over a repeated Crossline duel.
import { build } from 'esbuild'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const bundle = await build({
  stdin: {
    contents:
      readFileSync('src/main.ts', 'utf8') +
      '\nObject.assign(window,{testMatch:()=>m,materialToggle:performanceMode,shadowToggle:(on)=>resize(0.5,"Native",on,true),redraw:()=>draw(m,.016,.5,0,0,70,1,false,0)})',
    loader: 'ts',
    resolveDir: process.cwd() + '/src',
  },
  outfile: 'test.js',
  write: false,
  bundle: true,
  target: 'es2022',
  loader: {
    '.woff2': 'dataurl',
    '.woff': 'dataurl',
    '.webp': 'dataurl',
    '.mp3': 'dataurl',
    '.glb': 'dataurl',
  },
})
const html = readFileSync('index.html', 'utf8').replace(
  '<script type="module" src="/src/main.ts"></script>',
  '<link rel="stylesheet" href="/test.css"><script src="/test.js"></script>',
)
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const p = await b.newPage({ viewport: { width: 480, height: 270 } })
  p.setDefaultTimeout(150000)
  const errors = []
  p.on('console', (x) => {
    if (x.type() === 'error') console.error(x.text())
  })
  p.on('pageerror', (e) => errors.push(e.message))
  await p.route('**/*', (route) => {
    const path = new URL(route.request().url()).pathname
    if (path === '/') return route.fulfill({ body: html, contentType: 'text/html' })
    const file = bundle.outputFiles.find((f) => f.path.endsWith(path))
    if (!file) return route.abort()
    return route.fulfill({
      body: file.text,
      contentType: path.endsWith('.js') ? 'text/javascript' : 'text/css',
    })
  })
  await p.addInitScript((lean) =>
    localStorage.setItem(
      'az-local-v1',
      JSON.stringify({
        mode: 0,
        mute: true,
        scale: 0.5,
        lean,graphicsRevision:1,
        shadows: true,
        adaptive: false,
        sensitivity: 1,
      }),
    ),process.env.DETAIL!=="1"
  )
  await p.addInitScript(() => {
    window.handles = {}
    for (const type of ['Buffer', 'Texture', 'Program', 'VertexArray', 'Framebuffer', 'Renderbuffer']) {
      const key = 'create' + type,
        drop = 'delete' + type
      const gl = WebGL2RenderingContext.prototype
      const create = gl[key],
        release = gl[drop],
        live = new WeakSet()
      handles[type] = 0
      gl[key] = function (...args) {
        const obj = create.apply(this, args)
        if (obj) {
          live.add(obj)
          handles[type]++
        }
        return obj
      }
      gl[drop] = function (obj) {
        if (live.delete(obj)) handles[type]--
        return release.call(this, obj)
      }
    }
  })
  await p.goto('http://127.0.0.1/?renderer=webgl')
  await p.click('#start')
  await p.click('#join0')
  await p.click('#deploy')
  await p.waitForSelector('#hud:visible')
  const rows = await p.evaluate((weapon) => {
    const m = testMatch(),
      gl = document.querySelector('#world').getContext('webgl2')
    if (m.map !== 0 || m.mode !== 0 || !m.weapon(weapon)) throw Error('Wrong loadout')
    const rows = []
    for (let i = 0; i < 12; i++) {
      if (!m.wait) m.applyHit(i % 2, true, 110, 0)
      for (let j = 0; j < 257; j++) m.tick()
      if (!m.player.hp || m.loadout[0].id !== weapon || m.round !== i + 2)
        throw Error('Round ' + i + ' ' + m.primaryLabel)
      m.player.x = m.player.lastX = 0
      m.player.z = m.player.lastZ = 4
      m.player.yaw = 0
      m.keys.add('KeyW')
      for (let j = 0; j < 45; j++) m.tick()
      m.keys.clear()
      redraw()
      if (gl.isContextLost() || gl.getError()) throw Error('GPU error')
      rows.push({ ...handles })
    }
    gl.finish()
    return rows
  }, process.env.GUN || 'rif_ak47')
  console.table(rows)
  for (const row of rows.slice(6)) assert.deepEqual(row, rows[5])
  const counts = await p.evaluate(() => {
    const counts = []
    for(const on of [false,true,false,true,false,true,false,true,false,true]){
      materialToggle(on)
      redraw()
      counts.push({...handles})
    }
    return counts
  })
  console.table(counts)
  for(let i=6;i<10;i++)assert.deepEqual(counts[i],counts[i-2])
  assert.ok(counts[9].Texture<counts[8].Texture && counts[9].Framebuffer<counts[8].Framebuffer)
  assert.deepEqual(errors,[])
}finally{await b.close()}
