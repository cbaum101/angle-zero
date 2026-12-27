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
  await p.addInitScript(() =>
    localStorage.setItem(
      'az-local-v1',
      JSON.stringify({ mute: true, scale: 0.8, adaptive: false }),
    ),
  )
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto(pathToFileURL(process.env.PLAY || 'dist/offline/PLAY.html').href)
  await p.waitForSelector('#start:enabled')
  assert.equal(await p.locator('#azBoot').count(), 0)
  assert.equal(await p.isVisible('#error'), false)
  await p.screenshot({ path: 'docs/home.jpg', quality: 93 })
  await p.click('#arsenalTab')
  await p.waitForTimeout(1300)
  await p.screenshot({ path: 'docs/arsenal.jpg', quality: 91 })
  await p.click('#playTab')
  await p.click('#start')
  await p.click('#join0')
  await p.click('#deploy')
  await p.waitForSelector('#hud:visible')
  assert.ok((await p.innerText('#gun')).length)
  await p.evaluate(
    () =>
      new Promise((resolve) => {
        let n = 0
        function frame() {
          if (++n === 8) resolve()
          else requestAnimationFrame(frame)
        }
        requestAnimationFrame(frame)
      }),
  )
  await p.screenshot({ path: 'docs/crossline.jpg', quality: 92 })
  assert.deepEqual(errors, [])
  console.log('Local launch and deployment passed')
} finally {
  await browser.close()
}
