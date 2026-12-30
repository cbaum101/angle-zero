import { build } from 'esbuild'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const bundle = await build({
  stdin: {
    contents:
      readFileSync('src/main.ts', 'utf8') +
      '\nObject.assign(window,{testMatch:()=>m,flushLook,options:()=>o,anchor:(x,y)=>{anchorX=x;anchorY=y}})',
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
  const errors = []
  p.on('pageerror',e=>console.log(e.message))
  p.setDefaultTimeout(45000)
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
  await p.click('#config')
  await p.click('#mode1')
  await p.selectOption('[data-setting=deathRule] select', { label: 'Gun Run' })
  for (const id of ['accept', 'start', 'join0', 'deploy']) await p.click('#' + id)
  await p.waitForSelector('#gunProgress:visible')
  assert.match(await p.textContent('#gunProgress'), /AK-47/)
  await p.evaluate(() => {
    const m = testMatch()
    m.damage(m.player, m.actors[1], true, 100, 0)
  })
  await p.waitForFunction(() => document.querySelector('#gunProgress').textContent.includes('M4A1-S'))
  console.log('Gun Run deployed and advanced')
  await p.reload()
  await p.click('#bhop')
  await p.click('#hopNight')
  await p.selectOption('#stagePick', '9')
  await p.click('#trainStage')
  await p.waitForFunction(() => document.querySelector('#runLevel').textContent.includes('Practice 10'))
  assert.equal(await p.textContent('#runName'), 'Afterburn')
  await p.evaluate(() => {
    const m = testMatch(),
      pad = m.hop.track.at(-1)
    Object.assign(m.player, { x: pad.x, z: pad.z, y: pad.h, ground: true, vy: 0 })
  })
  await p.waitForSelector('#repeatStage')
  assert.equal(await p.locator('#sendRun,#hopPrize').count(), 0)
  await p.click('#exitStage')
  await p.click('#zombies')
  await p.click('#survive0')
  await p.waitForFunction(() => document.querySelector('#mode').textContent.includes('8 to bonus'))
  await p.evaluate(() => {
    for (let i = 0; i < 8; i++) testMatch().horde.reward(false, true, false)
  })
  await p.waitForFunction(() => document.querySelector('#mode').textContent.includes('2× cash'))
  assert.deepEqual(errors, [])
  console.log('Practice isolation and Zombies HUD passed')
} finally {
  await b.close()
}
