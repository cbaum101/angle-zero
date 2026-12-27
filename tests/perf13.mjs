// Standalone WebGL rendering and synthetic pointer-lock regression. Keep the
// view constant by freezing simulation only in this instrumented bundle.
import { build } from 'esbuild'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const bundle = await build({
  stdin: {
    contents:
      readFileSync('src/main.ts', 'utf8').replace(
        '      frame(now)',
        '      const t0=performance.now();frame(now);window.samples?.push([now, performance.now()-t0,window.calls,window.tris]);window.calls=window.tris=0',
      ) +
      '\nObject.assign(window,{testMatch:()=>m,flush:()=>{if(typeof flushLook==="function")flushLook()}})',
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
  const p = await b.newPage({ viewport: { width: 800, height: 460 } })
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
  await p.addInitScript(() =>
    localStorage.setItem(
      'az-local-v1',
      JSON.stringify({ mode: 0, scale: 0.5, lean: true, shadows: false, adaptive: false, sensitivity: 1 }),
    ),
  )
  await p.addInitScript(() => {
    for (const method of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
      const orig = WebGL2RenderingContext.prototype[method]
      WebGL2RenderingContext.prototype[method] = function (...args) {
        window.calls++
        if (args[0] === 4)
          window.tris +=
            (args[method.includes('Elements') ? 1 : 2] / 3) * (method.includes('Instanced') ? args.at(-1) : 1)
        return orig.apply(this, args)
      }
    }
  })
  await p.goto('http://127.0.0.1/?renderer=webgl')
  await p.click('#start')
  await p.click('#join0')
  await p.click('#deploy')
  await p.waitForSelector('#hud:visible')
  console.log('Pointer lock', await p.evaluate(() => document.pointerLockElement?.id))
  console.log(
    'Input',
    await p.evaluate(() => {
      const m = testMatch(),
        a = m.player
      m.tick = () => {}
      const report = []
      for (const hz of [1000, 4000]) {
        const x = new MouseEvent('mousemove', { movementX: 4000 / hz, movementY: 0 })
        const samples = []
        for (let trial = 0; trial < 16; trial++) {
          a.yaw = 0
          const begin = performance.now()
          for (let i = 0; i < hz; i++) {
            window.onmousemove(x)
            if (Math.floor(((i + 1) * 60) / hz) !== Math.floor((i * 60) / hz)) flush()
          }
          const ms = performance.now() - begin
          if (trial > 2) samples.push(ms)
          if (Math.abs(a.yaw + 8) > 1e-8) throw Error('Lost input ' + a.yaw)
        }
        report.push({ hz, yaw: a.yaw, medianMs: samples.sort((a, b) => a - b)[6] })
      }
      a.yaw = 0
      a.pitch = 0
      window.samples = []
      // Reverse a vertical clamp within the same batch, then fire before
      // the next frame. The simulated attack must capture the exact angle.
      for (let i = 0; i < 30; i++) window.onmousemove(new MouseEvent('mousemove', { movementX: 1, movementY: -30 }))
      window.onmousemove(new MouseEvent('mousemove', { movementX: -10, movementY: 5 }))
      document.querySelector('#world').dispatchEvent(new MouseEvent('mousedown', { button: 0 }))
      if (Math.abs(m.pressView[0] + 0.04) > 1e-8 || Math.abs(m.pressView[1] - 1.48) > 1e-8)
        throw Error('stale press view')
      m.clear()
      a.yaw = a.pitch = 0
      return report
    }),
  )
  await p.evaluate(
    () =>
      new Promise((resolve) => {
        let count = 0
        function read() {
          if (++count >= 20) return resolve()
          requestAnimationFrame(read)
        }
        requestAnimationFrame(read)
      }),
  )
  const s = await p.evaluate(() => window.samples.slice(3, 20))
  assert.equal(s.length, 17)
  const intervals = s.slice(1).map(([t], i) => t - s[i][0])
  const median = (l, q = 0.5) => l.sort((a, b) => a - b)[Math.floor(l.length * q)]
  console.log({
    fps: 16000 / (s.at(-1)[0] - s[0][0]),
    p50: median(intervals),
    p95: median(intervals, 0.95),
    mainThread: median(s.map((x) => x[1])),
    calls: median(s.map((x) => x[2])),
    tris: median(s.map((x) => x[3])),
  })
  assert.deepEqual(errors, [])
} finally {
  await b.close()
}
