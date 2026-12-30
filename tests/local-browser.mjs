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
  loader: { '.woff2': 'dataurl', '.woff': 'dataurl', '.webp': 'dataurl', '.mp3': 'dataurl', '.glb': 'dataurl' },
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
  await p.click('#start')
  await p.click('#join0')
  await p.click('#deploy')
  await p.waitForSelector('#hud:visible')
  console.log('Local duel deployed')
  await p.keyboard.down('w')
  for (let i = 1; i <= 4; i++) {
    const result = await p.evaluate(() => {
      const m = testMatch()
      if (!m.wait) m.applyHit(1, true, 110, 0)
      for (let j = 0; j < 270; j++) m.tick()
      return [m.round, m.player.hp, m.player.speed]
    })
    assert.equal(result[0], i + 1)
    assert.equal(result[1], 100)
    assert.ok(result[2] > 0, 'held W lost after round ' + i)
    await p.waitForFunction((n) => document.getElementById('mode').textContent.endsWith('R' + n), i + 1)
    console.log('Round', i + 1, 'movement and HUD OK')
    if (i === 2) {
      await p.evaluate(() => {
        const m = testMatch(),
          original = m.tick
        m.tick = function () {
          this.tick = original
          throw new Error('Test interruption')
        }
      })
      await p.waitForSelector('#retryFrame')
      assert.match(await p.innerText('#faultInfo'), /round 3.*Test interruption/)
      await p.click('#retryFrame')
      await p.keyboard.up('w')
      await p.keyboard.down('w')
      await p.waitForFunction(() => testMatch().player.speed > 0)
      console.log('Frame recovery OK')
    }
  }
  await p.keyboard.up('w')
  const extension = await p.evaluate(() => {
    const gl = document.querySelector('#world').getContext('webgl2')
    window.lose = gl.getExtension('WEBGL_lose_context')
    if (lose) lose.loseContext()
    return !!lose
  })
  assert.ok(extension)
  await p.waitForSelector('#restartGraphics')
  await p.evaluate(() => lose.restoreContext())
  await p.waitForSelector('#retryFrame')
  await p.click('#retryFrame')
  await p.keyboard.down('w')
  await p.waitForFunction(() => testMatch().player.speed > 0)
  await p.keyboard.up('w')
  assert.equal(await p.evaluate(() => testMatch().round), 5)
  console.log('WebGL context restored and resumed')
  await p.evaluate(() => {
    const m = testMatch()
    for (let ticks = 0; m.round < 13 && ticks < 5000; ticks++) {
      if (!m.wait) m.applyHit(1, true, 110, 0)
      m.tick()
    }
    if (m.round !== 13) throw Error('Failed to advance to round 13')
    if (!m.wait) m.applyHit(1, true, 110, 0)
    for (let ticks = 0; m.wait > 0.08 && ticks < 270; ticks++) m.tick()
  })
  await p.waitForSelector('#verdict')
  assert.equal(await p.innerText('#finalEnemy'), '13')
  await p.click('#back')
  await p.click('#lastMatch')
  assert.equal(await p.innerText('#finalEnemy'), '13')
  await p.click('#again')
  await p.waitForSelector('#join0')
  await p.click('#stageBack')
  await p.click('#settingsTab')
  await p.click('#openDiagnostics')
  const records = await p.locator('#reportHistory summary').allTextContents()
  assert.ok(records.some((s) => s.startsWith('Frame interrupted')))
  assert.ok(records.some((s) => s.startsWith('Graphics device lost')))
  assert.ok(records.some((s) => s.startsWith('Completed')))
  assert.ok(await p.locator('#reportHistory tbody tr').count())
  assert.deepEqual(errors, [])
  console.log('13 rounds, results, recall and rematch OK')
} finally {
  await b.close()
}
