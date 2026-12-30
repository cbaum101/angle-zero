// Run against the built client. No instrumentation or requests to a game server.
import { preview } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import pkg from '../package.json' with { type: 'json' }

const server = await preview({ preview: { host: '127.0.0.1', port: 0 } })
let browser
try {
  const url = server.resolvedUrls.local[0]
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || '/tmp/chromium',
    args: ['--enable-unsafe-swiftshader'],
  })
  const p = await browser.newPage({ viewport: { width: 960, height: 540 } })
  p.setDefaultTimeout(240000)
  const faults = []
  p.on('pageerror', (error) => faults.push(error.message))
  await p.route('**/*', (r) =>
    r.request().url().startsWith(url) && !r.request().url().includes('/api/') ? r.continue() : r.abort(),
  )
  await p.addInitScript(() =>
    localStorage.setItem(
      'az-local-v1',
      JSON.stringify({
        mode: 2,
        map: 0,
        mute: true,
        moving: false,
        graphicsRevision: 1,
        lean: false,
        scale: 1,
        shadows: true,
        adaptive: false,
      }),
    ),
  )
  await p.goto(url + '?renderer=webgl')
  await p.waitForSelector('#start:enabled')
  assert.ok((await p.textContent('#version')).includes(pkg.version))
  await p.click('#news')
  assert.ok((await p.textContent('.feature')).includes(pkg.version))
  await p.click('#newsDone')
  for (const id of ['start', 'join0', 'deploy']) await p.click('#' + id)
  await p.waitForSelector('#hud:visible')
  await p.waitForFunction(() => document.pointerLockElement?.id === 'world')
  console.log(await p.innerText('#arenaName'), await p.innerText('#mode'))
  await p.keyboard.press('x')
  await p.waitForSelector('#strafeCoach:visible')
  await p.keyboard.down('d')
  await p.waitForSelector('#strafeCoach[data-phase=brake]')
  await p.keyboard.up('d')
  await p.keyboard.press('x')
  await p.waitForSelector('#strafeCoach', { state: 'hidden' })
  await p.mouse.click(480, 270)
  await p.waitForFunction(() => document.querySelector('#ammo').textContent.startsWith('29'))
  await p.keyboard.press('r')
  await p.waitForFunction(
    () =>
      document.querySelector('#ammo').textContent.startsWith('30') &&
      document.querySelector('#ammo').textContent.includes('89'),
  )
  await p.keyboard.press('2')
  await p.waitForFunction(() => document.querySelector('#ammo').textContent.startsWith('12'))
  await p.keyboard.press('p')
  await p.waitForSelector('#resume')
  await p.click('#resume')
  await p.waitForSelector('#resume', { state: 'hidden' })
  assert.deepEqual(faults, [])
  console.log(
    'Built client',
    pkg.version,
    'Crossline warm-up, counter-strafe, fire, reload, swap and pause/resume passed',
  )
} finally {
  await browser?.close()
  await server.close()
}
