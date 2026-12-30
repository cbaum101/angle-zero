import { build } from 'esbuild'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const bundle = await build({
  stdin: {
    contents:
      readFileSync('src/main.ts', 'utf8') +
      '\nObject.assign(window,{testMatch:()=>m,settings:()=>o, at:(time)=>frame(time),baseTime:()=>{inputClock.reset(frameTime);return frameTime}})',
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
  p.setDefaultTimeout(240000)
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
        graphicsRevision: 1,
        map: 0,
        scale: 1,
        lean: false,
        shadows: true,
        adaptive: false,
        mute: true,
      }),
    ),
  )
  await p.goto('http://127.0.0.1/?renderer=webgl')
  for (const id of ['start', 'join0', 'deploy']) await p.click('#' + id)
  await p.waitForSelector('#hud:visible')
  await p.waitForFunction(() => document.pointerLockElement?.id === 'world')
  // Drive the browser handlers and frame entry at known relative times without
  // depending on real GPU speed, native input batching or a persistent profile.
  const check = await p.evaluate(() => {
    const m = testMatch()
    if (m.map || m.mode || settings().lean || !settings().shadows || settings().scale !== 1)
      throw Error('Expected a full quality Crossline duel')
    m.ai = () => {}
    m.reset()
    const a = m.player
    a.spawn({ x: 0, z: 8 })
    a.pitch = 0.95
    const before = m.elapsed,
      shots = m.shots
    const start = baseTime()
    const key = (type, code, ms) => window[type]({ code, timeStamp: start + ms })
    const mouse = (ms) => ({ timeStamp: start + ms, button: 0 })
    key('onkeydown', 'KeyD', 12)
    key('onkeyup', 'KeyD', 47)
    document.querySelector('#world').onmousedown(mouse(88))
    at(start + 100)
    const travel = a.x
    window.onmouseup(mouse(192))
    at(start + 200)
    const ticks = Math.round((m.elapsed - before) * 120)
    const result = { travel, shots: m.shots - shots, ticks, speed: a.speed }
    // Sub-tick tap, then verify the release did not latch.
    a.vx = a.vz = 0
    key('onkeydown', 'KeyA', 201)
    key('onkeyup', 'KeyA', 202)
    at(start + 210)
    const tap = a.vx
    at(start + 225)
    const release = a.vx
    return { ...result, tap, release, held: m.keys.has('KeyA') }
  })
  console.log(JSON.stringify(check))
  assert.equal(check.ticks, 24)
  assert.ok(check.travel > 0.02 && check.travel < 0.1, '35 ms strafe should move for four ticks')
  assert.equal(check.shots, 2, '104 ms burst should fire two shots')
  assert.ok(check.tap < 0 && check.release > check.tap && !check.held)
  // Finish the last round inside a browser input handler. Results must be
  // rendered exactly once even though playing() is false before the next RAF.
  const finish = await p.evaluate(() => {
    const m = testMatch()
    m.player.kills = 12
    m.applyHit(0, true, 110, 0)
    m.wait = 0.006
    const start = baseTime()
    window.onkeydown({ code: 'KeyD', timeStamp: start + 10 })
    if (!m.over) throw Error('Expected the match to finish on the input event')
    at(start + 30)
    const report = settings().latest
    at(start + 62)
    return [
      report?.own,
      report === settings().latest,
      m.keys.size,
      document.querySelector('#finalOwn')?.textContent,
    ]
  })
  console.log(finish)
  assert.deepEqual(finish, [13, true, 0, '13'])
  assert.deepEqual(errors, [])
} finally {
  await b.close()
}
