import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const p = await browser.newPage()
  p.setDefaultTimeout(90000)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto(pathToFileURL(process.env.PLAY || 'dist/offline/PLAY.html').href)
  await p.waitForSelector('#start:enabled')
  assert.equal(await p.locator('#azBoot').count(), 0)
  assert.equal(await p.isVisible('#error'), false)
  await p.click('#start')
  await p.click('#join0')
  await p.click('#deploy')
  await p.waitForSelector('#hud:visible')
  assert.ok((await p.innerText('#gun')).length)
  assert.deepEqual(errors, [])
  console.log('Local launch and deployment passed')
} finally {
  await browser.close()
}
