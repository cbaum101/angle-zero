import { build } from 'esbuild'
import { readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const bundle = await build({
  stdin: {
    contents:
      readFileSync('src/main.ts', 'utf8') +
      `\nimport {ladders} from './ladder';import {paths,walk} from '../tests/paths15.mjs';import {Relay} from './transport';import {swatReady} from './swat'
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js'
Object.assign(window,{GLTFExporter,ladders,paths,walk,match:()=>m,home:()=>go('home'),check:()=>({lean:o.lean,page,modal,recovering,round:m?.round,wait:m?.wait,ping:m?.ping,ready:m?.netReady,over:m?.over,score:m?.actors.map(a=>a.kills),pos:m?.actors.map(a=>[a.x,a.y,a.z]),handles:{...window.handles}}),
render:()=>{
 if(recovering)throw Error('recovery screen')
 frame(performance.now()+10)
 const gl=canvas.getContext('webgl2')
 if(gl.isContextLost()||gl.getError())throw Error('WebGL error')
},prep:async(map)=>{prepareMap(combatScene(map));await swatReady()},
relay:(map,side)=>{o.swat=side===1;const channel=new Relay(String(map),!side,mailbox);deploy(undefined,{map,side,channel,rival:'peer'});channel.poll()},join:(map,side)=>{o.swat=side===1;deploy(undefined,{map,side,channel:control,motion,pc,rival:'other'})},
opt:o,drawHud:hud,local:map=>{o.map=map;deploy()}})
`,
    loader: 'ts',
    resolveDir: process.cwd() + '/src',
  },
  plugins: [
    {
      name: 'observe',
      setup(build) {
        build.onLoad({ filter: /render[.]ts$/ }, ({ path }) => ({
          loader: 'ts',
          contents:
            readFileSync(path, 'utf8') +
            '\nObject.assign(window,{studioGunModel:()=>model.children[0],liveGun:()=>weapon.current,liveArt:()=>{let count=0;weapon.root.traverse(m=>{if(m.userData.art&&m.geometry.attributes.position.count)count++});return count}})',
        }))
      },
    },
  ],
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
  executablePath: process.env.CHROMIUM || '/tmp/chromium',
  args: [
    '--autoplay-policy=no-user-gesture-required',
    '--enable-unsafe-swiftshader',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
  ],
})
const errors = []
async function setup(lean) {
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } })
  p.setDefaultTimeout(45000)
  p.on('crash', () => errors.push('tab crashed'))
  p.on('console', (x) => {
    if (x.type() === 'error') console.error(x.text())
  })
  p.on('pageerror', (e) => {
    console.log(e.message)
    errors.push(e.message)
  })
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
  await p.addInitScript(
    (lean) =>
      localStorage.setItem(
        'az-local-v1',
        JSON.stringify({
          mode: 2,
          mute: false,
          volume: 100,
          scale: 1,
          lean,
          graphicsRevision: 1,
          shadows: !lean,
          adaptive: false,
          sensitivity: 1,
        }),
      ),
    lean,
  )
  await p.addInitScript(() => {
    window.voices = []
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer.duration !== 1)
        voices.push([this.buffer.length, this.context.currentTime, match()?.elapsed])
      return start.apply(this, args)
    }
    const raf = requestAnimationFrame.bind(window)
    window.requestAnimationFrame = (f) => (f.name === 'loop' ? 0 : raf(f))
    HTMLCanvasElement.prototype.requestPointerLock = async () => {}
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
  console.log('loaded', lean, await p.evaluate(() => [typeof window.match, document.title]))
  await p.waitForSelector('#start:enabled')
  console.log('initialized', lean)
  return p
}
try {
  const lean = process.env.HD !== '1',
    size = lean ? 1024 : 4096
  const p = await setup(lean)
  await p.evaluate(() => {
    for (let i = 0; i < 6; i++) opt.wallet.items.push({ id: i, wear: 0, seed: i + 1 })
  })
  const ids = ['rif_ak47', 'rif_m4a1', 'rif_m4a1_s', 'pist_glock18', 'pist_223']
  for (const [n, id] of ids.entries()) {
    const side = +(n === 0 || n === 3)
    await p.click('#arsenalTab')
    await p.click('#team18_' + side)
    await p.click('#item' + [0, 0, 7, 1, 1][n])
    await p.evaluate(() => render())
    await p.waitForFunction(
      (size) => {
        render()
        let maps = 0
        studioGunModel().traverse((m) => {
          if (
            m.material?.roughnessMap?.channel === 1 &&
            m.material.roughnessMap.image?.width === size &&
            m.geometry.attributes.uv1
          )
            maps++
        })
        return maps > 0
      },
      size,
      { polling: 250 },
    )
    console.log('verified surface', id, size)
    await p.screenshot({ path: '/tmp/' + id + size + '.jpg' })
    for (let i = 0; i < 6; i++) {
      await p.click('#finish18_' + i)
      await p.evaluate(() => render())
    }
    assert.equal(
      await p.evaluate(() => {
        let active = false
        studioGunModel().traverse((m) => {
          if (m.material?.emissiveMap && m.material.userData.coating) active = true
        })
        return active
      }),
      true,
    )
    await p.click('#gem0')
    await p.click('#customize18')
    await p.evaluate(() => render())
    for (let i = 1; i <= 4; i++) {
      await p.click('#slots18 button:nth-child(' + i + ')')
      await p.setInputFiles('#craft18 input[type=file]', {
        name: 'mark.svg',
        mimeType: 'image/svg+xml',
        buffer: Buffer.from(
          '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><circle cx="50" cy="50" r="49" fill="orange"/></svg>',
        ),
      })
      await p.waitForFunction(
        (i) => !document.querySelector('#slots18 button:nth-child(' + i + ')').textContent,
        i,
      )
    }
    await p.fill('#craft18 input[type=text]', 'TEST ' + n)
    await p.click('#save18')
    if (await p.locator('#craft18').count()) throw Error(await p.innerText('#craft18 p'))
    const result = await p.evaluate(
      ({ side, id }) => {
        opt.side = side
        local(0)
        const m = match()
        m.ai = () => {}
        const tick = (n) => {
          for (let i = 0; i < n; i++) m.tick()
        }
        tick(60)
        m.weapon(id)
        tick(140)
        render()
        const count = liveArt(),
          mag = liveGun().mag,
          from = mag.position.clone(),
          full = m.ammo[m.slot]
        m.primary = m.tap = true
        tick(5)
        m.primary = false
        tick(120)
        m.action('KeyR')
        const reload = m.reload
        assertReload()
        function assertReload() {
          if (!reload || m.ammo[m.slot] >= full) throw Error('no reload ' + id)
        }
        tick(Math.round(m.spec(m.slot).reload * 60))
        render()
        const moved = from.distanceTo(mag.position)
        tick(430)
        render()
        let width = 0
        liveGun().model.traverse((p) => {
          if (p.material?.roughnessMap?.channel === 1) width = p.material.roughnessMap.image.width
        })
        const output = { width, id, count, reload, moved, refill: m.ammo[m.slot] === full, after: liveArt() }
        home()
        return output
      },
      { side, id },
    )
    console.log(result)
    assert.equal(result.width, size)
    assert.equal(result.count, 5)
    assert.equal(result.after, 5)
    assert.ok(result.moved > 0.01 && result.refill)
  }
  assert.deepEqual(errors, [])
  console.log('pass', size)
} finally {
  await b.close()
}
