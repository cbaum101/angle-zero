// Browser regression. The instrumented entry is built in memory only. The two
// hooks advance the real simulation and inject a one-off game frame failure.
import { build } from 'esbuild'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const bundle = await build({
  stdin: {
    contents: readFileSync('src/main.ts', 'utf8') + '\nObject.assign(window,{testMatch:()=>m})',
    loader: 'ts',
    resolveDir: process.cwd() + '/src',
  },
  outfile: 'test.js',
  write: false,
  bundle: true,
  target: 'es2022',
  loader: { '.woff2': 'dataurl', '.woff': 'dataurl', '.webp': 'dataurl', '.mp3': 'dataurl' },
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
    localStorage.setItem('az-local-v1', JSON.stringify({ mode: 0, scale: 0.5, lean: true, shadows: false })),
  )
  await p.goto('http://127.0.0.1/?renderer=webgl')
  await p.click('#zombies')
  await p.click('#survive0')
  await p.waitForSelector('#hud:visible')
  await p.waitForFunction(() => document.querySelector('#cash').textContent === '$500')
  await p.screenshot({ path: '/tmp/depot12.jpg' })
  await p.evaluate(() => {
    const m = testMatch()
    m.player.x = -15.7
    m.player.z = 0
    m.player.yaw = Math.PI / 2
  })
  await p.waitForFunction(() => document.querySelector('#hint').textContent.includes('MP5'))
  await p.keyboard.press('e')
  await p.waitForFunction(() => document.querySelector('#cash').textContent === '$0')
  await p.screenshot({ path: '/tmp/buy12.jpg' })
  await p.evaluate(() => {
    const m = testMatch()
    m.horde.power = 0
  })
  await p.click('#replayWave')
  await p.waitForFunction(() => document.querySelector('#cash').textContent === '$500')
  await p.evaluate(() => {
    const m = testMatch()
    m.horde.power = 0
  })
  await p.click('#exitWave')
  await p.waitForSelector('#start:visible')
  assert.deepEqual(errors, [])
  console.log('Warehouse solo, HUD, wall purchase, game over and replay passed')
} finally {
  await b.close()
}
