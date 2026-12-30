// Run after npm run build with CHROMIUM set to a local Chromium executable.
import { preview } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'

const server = await preview({ preview: { host: '127.0.0.1', port: 0 } })
let b
try {
  b = await chromium.launch({
    executablePath: process.env.CHROMIUM || '/tmp/chromium',
    args: ['--enable-unsafe-swiftshader'],
  })
  const p = await b.newPage({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' })
  p.setDefaultTimeout(20000)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.addInitScript(() => {
    if (!localStorage.getItem('az-local-v1'))
      localStorage.setItem(
        'az-local-v1',
        JSON.stringify({
          mute: true,
          instantCases: true,
          wallet: {
            credits: 300,
            playSeconds: 1250,
            gifts: 2,
            items: [
              { id: 0, seed: 1, wear: 1 },
              { id: 0, seed: 2, wear: 1 },
            ],
          },
        }),
      )
  })
  const read = () => p.evaluate(() => JSON.parse(localStorage.getItem('az-local-v1')).wallet)
  const click = (id) => p.locator('#' + id).click()
  const cards = () => p.locator('.symbol23').evaluateAll((a) => a.map((el) => el.dataset.item))
  const select = async () => {
    await p.waitForSelector('#start:enabled', { timeout: 75000 })
    await click('casesTab')
    await click('case5')
  }
  await p.goto(server.resolvedUrls.local[0] + '?renderer=webgl')
  await select()
  assert.equal(await p.getAttribute('#animToggle', 'aria-pressed'), 'false')
  await click('enableReel')
  await p.reload()
  await select()
  assert.equal(await p.getAttribute('#animToggle', 'aria-pressed'), 'true')
  await click('spend')
  const strip = await cards()
  await p.waitForTimeout(1100)
  const band = p.locator('.band23')
  const a = await band.boundingBox()
  await p.waitForTimeout(290)
  const z = await band.boundingBox()
  assert.ok(z.x < a.x - 10)
  assert.equal(z.y, a.y)
  await p.waitForSelector('.slot23Row.landed')
  const w = await read()
  assert.equal(w.credits, 120)
  assert.equal(w.items.length, 3)
  assert.equal(+(await p.getAttribute('[data-stop]', 'data-item')), w.items.at(-1).id)
  const center = async (selector) => {
    const rect = await p.locator(selector).boundingBox()
    return rect.x + rect.width / 2
  }
  assert.ok(Math.abs((await center('[data-stop]')) - (await center('.slot23Row'))) < 1)
  await p.waitForSelector('.outcome')
  await click('replayCase')
  assert.deepEqual(await cards(), strip)
  await click('skip')
  assert.deepEqual(await read(), w)
  console.log('Reel lands on saved drop, replays the same strip and respects the explicit motion setting')
  await click('forge13')
  await click('in13_0')
  await click('out13_0')
  await p.locator('#zone').focus()
  await p.keyboard.press('Home')
  for (let i = 0; i < 20; i++) await p.keyboard.press('ArrowRight')
  assert.equal(await p.innerText('#zoneValue'), '20%')
  assert.equal(await p.locator('#dial').evaluate((e) => e.style.getPropertyValue('--start')), '72deg')
  await click('roll13')
  await p.waitForSelector('#dial.spinning')
  assert.ok(await p.isDisabled('#zone'))
  const roll = () => p.innerText('#dial output')
  const needle = () => p.locator('#dial i').evaluate((e) => e.style.transform)
  const first = await roll()
  await p.waitForTimeout(275)
  assert.notEqual(await roll(), first)
  await p.waitForSelector('#dial[data-result]')
  const settled = [await roll(), await needle(), await read()]
  await click('replayUpgrade')
  await click('skipUpgrade')
  assert.deepEqual([await roll(), await needle(), await read()], settled)
  await click('resetUpgrade')
  await p.setViewportSize({ width: 390, height: 844 })
  assert.ok((await p.locator('#dial').boundingBox()).width > 120)
  await p.locator('#zone').click({ position: { x: 4, y: 6 } })
  assert.notEqual(await p.innerText('#zoneValue'), '20%')
  await p.setViewportSize({ width: 1280, height: 720 })
  console.log('Slider, live roll, replay and narrow layout passed')
  await click('settingsTab')
  await click('prefTab3')
  await p.selectOption('[data-setting=caseMotion] select', { index: 2 })
  await click('done')
  assert.equal(await p.getAttribute('#animToggle', 'aria-pressed'), 'false')
  await click('collections')
  await click('case5')
  assert.ok(await p.isVisible('#enableReel'))
  await click('animToggle')
  await click('gifts13')
  const before = await read()
  await click('gift13Time')
  const gift = await read()
  assert.equal(gift.credits, before.credits)
  assert.equal(gift.cases, before.cases)
  assert.equal(gift.items.length, before.items.length + 1)
  assert.equal(gift.spins, before.spins + 1)
  assert.equal(+(await p.getAttribute('[data-stop]', 'data-item')), gift.items.at(-1).id)
  const giftStrip = await cards()
  await click('skip')
  assert.equal(await p.locator('#repeat').count(), 0)
  await click('replayCase')
  assert.deepEqual(await cards(), giftStrip)
  await click('skip')
  assert.deepEqual(await read(), gift)
  await click('keep')
  await p.waitForSelector('#gift13Time')
  assert.deepEqual(errors, [])
  console.log('Settings sync and milestone gift passed')
} finally {
  await b?.close()
  await server.close()
}
