import { build } from 'esbuild'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const bundle = await build({
  stdin: {
    contents:
      readFileSync('src/main.ts', 'utf8') +
      "\nimport {runRoute} from '../tests/route.mjs';import {neonRoute} from '../tests/neonRoute.mjs';Object.assign(window,{finishTrial:()=>{ const tick=m.tick.bind(m);m.tick=()=>{m.tick=tick;m.hop.night?neonRoute(m):runRoute(m)}}})",
    loader: 'ts',
    resolveDir: process.cwd() + '/src',
  },
  // Shorten the clock and fix target placement. Use production aiming and scoring.
  plugins: [
    {
      name: 'drillClock',
      setup(builder) {
        builder.onLoad({ filter: /firingRange[.]ts$/ }, ({ path }) => ({
          loader: 'ts',
          contents: readFileSync(path, 'utf8')
            .replace('duration = 30000', 'duration = 2600')
            .replace('Math.random() * free.length', '0'),
        }))
      },
    },
  ],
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
  p.setDefaultTimeout(30000)
  const errors = []
  let saved = 0,
    runCalls = 0,
    drillCalls = 0
  const ranks = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.route('**/*', (route) => {
    const path = new URL(route.request().url()).pathname
    if (path.startsWith('/api/')) {
      const data = route.request().postDataJSON()
      let json = {}
      if (path === '/api/me') json = { name: 'dev' }
      if (path === '/api/save') json = { rev: ++saved }
      if (path === '/api/boards') json = { rows: data.metric === 'highline' ? ranks : [] }
      if (path === '/api/highline') {
        assert.equal(data.account, 'dev')
        assert.equal(data.ms, 56967)
        assert.equal(data.splits.length, 10)
        runCalls++
        if (!ranks.length) ranks.push({ name: 'dev', rank: 1, score: 56.967 })
        json = { record: false, improved: runCalls === 1 }
      }
      if (path === '/api/neon') {
        assert.equal(data.account,'dev')
        assert.equal(data.ms,71700)
        assert.equal(data.splits.length,10)
        json={record:false,improved:true}
      }
      if (path === '/api/range') {
        assert.equal(data.account, 'dev')
        assert.equal(data.drill, ['tiles', 'bullseye', 'sweep', 'micro','signal','pulse'][drillCalls])
        assert.ok(data.hits > 0)
        drillCalls++
        json = { improved: true }
      }
      return route.fulfill({ json })
    }
    if (path === '/') return route.fulfill({ body: html, contentType: 'text/html' })
    const file = bundle.outputFiles.find((f) => f.path.endsWith(path))
    if (!file) return route.abort()
    return route.fulfill({
      body: file.text,
      contentType: path.endsWith('.js') ? 'text/javascript' : 'text/css',
    })
  })
  p.on('pageerror', (e) => console.warn(e.message))
  await p.addInitScript(() => {
    sessionStorage.setItem('az-session', JSON.stringify({ name: 'dev', rev: 0, dirty: false }))
    sessionStorage.setItem(
      'az-profile-dev',
      JSON.stringify({ mode: 4, mute: true, lean: true, scale: 0.5, shadows: false }),
    )
    const old = HTMLCanvasElement.prototype.requestPointerLock
    HTMLCanvasElement.prototype.requestPointerLock = function (...args) {
      if (this.closest('#rangeStage')) return Promise.reject(Error('No pointer lock in aim test'))
      return old.apply(this, args)
    }
  })
  await p.goto('http://127.0.0.1/?renderer=webgl')
  await p.waitForFunction(() => !document.querySelector('#debug').hidden)
  for (let i = 1; i <= 2; i++) {
    console.log('Begin run', i)
    await p.click(i === 1 ? '#start' : '#again')
    await p.waitForSelector('#runTimer:visible')
    console.log('Running', i)
    await p.evaluate(() => finishTrial())
    await p.waitForSelector('#sendRun:visible')
    assert.equal(runCalls, i - 1)
    console.log('Submitting', i)
    await p.click('#sendRun')
    await p.waitForFunction(() => document.querySelector('#sendRun').textContent !== 'Submitting…')
    assert.equal(await p.textContent('#sendRun'), i === 1 ? 'Time posted' : 'Best time kept')
    await p.waitForSelector('#finishTop [data-place="1"]')
    assert.equal(await p.locator('#finishTop [data-place="1"]').count(), 1)
    assert.equal(runCalls, i)
  }
  await p.click('#back')
  await p.click('#bhop')
  await p.click('#hopNight')
  await p.click('#accept')
  await p.waitForSelector('#runTimer:visible')
  await p.waitForFunction(()=>document.querySelector('#runName').textContent==='Ignition')
  await p.screenshot({path:'/tmp/neon-check.jpg'})
  await p.evaluate(()=>finishTrial())
  await p.waitForSelector('#sendRun:visible')
  assert.match(await p.textContent('#dialog'),/Neon Drift/)
  await p.click('#sendRun')
  await p.waitForFunction(()=>document.querySelector('#sendRun').textContent==='Time posted')
  await p.click('#back')
  console.log('Neon passed. Range')
  await p.click('#rangeTab')
  for (const [index, key] of ['tiles', 'bullseye', 'sweep', 'micro','signal','pulse'].entries()) {
    await p.click('#drill_' + key)
    await p.click('#startDrill')
    await p.waitForSelector('#rangeStage')
    await p.waitForTimeout(2300)
    await p.evaluate((key) => {
      const el = document.querySelector('#rangeStage canvas')
      const rect = el.getBoundingClientRect()
      let x = 240,
        y = 216
      if (key === 'sweep') {
        // Read the moving orange ring from the rendered frame.
        const data = el.getContext('2d').getImageData(120, 160, 1360, 260).data
        const i = data.findIndex((v, j) => j % 4 === 0 && v === 255 && data[j + 1] === 116)
        if (i < 0) throw Error('moving plate not drawn')
        x = 120 + ((i / 4) % 1360)
        y = 160 + Math.floor(i / 4 / 1360) + 39
      }
      const pt = {
        clientX: rect.x + (rect.width * x) / 1600,
        clientY: rect.y + (rect.height * y) / 900,
        bubbles: true,
      }
      el.dispatchEvent(new MouseEvent('mousemove', pt))
      el.dispatchEvent(new MouseEvent('mousedown', pt))
    }, key)
    await p.waitForSelector('#rangePoints', { timeout: 10000 })
    assert.equal(drillCalls, index)
    await p.click('#postDrill', { timeout: 5000 })
    await p.waitForFunction(() => document.querySelector('#postDrill').textContent === 'Score posted')
    assert.equal(drillCalls, index + 1)
  }
  await p.click('#startDrill')
  await p.keyboard.press('Escape')
  await p.waitForSelector('#startDrill')
  assert.equal(drillCalls, 6)
  assert.deepEqual(errors, [])
  console.log(
    'Two complete 98-jump Highline runs, explicit dev submissions and all six aim drills passed',
  )
} finally {
  await b.close()
}
