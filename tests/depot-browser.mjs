// In-memory integration test for all three Zombies maps and the animated hound.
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
  p.on('console', (e) => {
    if (/Hound warm-up unavailable|THREE.WebGLProgram: Shader Error/.test(e.text())) errors.push(e.text())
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
  await p.addInitScript(() =>
    localStorage.setItem('az-local-v1', JSON.stringify({ mode: 0, scale: 0.5, lean: true, shadows: false })),
  )
  await p.addInitScript(() => {
    window.morphShaders = 0
    const shader = WebGL2RenderingContext.prototype.shaderSource
    WebGL2RenderingContext.prototype.shaderSource = function (s, src) {
      if (src.includes('MORPHTARGETS_COUNT 25')) window.morphShaders++
      return shader.call(this, s, src)
    }
  })
  await p.goto('http://127.0.0.1/?renderer=webgl')
  await p.click('#zombies')
  assert.ok(await p.evaluate(() => window.morphShaders > 0), 'Hound shader queued before deployment')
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
  for (const site of [1, 2]) {
    await p.click('#zombies')
    await p.selectOption('#survivalSite', String(site))
    await p.click('#survive0')
    await p.waitForSelector('#hud:visible')
    await p.waitForFunction((i) => testMatch().horde.site === i && testMatch().sceneId === 13 + i, site)
    await p.evaluate(() => {
      const m = testMatch()
      m.player.shield = 1000
    })
    await p.screenshot({ path: '/tmp/survival-' + site + '.jpg' })
    await p.evaluate(() => {
      const m = testMatch(),
        h = m.horde
      const view = (x, z, yaw) => {
        m.player.x = m.player.lastX = x
        m.player.z = m.player.lastZ = z
        m.player.yaw = yaw
      }
      view(0, 18.6, Math.PI)
      m.player.pitch = -0.35
      h.cash = 15000
      m.action('KeyE')
    })
    await p.waitForFunction(() => testMatch().horde.boxPhase > 0.8)
    await p.screenshot({ path: '/tmp/crate-' + site + '.jpg' })
    await p.evaluate(() => {
      const m = testMatch()
      m.player.z = m.player.lastZ = -17
      m.player.yaw = 0
      m.player.pitch = 0
    })
    await p.screenshot({ path: '/tmp/forge-' + site + '.jpg' })
    await p.evaluate(() => {
      const h = testMatch().horde
      h.wave = 4
      h.start()
    })
    await p.waitForFunction(() => testMatch().actors.some((a) => a.alias === 'Hell Hound'))
    if (site === 1) {
      // Stabilise a side view of a running hound, then resume normal pursuit.
      await p.evaluate(() => {
        const m = testMatch(),
          h = m.horde
        const a = m.actors.find((a) => h.isDog(a.id))
        m.player.x = m.player.lastX = 0
        m.player.z = m.player.lastZ = 3
        m.player.pitch = -0.27
        m.player.yaw = 0
        a.x = a.lastX = 0
        a.z = a.lastZ = -1
        a.yaw = -Math.PI / 2
        a.vx = 5.4
        a.vz = 0
        a.cool = 0
        h.chase = () => {}
      })
      await p.waitForFunction(() => testMatch().elapsed > 1)
      await p.screenshot({ path: '/tmp/hound-side.jpg' })
      await p.evaluate(() => {
        delete testMatch().horde.chase
      })
      await p.waitForFunction(() => {
        const m = testMatch(),
          a = m.actors.find((a) => m.horde.isDog(a.id))
        return a.z > -0.95 && a.vz > 4 && Math.cos(a.yaw) < -0.95
      })
      await p.screenshot({ path: '/tmp/hound-front.jpg' })
      await p.waitForFunction(() => {
        const m = testMatch(),
          a = m.actors.find((a) => m.horde.isDog(a.id))
        return a.cool > 0.4 && a.z > 1.4 && a.vz === 0
      })
      await p.screenshot({ path: '/tmp/hound-attack.jpg' })
    }
    await p.evaluate(() => {
      testMatch().horde.power = 0
    })
    await p.click('#exitWave')
    await p.waitForSelector('#start:visible')
  }
  assert.deepEqual(errors, [])
  console.log('Warehouse solo, HUD, wall purchase, game over and replay passed')
} finally {
  await b.close()
}
