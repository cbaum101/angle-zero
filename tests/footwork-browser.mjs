import { build } from 'esbuild'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const bundle = await build({
  stdin: {
    contents: readFileSync('src/main.ts', 'utf8') + '\nObject.assign(window,{testMatch:()=>m,hud,options:()=>o})',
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
  const p = await b.newPage({ viewport: { width: 1024, height: 576 } })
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
      JSON.stringify({ mode: 2, moving: false, graphicsRevision: 1, scale: 1, lean: false, shadows: true, adaptive: false, mute: true }),
    ),
  )
  await p.goto('http://127.0.0.1/?renderer=webgl')
  for (const id of ['start', 'join0', 'deploy']) await p.click('#' + id)
  await p.waitForSelector('#hud:visible')
  await p.waitForFunction(() => document.pointerLockElement?.id === 'world')
  await p.keyboard.press('x')
  await p.waitForSelector('#strafeCoach:visible')
  const result = await p.evaluate(() => {
    // Drive the actual fixed steps, independent of GPU performance on the test host.
    const m = testMatch()
    const phase = () => {
      hud()
      return document.querySelector('#strafeCoach span').textContent
    }
    const start = phase()
    m.keys.add('KeyD')
    for (let i = 0; i < 25; i++) m.tick()
    const braking = phase()
    m.keys.clear()
    m.keys.add('KeyA')
    for (let i = 0; i < 15 && m.training.strafe.phase === 'brake'; i++) m.tick()
    m.keys.clear()
    const fire = phase()
    const [a, target] = m.actors
    a.yaw = Math.atan2(a.x - target.x, a.z - target.z)
    a.pitch = 0
    m.press()
    m.tick()
    m.clear()
    hud()
    const tick = m.tick
    m.tick = () => {}
    window.restoreTick = () => { m.tick = tick }
    return [start, braking, fire, m.training.strafe.hits, document.querySelector('#strafeCoach strong').textContent]
  })
  assert.deepEqual(result.slice(0, 4), ['Strafe with A or D', 'Brake · Tap the opposite key', 'Fire now', 1])
  assert.match(result[4], /^Hit · \+\d+ ms$/)
  if (process.env.FOOTWORK_CAPTURE) {
    await p.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    await p.screenshot({path:process.env.FOOTWORK_CAPTURE,quality:93,type:'jpeg'})
  }
  await p.keyboard.press('x')
  await p.waitForSelector('#strafeCoach', { state: 'hidden' })
  const feedback = await p.evaluate(() => {
    const m = testMatch()
    m.applyHit(0, true, 110, 0)
    hud()
    const readout = document.getElementById('impactReadout')
    const marker = document.getElementById('hit')
    const kind = marker.dataset.impact
    const text = readout.hidden ? '' : readout.textContent
    const centered = ['cross','hit'].every(id => {
      const node = document.getElementById(id)
      const before = getComputedStyle(node,'::before')
      return Math.abs(2 * parseFloat(before.left) - parseFloat(getComputedStyle(node).width)) < 1
    })
    options().markers = false
    hud()
    restoreTick()
    return [kind, text, centered, readout.hidden && marker.style.opacity === '0']
  })
  assert.deepEqual(feedback, ['headkill', 'Head  100', true, true])
  await p.keyboard.press('t')
  await p.waitForFunction(() => testMatch().training.mode === 1)
  assert.deepEqual(errors, [])
  console.log({ result, feedback, errors })
} finally {
  await b.close()
}
