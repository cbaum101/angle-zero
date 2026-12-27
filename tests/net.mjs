import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const b = await chromium.launch({
  executablePath: '/tmp/chromium',
  args: [
    '--enable-unsafe-swiftshader',
    '--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
  ],
})
const errors = []
async function page() {
  const p = await b.newPage({ viewport: { width: 540, height: 340 } })
  p.setDefaultTimeout(95000)
  p.on('pageerror', (e) => {
    console.log(e.message)
    errors.push(e.message)
  })
  p.on('response', (r) => {
    if (r.url().includes('/api/') && !r.url().endsWith('/pipe'))
      console.log(r.url().split('/').pop(), r.status())
  })
  await p.addInitScript(() => {
    if (!localStorage.getItem('az-local-v1'))
      localStorage.setItem(
        'az-local-v1',
        JSON.stringify({ mute: true, shadows: false, scale: 0.5, lean: true, points: 512 }),
      )
  })
  await p.goto('http://localhost:8801/')
  await p.waitForSelector('#start:enabled')
  return p
}
async function login(p, name, pass, reg = false) {
  await p.click(reg ? '#newProfile' : '#account')
  await p.fill('[name=username]', name)
  await p.fill('[name=password]', pass)
  await p.click('#register')
  if (name === 'dev') {
    await p.waitForSelector('#accountPanel form:not(:has([name=username]))')
    await p.fill('[name=password]', 'sample test pwd 1234')
    await p.click('#register')
  }
  await p.waitForFunction((n) => document.querySelector('#account').textContent === n, name)
  await p.waitForSelector('#start:enabled')
}
try {
  const a = await page()
  await a.screenshot({ path: '/tmp/azmenu10.jpg' })
  await login(a, 'dev', process.env.TEST_TEMP)
  await a.waitForSelector('#debug:visible')
  const g = await page()
  await login(g, 'testguest', 'sample test pwd 1234', true)
  assert.equal(await g.isVisible('#debug'), false)
  for (const map of [0, 1]) {
    if (map === 1)
      await g.evaluate(() => {
        window.RTCPeerConnection = undefined
      })
    await a.click('#duel')
    await a.selectOption('#duelMap', String(map))
    await a.click('#hostRoom')
    const code = await a.innerText('#rooms strong')
    await g.click('#duel')
    await g.fill('#roomKey', code)
    await g.click('#joinRoom')
    for (const p of [a, g])
      await p.waitForFunction(
        () =>
          !document.querySelector('#hud').hidden &&
          document.querySelector('#mode').textContent.includes('ms') &&
          !document.querySelector('#banner').textContent.includes('Sync'),
      )
    for (const p of [a, g]) {
      await p.bringToFront()
      if (await p.isVisible('#resume')) await p.click('#resume')
      await p.keyboard.down('Tab')
      await p.waitForFunction(() => {
        const entries = [...document.querySelectorAll('#board:not([hidden]) .duelPing')]
        return entries.length === 2 && entries.every((el) => /[1-9]\d* ms/.test(el.textContent))
      })
      const mode = await p.textContent('#mode')
      console.log(mode, await p.locator('.duelPing').allTextContents())
      if (map === 1) assert.ok(mode.includes('Relay'))
      await p.keyboard.up('Tab')
      await p.waitForSelector('#board', { state: 'hidden' })
    }
    console.log(
      'duel',
      map,
      await a.innerText('#arenaName'),
      await g.innerText('#arenaName'),
      await a.innerText('#enemy'),
      await g.innerText('#enemy'),
    )
    await a.bringToFront()
    await a.keyboard.press('F3')
    await a.waitForSelector('#devReadout:visible')
    await a.keyboard.press('F3')
    await g.bringToFront()
    if (!(await g.isVisible('#quit'))) await g.keyboard.press('p')
    await g.click('#quit')
    await a.waitForSelector('#dialog .close:visible')
    await a.click('#dialog .close')
  }
  assert.deepEqual(errors, [])
  console.log('PASS')
} finally {
  await b.close()
}
