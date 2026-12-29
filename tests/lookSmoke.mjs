import { build } from 'esbuild'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const bundle = await build({
  stdin: {
    contents: readFileSync('src/main.ts', 'utf8') + '\nObject.assign(window,{testMatch:()=>m,flushLook,options:()=>o,anchor:(x,y)=>{anchorX=x;anchorY=y}})',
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
  p.setDefaultTimeout(90000)
  const errors = []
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
      JSON.stringify({
        mode: 0,
        sensitivity: 1,
        mute: true,
        lean: true,
        scale: 0.5,
        shadows: false,
      }),
    ),
  )
  await p.goto('http://127.0.0.1/?renderer=webgl')
  for (const id of ['start', 'join0', 'deploy']) await p.click('#' + id)
  await p.waitForSelector('#hud:visible')
  await p.waitForFunction(() => document.pointerLockElement?.id === 'world')
  const result = await p.evaluate(() => {
    const m = testMatch(),
      a = m.player
    flushLook()
    a.pitch = a.yaw = 0
    // Replay a corrupt single sample among normal packets through the locked handler.
    const move = (movementX, movementY) =>
      window.onmousemove({
        isTrusted: true,
        clientX: 400,
        clientY: 230,
        movementX,
        movementY,
        timeStamp: performance.now(),
      })
    move(3, 1)
    move(1, 840)
    window.anchor(400,230)
    move(402,230)
    window.options().sensitivity = 4
    flushLook()
    move(0,99)
    move(0,99)
    window.options().sensitivity = 1
    for (let i=0;i<3;i++) move(0, 300)
    move(0, -767)
    move(NaN, 0)
    move(4, 2)
    flushLook()
    const spike = [a.yaw, a.pitch]
    a.pitch = a.yaw = 0
    for (let i = 0; i < 200; i++) move(2, 1)
    flushLook()
    const continuous = [a.yaw, a.pitch]
    a.pitch = a.yaw = 0
    for(let i=0;i<9;i++) move(2,110)
    flushLook()
    const burst=[a.yaw,a.pitch]
    a.pitch=a.yaw=0
    move(450, 0)
    for (let i = 0; i < 40; i++) move(0, 30)
    move(0, -5)
    flushLook()
    return { burst, spike, continuous, fast: [a.yaw, a.pitch] }
  })
  console.log(result)
  assert.deepEqual(result.burst,[-.036000000000000004,-.22])
  assert.deepEqual(result.fast, [-0.9, -1.48])
  assert.equal(result.spike[0], -0.014)
  assert.ok(Math.abs(result.spike[1] + 0.006) < 1e-8, 'Downward spike changed pitch')
  assert.ok(Math.abs(result.continuous[0] + 0.8) < 1e-8 && Math.abs(result.continuous[1] + 0.4) < 1e-8)
  assert.deepEqual(errors, [])
} finally {
  await b.close()
}
