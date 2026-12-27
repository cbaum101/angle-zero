import { createServer } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const server = await createServer({
  server: { host: '127.0.0.1', port: 4756, fs: { allow: ['.', '../game/node_modules/@fontsource'] } },
  optimizeDeps: { holdUntilCrawlEnd: false },
})
await server.listen()
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/tmp/chromium',
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const p = await b.newPage({ viewport: { width: 1200, height: 720 } })
  const errs = []
  p.on('pageerror', (e) => errs.push(String(e)))
  await p.route('**/looks.html', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><body style="margin:0;color:white"><div id="front"></div><div id="overlay"><div id="dialog" class="wide"></div></div></body>',
    }),
  )
  await p.goto('http://127.0.0.1:4756/looks.html')
  await p.evaluate(async () => {
    await import('/src/style.css')
    const { initCustom, customize } = await import('/src/custom.ts')
    initCustom()
    customize(
      (id, title, html) => (dialog.innerHTML = '<h2>' + title + '</h2>' + html),
      () => (overlay.hidden = true),
    )
  })
  await p.click('[aria-label="Glacier"]')
  await p.click('[aria-label="Ruby"]')
  await p.click('[aria-label="Flash"]')
  await p.waitForTimeout(450)
  await p.screenshot({ path: '/tmp/looks13.jpg' })
  await p.click('#azApplyLook')
  await p.reload()
  await p.evaluate(async () => {
    await import('/src/style.css')
    const { initCustom } = await import('/src/custom.ts')
    initCustom()
    overlay.hidden = true
  })
  await p.waitForSelector('.azLookLayer svg')
  await p.screenshot({ path: '/tmp/looks13home.jpg' })
  assert.deepEqual(await p.evaluate(() => JSON.parse(localStorage.getItem('az-operator-look-v1'))), [1, 2, 1])
  assert.deepEqual(errs, [])
  console.log('Preview, color, visor, patch, equip and reload passed')
} finally {
  await b.close()
  await server.close()
}
