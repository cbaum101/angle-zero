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
            '\nObject.assign(window,{liveArt:()=>{let count=0;weapon.root.traverse(m=>{if(m.userData.art&&m.geometry.attributes.position.count)count++});return count}})',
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
  p.setDefaultTimeout(15000)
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
  const p = await setup(true)
  const click = (s) => p.click(s)
  await click('#settingsTab')
  await p.getByRole('tab', { name: 'Audio & cases' }).click()
  await p.locator('[data-setting=commentator] input').press('End')
  assert.equal(await p.evaluate(() => opt.commentator), 1)
  await p.screenshot({ path: '/tmp/audio18.jpg' })
  await p.keyboard.press('Escape')
  await p.evaluate(() => opt.wallet.items.push({ id: 0, wear: 0, seed: 345 }, { id: 1, wear: 2, seed: 678 }))
  await click('#arsenalTab')
  await click('#team18_0')
  await click('#item7')
  await click('#finish18_0')
  await click('#item0')
  await click('#finish18_1')
  assert.deepEqual(await p.evaluate(() => opt.wallet.finishes), { '0:rif_m4a1_s': 0, '0:rif_m4a1': 1 })
  await click('#team18_1')
  assert.equal(await p.locator('#item7').count(), 0)
  await click('#item0')
  await p.evaluate(() => render())
  await p.screenshot({ path: '/tmp/ars18.jpg' })
  await click('#customize18')
  await p.evaluate(() => render())
  for (let i = 1; i <= 4; i++) {
    await click('#slots18 button:nth-child(' + i + ')')
    await p.setInputFiles('#craft18 input[type=file]', {
      name: 'mark.svg',
      mimeType: 'image/svg+xml',
      buffer: Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"><circle fill="#FF7142" cx="60" cy="60" r="58"/><text x="34" y="89" font-size="84" fill="white">' +
          i +
          '</text></svg>',
      ),
    })
    await p.waitForFunction(
      (i) => !document.querySelector('#slots18 button:nth-child(' + i + ')').textContent,
      i,
    )
    const rect = await p.locator('#viewarea').boundingBox()
    await p.mouse.click(rect.x + rect.width * (0.36 + 0.1 * i), rect.y + rect.height * (0.43 - 0.013 * i))
  }
  await p.fill('#craft18 input[type=text]', 'MOONLIGHT')
  await p.waitForTimeout(120)
  await p.evaluate(() => render())
  await p.screenshot({ path: '/tmp/art18.jpg' })
  await click('#save18')
  console.log(
    await p.evaluate(() => [
      document.querySelector('#craft18 p')?.textContent,
      Object.keys(localStorage),
      voices,
    ]),
  )
  await click('#team18_0')
  await click('#team18_1')
  await click('#customize18')
  assert.equal(await p.inputValue('#craft18 input[type=text]'), 'MOONLIGHT')
  await click('#cancel18')
  await click('#locker')
  await click('#returnStudio')
  const result = await p.evaluate(() => {
    opt.side = 1
    local(0)
    const m = match()
    const tick = (n) => {
      for (let i = 0; i < n; i++) m.tick()
    }
    tick(60)
    render()
    const live = liveArt()
    m.weapon('rif_m4a1')
    tick(180)
    m.player.pitch = 1
    voices.length = 0
    m.primary = true
    tick(94)
    m.primary = false
    tick(80)
    m.action('KeyR')
    tick(10)
    m.action('KeyR')
    const shots = voices.filter((v) => v[0] === 7938).length,
      reloads = voices.filter((v) => v[0] === 90405).length
    console.log(JSON.stringify(voices))
    tick(300)
    const hidden = ['snip_awp', 'snip_ssg08', 'snip_scar20', 'snip_g3sg1', 'rif_ak47'].map((id) => {
      m.weapon(id)
      drawHud()
      return document.querySelector('#cross').hidden
    })
    return { shots, reloads, hidden, live }
  })
  console.log(result, errors)
  assert.deepEqual(errors, [])
  assert.equal(result.live, 5)
  assert.deepEqual(result.hidden, [true, true, true, true, false])
  assert.equal(result.reloads, 1)
  assert.ok(result.shots > 4)
} finally {
  await b.close()
}
