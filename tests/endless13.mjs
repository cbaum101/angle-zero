import { createServer } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const server = await createServer({
  server: { host: '127.0.0.1', port: 4755, fs: { allow: ['.', '../game/node_modules/@fontsource'] } },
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
  await p.route('**/desk.html', (r) =>
    r.fulfill({ contentType: 'text/html', body: '<!doctype html><body><div id="caseDesk"></div></body>' }),
  )
  await p.goto('http://127.0.0.1:4755/desk.html')
  await p.evaluate(async () => {
    await import('/src/style.css')
    await import('/src/cases.css')
    await import('/src/update.css')
    const { caseDesk } = await import('/src/cases.ts')
    const { makeWallet } = await import('/src/vault.ts')
    const w = (window.wallet = makeWallet())
    caseDesk(document.querySelector('#caseDesk'), w, { level: () => 1, instant: () => false, save: () => {} }).show()
  })
  await p.click('#case10')
  assert.match(await p.innerText('#caseDesk'), /0.6%/)
  await p.click('#spend')
  await p.waitForSelector('.keySplash')
  await p.waitForSelector('.keySplash', { state: 'hidden', timeout: 3000 })
  await p.waitForSelector('.slot23Row.landed',{timeout:5000})
  const prize=await p.evaluate(()=> {
    const result=wallet.items.at(-1)
    const cells=Array.from(document.querySelectorAll('.slot23Reel [data-stop]'))
    const errors=cells.map(el=>{
      const rect=el.getBoundingClientRect()
      const drum=el.closest('.slot23Reel').getBoundingClientRect()
      return Math.abs(rect.y + rect.height/2 - drum.y - drum.height/2)
    })
    return {
      shown:[+cells[0].dataset.wear,+cells[1].dataset.item,+cells[2].dataset.seed],
      saved:[result.wear,result.id,result.seed],errors
    }
  })
  assert.deepEqual(prize.shown,prize.saved)
  assert.ok(prize.errors.length===3 && prize.errors.every(d=>d<1),JSON.stringify(prize))
  await p.waitForSelector('.outcome', { timeout: 6000 })
  assert.doesNotMatch(await p.innerText('.outcome'), /Infinity|NaN/)
  await p.click('#repeat')
  await p.click('#skip')
  assert.deepEqual(await p.evaluate(() => [wallet.credits, wallet.opened, wallet.items.length]), [2, 2, 2])
  // The jackpot itself can be the highest-value item, so use a known spare.
  await p.evaluate(() => {wallet.items[0]={id:0, wear:1, seed:0}})
  await p.click('#forge13')
  await p.click('#in13_0')
  await p.click('#auto13_1')
  await p.click('#roll13')
  await p.waitForFunction(()=>document.querySelector('#dial output')?.textContent.startsWith('Roll '))
  assert.ok(await p.locator("#dial").evaluate(el=>{const r=el.getBoundingClientRect(), page=el.closest(".casePage").getBoundingClientRect();return r.top>=page.top && r.bottom<=page.bottom}))
  const first=await p.innerText('#dial output')
  await p.waitForTimeout(220)
  assert.notEqual(first,await p.innerText('#dial output'))
  await p.waitForSelector('.caseNotice')
  assert.match(await p.innerText('.caseNotice'),/Won|Miss/)
  assert.deepEqual(errs, [])
  console.log('Free open, key, prize alignment, repeat, skip and real-time upgrader passed')
} finally {
  await b.close()
  await server.close()
}
