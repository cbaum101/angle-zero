// Verify the full-quality WebGL path in a controlled practice lane.
import { build } from 'esbuild'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const bundle = await build({
  stdin: {
    contents:
      readFileSync('src/main.ts', 'utf8') +
      '\nObject.assign(window,{testMatch:()=>m,settings:()=>o})',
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
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const p = await b.newPage({ viewport: { width: 800, height: 460 } })
  p.setDefaultTimeout(150000)
  const errors = []
  p.on('console', (x) => {
    if (x.type() === 'error') errors.push(x.text().slice(0,600))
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
  await p.addInitScript(() =>
    localStorage.setItem(
      'az-local-v1',
      JSON.stringify({ mode: 2, graphicsRevision: 1, scale: 1, lean: false, shadows: true, mute: true, adaptive: false, sensitivity: 1 }),
    ),
  )
  await p.goto('http://127.0.0.1/?renderer=webgl')
  await p.waitForSelector('#start:enabled')
  await p.waitForTimeout(700)
  await p.screenshot({path:'/tmp/landing20.jpg'})
  for(const id of ['start','join0','deploy']) await p.click('#'+id)
  await p.waitForSelector('#hud:visible')

  await p.evaluate(()=>{
    const m=testMatch(),[a,b]=m.actors
    a.spawn({x:0,z:10});b.spawn({x:0,z:2})
    a.shield=b.shield=0
    a.pitch=-.17
  })
  await p.keyboard.press('5')
  await p.waitForFunction(()=>testMatch().utility.clouds.length===1)
  await p.evaluate(()=>{
    const m=testMatch(),c=m.utility.clouds[0]
    c.x=0;c.y=1.32;c.z=4.5;c.birth=m.elapsed-.9
    m.player.pitch=0
  })
  const wait=()=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
  await wait()
  await p.screenshot({path:'/tmp/smoke20.jpg'})
  const holes=await p.evaluate(()=>{const m=testMatch();m.shoot(m.player);return m.utility.clouds[0].cuts.length})
  assert.equal(holes,1)
  await wait()
  await p.screenshot({path:'/tmp/window20.jpg'})
  await p.waitForFunction(()=>!testMatch().utility.clouds[0]?.cuts.length)
  await p.keyboard.press('4')
  await p.waitForFunction(()=>testMatch().utility.stock[0]===4)
  await p.waitForFunction(()=>!testMatch().utility.airborne.length)
  await p.keyboard.press('6')
  await p.waitForFunction(()=>testMatch().utility.stock[0]===0)
  await p.waitForFunction(()=>!testMatch().utility.airborne.length)
  assert.deepEqual(errors,[])
  console.log('Crossline WebGL smoke, shot, closing, HE, flash and HUD passed')
} finally {await b.close()}
