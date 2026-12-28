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
    localStorage.setItem(
      'az-local-v1',
      JSON.stringify({ mode: 3, competitive: true, scale: 0.5, lean: true, shadows: false }),
    ),
  )
  await p.goto('http://127.0.0.1/?renderer=webgl')
  await p.click('#start')
  await p.click('#join0')
  await p.click('#deploy')
  await p.waitForSelector('#hud:visible')
  // Use the same viewport and fixed squad to compare camera paths.
  // Timings describe this machine only, so no GPU-specific threshold.
  const sample = () =>
    p.evaluate(async () => {
      const intervals = []
      let last = await new Promise(requestAnimationFrame)
      for (let i = 0; i < 14; i++) {
        const next = await new Promise(requestAnimationFrame)
        if (i >= 2) intervals.push(next - last)
        last = next
      }
      intervals.sort((a, b) => a - b)
      return [intervals[6].toFixed(1), intervals[10].toFixed(1)]
    })
  await p.evaluate(() => {
    testMatch().ai = () => {}
  })
  const alive = await sample()
  await p.evaluate(() => {
    const m = testMatch()
    if (!m.objective) throw new Error('Expected Search & Destroy')
    m.damage(m.actors[5], m.player, false, 180, 0)
    m.player.dead = 2
    m.actors[1].yaw = 0
  })
  await p.waitForSelector('#squadView:visible')
  const follow = async (name) =>
    p.waitForFunction((s) => document.querySelector('#squadView strong').textContent === s, name)
  await follow('Vector')
  console.log('WebGL frame sample in ms, p50/p90 · playing', alive, 'spectator', await sample())
  for (const id of ['banner', 'hp', 'weapon', 'recap', 'radar']) assert.ok(await p.isHidden('#' + id))
  await p.keyboard.down('Tab')
  assert.ok(await p.isHidden('#squadView'))
  await p.keyboard.up('Tab')
  await p.waitForSelector('#squadView:visible')
  await p.screenshot({ path: '/tmp/follow.jpg' })
  await p.keyboard.press('ArrowRight')
  await follow('Echo')
  await p.keyboard.press('ArrowLeft')
  await follow('Vector')
  await p.evaluate(() => {
    testMatch().actors[1].hp = 0
  })
  await follow('Echo')
  await p.keyboard.down('Space')
  await p.mouse.down()
  await p.evaluate(() => {
    const m = testMatch()
    m.wait = 0.15
  })
  await p.waitForFunction(() => testMatch().round === 2)
  await p.waitForSelector('#squadView', { state: 'hidden' })
  assert.deepEqual(
    await p.evaluate(() => {
      const m = testMatch()
      return [m.player.hp, m.player.ground, m.primary, m.tap, m.ammo[m.slot] === m.spec(m.slot).mag]
    }),
    [100, true, false, false, true],
  )
  for (const id of ['hp', 'weapon', 'radar']) assert.ok(await p.isVisible('#' + id))
  await p.keyboard.up('Space')
  await p.mouse.up()
  assert.deepEqual(errors, [])
  console.log('Search & Destroy spectator HUD, cycling, fallback and round reset passed')
} finally {
  await b.close()
}
