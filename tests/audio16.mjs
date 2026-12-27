// Run two WebGL game clients over the real Relay codec with a local mailbox. Set RTC=1 to require WebRTC.
import { build } from 'esbuild'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const bundle = await build({
  stdin: {
    contents:
      readFileSync('src/main.ts', 'utf8') +
      `\nimport {ladders} from './ladder';import {paths,walk} from '../tests/paths15.mjs';import {Relay} from './transport';import {swatReady} from './swat'
Object.assign(window,{ladders,paths,walk,match:()=>m,home:()=>go('home'),check:()=>({lean:o.lean,page,modal,recovering,round:m?.round,wait:m?.wait,ping:m?.ping,ready:m?.netReady,over:m?.over,score:m?.actors.map(a=>a.kills),pos:m?.actors.map(a=>[a.x,a.y,a.z]),handles:{...window.handles}}),
render:()=>{
 if(recovering)throw Error('recovery screen')
 frame(performance.now()+10)
 const gl=canvas.getContext('webgl2')
 if(gl.isContextLost()||gl.getError())throw Error('WebGL error')
},prep:async(map)=>{prepareMap(combatScene(map));await swatReady()},
relay:(map,side)=>{o.swat=side===1;const channel=new Relay(String(map),!side,mailbox);deploy(undefined,{map,side,channel,rival:'peer'});channel.poll()},join:(map,side)=>{o.swat=side===1;deploy(undefined,{map,side,channel:control,motion,pc,rival:'other'})},
local:map=>{o.map=map;deploy()}})
`,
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
  const p = await b.newPage({ viewport: { width: 480, height: 270 } })
  p.setDefaultTimeout(150000)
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
    if (path === '/')
      return route.fulfill({ body: html, contentType: 'text/html' })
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
          scale: 0.5,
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
        voices.push([
          this.buffer.length,
          this.context.currentTime,
          match().elapsed,
        ])
      return start.apply(this, args)
    }
    const raf = requestAnimationFrame.bind(window)
    window.requestAnimationFrame = (f) => (f.name === 'loop' ? 0 : raf(f))
    HTMLCanvasElement.prototype.requestPointerLock = async () => {}
    window.handles = {}
    for (const type of [
      'Buffer',
      'Texture',
      'Program',
      'VertexArray',
      'Framebuffer',
      'Renderbuffer',
    ]) {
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
  console.log(
    'loaded',
    lean,
    await p.evaluate(() => [typeof window.match, document.title]),
  )
  await p.waitForSelector('#start:enabled')
  console.log('initialized', lean)
  return p
}
try {
  const p = await setup(true)
  const result = await p.evaluate(async () => {
    local(0)
    const m = match()
    m.player.pitch = 1
    const tick = (n) => {
      for (let i = 0; i < n; i++) m.tick()
    }
    const click = (down) =>
      document
        .querySelector('#world')
        .dispatchEvent(
          new MouseEvent(down ? 'mousedown' : 'mouseup', {
            bubbles: true,
            button: 0,
          }),
        )
    const assert = (ok, msg) => {
      if (!ok) throw Error(msg + ' ' + JSON.stringify(voices))
    }
    const results = []
    tick(50)
    m.switch(2)
    tick(40)
    m.switch(2)
    assert(voices.length === 1 && Math.abs(voices[0][0] - 36383) < 2, 'draw')
    for (const [id, auto, seconds] of [
      ['rif_ak47', true, 0.236],
      ['rif_m4a1_s', true, 0.164],
      ['pist_glock18', false, 0.24],
      ['pist_223', false, 0.285],
      ['pist_deagle', false, 0.247],
      ['snip_awp', false, 1.25],
    ]) {
      m.weapon(id)
      tick(180)
      const slot = m.slot
      voices.length = 0
      const before = m.ammo[slot]
      click(true)
      for (let j = 0; j < 16; j++) {
        tick(6)
        await new Promise((r) => setTimeout(r, 50))
      }
      click(false)
      const fired = before - m.ammo[slot]
      assert(
        fired === voices.length &&
          fired === (auto ? 8 : 1) &&
          voices.every(([len]) => Math.abs(len / 44100 - seconds) < 0.001),
        id,
      )
      tick(175)
      assert(voices.length === fired, 'release')
      const intervals = voices
        .slice(1)
        .map((v, i) => Math.round((v[2] - voices[i][2]) * 1000))
      results.push([id, fired, intervals])
      m.action('KeyR')
      assert(m.reload, 'reload')
      click(true)
      tick(80)
      click(false)
      assert(voices.length === fired, 'reload fire')
      tick(360)
      assert(!m.reload && m.ammo[slot] === before, 'refill')
      m.ammo[slot] = 1
      m.reserve[slot] = 0
      click(true)
      tick(200)
      click(false)
      click(true)
      tick(40)
      click(false)
      assert(m.ammo[slot] === 0 && voices.length === fired + 1, 'empty')
      await new Promise((r) => setTimeout(r, 230))
    }
    return results
  })
  console.log(result)
  assert.deepEqual(errors, [])
} finally {
  await b.close()
}
