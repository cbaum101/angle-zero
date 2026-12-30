// Full production build, including UI navigation, equipment and a local match.
// Run "npm run build" first, then CHROMIUM=/path/to/chromium node tests/pulse24.mjs
import { preview } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'

const server = await preview({ preview: { host: '127.0.0.1', port: 0 } })
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/tmp/chromium',
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  p.setDefaultTimeout(60000)
  p.on('pageerror', (e) => {
    errors.push(e.message)
    console.warn(e.message)
  })
  p.on('console', (m) => {
    if (m.type() === 'error') {
      errors.push(m.text().slice(0, 180))
      console.warn(errors.at(-1))
    }
  })
  const click = (id) => p.click('#' + id)
  const read = () => p.evaluate(() => JSON.parse(localStorage.getItem('az-local-v1')).wallet)
  const shot = async (name) => {
    if (process.env.CAPTURE) {
      await p.waitForTimeout(350)
      await p.screenshot({ path: process.env.CAPTURE + name + '.jpg', quality: 95 })
    }
    console.log(name)
  }
  await p.addInitScript(() => {
    if (!localStorage.getItem('az-local-v1'))
      localStorage.setItem(
        'az-local-v1',
        JSON.stringify({
          mode: 0,
          side: 0,
          map: 0,
          mute: false,
          volume: 65,
          adaptive: false,
          wallet: { credits: 300, items: [24, 28, 19, 26, 30].map((id, seed) => ({ id, seed, wear: 0 })) },
        }),
      )
    window.pitches = []
    const create = AudioContext.prototype.createOscillator
    AudioContext.prototype.createOscillator = function () {
      const o = create.call(this)
      const set = o.frequency.setValueAtTime.bind(o.frequency)
      o.frequency.setValueAtTime = (f, t) => {
        window.pitches.push(f)
        return set(f, t)
      }
      return o
    }
  })
  await p.goto(server.resolvedUrls.local[0] + '?renderer=webgl')
  await p.waitForSelector('#start:enabled')
  await click('casesTab')
  const before = await read()
  await shot('collections')
  await click('case11')
  await shot('flux')
  await click('tryItem24')
  await shot('ion')
  assert.equal(await p.locator('#sampleWeapon option').count(), 34)
  await click('sound')
  assert.ok(await p.isDisabled('#sampleSound'))
  await click('sound')
  await click('sampleSound')
  assert.ok(await p.evaluate(() => window.pitches.includes(2760)))
  await p.selectOption('#sampleWeapon', 'rif_m4a1')
  await click('sample26')
  assert.equal(await p.inputValue('#sampleWeapon'), 'rif_m4a1')
  await shot('phase')
  await click('sample28')
  await shot('ice')
  assert.equal(await p.locator('#sampleSound').count(), 0)
  await click('sample30')
  await shot('orchid')
  await click('sample19')
  await shot('crescent')
  await p.keyboard.press('Escape')
  await p.waitForSelector('#tryItem24')
  await click('collections')
  await click('case12')
  await click('tryItem25')
  await p.selectOption('#sampleWeapon', 'rif_m4a1_s')
  await shot('solar')
  await click('sample27')
  await p.selectOption('#sampleWeapon', 'snip_awp')
  await shot('reactor')
  await click('sample29')
  await shot('rush')
  await click('sample31')
  await shot('acid')
  await click('backToCase')
  await p.waitForSelector('#tryItem25')
  assert.deepEqual(await read(), before, 'preview must not affect inventory or spend credits')
  await click('lockerTab')
  for (const i of [0, 1, 2]) await click('equip' + i)
  const equipped = await read()
  assert.deepEqual([equipped.gun, equipped.hands, equipped.blade], [0, 1, 2])
  await click('arsenalTab')
  await click('item0')
  await shot('arsenal')
  await click('finish18_3')
  assert.match(await p.innerText('#finishName'), /phase shift/i)
  await click('finish18_0')
  await click('item6')
  assert.match(await p.innerText('#finishName'), /ice circuit/i)
  await shot('hands')
  await p.reload()
  await p.waitForSelector('#start:enabled')
  assert.deepEqual((await read()).items, equipped.items)
  for (const id of ['start', 'join0', 'deploy']) await click(id)
  await p.waitForSelector('#hud:visible')
  await p.waitForTimeout(1600)
  await shot('play')
  await p.mouse.down()
  await p.waitForTimeout(850)
  await p.mouse.up()
  await shot('fired')
  assert.ok(
    await p.evaluate(() => window.pitches.includes(2760)),
    'live shot should use equipped Ion Cascade',
  )
  await p.keyboard.press('r')
  await p.waitForTimeout(1200)
  await p.keyboard.press('3')
  await p.waitForTimeout(750)
  await shot('knife')
  await p.keyboard.press('f')
  await p.waitForTimeout(450)
  await shot('inspect')
  assert.deepEqual(errors, [])
  console.log(
    'Preview and Crossline passed. Local Ion transients',
    await p.evaluate(() => window.pitches.filter((x) => x === 2760).length),
  )
} finally {
  await browser.close()
  await server.close()
}
