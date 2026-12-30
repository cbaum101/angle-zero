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
  const { caseCatalog, kits, wear } = await p.evaluate(async () => {
    await import('/src/style.css')
    await import('/src/cases.css')
    await import('/src/update.css')
    const { caseDesk } = await import('/src/cases.ts')
    const { makeWallet, caseCatalog, kits, wear } = await import('/src/vault.ts')
    const w = (window.wallet = makeWallet())
    caseDesk(document.querySelector('#caseDesk'), w, { level: () => 1, instant: () => false, save: () => {} }).show()
    return { caseCatalog, kits, wear }
  })

  async function checkStrip(index, count) {
    const rows = await p.locator('.slot23Row').evaluateAll((rows) =>
      rows.map((row) => ({
        cards: Array.from(row.querySelectorAll('.symbol23'), (el) => ({
          id: +el.dataset.item,
          title: el.querySelector('strong')?.textContent,
          art: el.querySelector('.itemArt use')?.getAttribute('href'),
        })),
        stops: Array.from(row.querySelectorAll('[data-stop]'), (el) => +el.dataset.item),
      })),
    )
    const eligible = caseCatalog[index].drops.map((d) => d.id)
    const displayed = await p
      .locator('.pool23 > div')
      .evaluateAll((cells) =>
        cells.map((el) => [el.querySelector('span').textContent, el.querySelector('b').textContent]),
      )
    assert.deepEqual(
      displayed,
      caseCatalog[index].drops.map(({ id, odds }) => [kits[id], odds + '%']),
    )
    const saved = await p.evaluate((n) => wallet.items.slice(-n), count)
    assert.equal(rows.length, count)
    rows.forEach(({ cards, stops }, i) => {
      assert.ok(
        cards.length > 3 &&
          cards.every(
            ({ id, title, art }) => eligible.includes(id) && title === kits[id] && art === '#azloot' + id + '_',
          ),
        caseCatalog[index].name,
      )
      assert.deepEqual(stops, [saved[i].id])
    })
    return saved
  }
  async function checkLanding(count) {
    await p.waitForFunction((n) => document.querySelectorAll('.slot23Row.landed').length === n, count, {
      timeout: 10000,
    })
    const offsets = await p.locator('.slot23Row').evaluateAll((rows) =>
      rows.map((row) => {
        const r = row.getBoundingClientRect()
        const winner = row.querySelector('[data-stop]').getBoundingClientRect()
        return Math.abs(r.x + r.width / 2 - winner.x - winner.width / 2)
      }),
    )
    assert.ok(offsets.length === count && offsets.every((dx) => dx < 1), JSON.stringify(offsets))
  }
  async function checkResults(saved) {
    await p.waitForSelector('.outcome', { timeout: 6000 })
    const cards = await p.locator('.outcome .dropCard').allTextContents()
    assert.equal(cards.length, saved.length)
    saved.forEach((item, i) => {
      assert.ok(cards[i].includes(kits[item.id]), cards[i])
      assert.ok(cards[i].includes(wear[item.wear] + ' · #' + item.seed), cards[i])
    })
    assert.deepEqual(await p.evaluate((n) => wallet.items.slice(-n), saved.length), saved)
  }

  await p.click('#case10')
  assert.match(await p.innerText('#caseDesk'), /0.6%/)
  await p.click('#spend')
  await p.waitForSelector('.keySplash')
  await p.waitForSelector('.keySplash', { state: 'hidden', timeout: 3000 })
  const prize = await checkStrip(10, 1)
  const band = p.locator('.band23')
  const start = await band.boundingBox()
  await p.waitForTimeout(220)
  const moving = await band.boundingBox()
  assert.ok(moving.x < start.x - 5 && Math.abs(moving.y - start.y) < 1, 'Cards should scroll left')
  await checkLanding(1)
  await checkResults(prize)
  assert.doesNotMatch(await p.innerText('.outcome'), /Infinity|NaN/)
  await p.click('#repeat')
  await p.click('#skip')
  assert.deepEqual(await p.evaluate(() => [wallet.credits, wallet.opened, wallet.items.length]), [2, 2, 2])

  // A multi-open should still line up when the window changes size during the spin.
  await p.click('#keep')
  await p.click('#qty10')
  await p.click('#spend')
  const batch = await checkStrip(10, 10)
  await p.waitForSelector('.keySplash', { state: 'hidden', timeout: 3000 })
  await p.setViewportSize({ width: 943, height: 643 })
  await checkLanding(10)
  await checkResults(batch)
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await p.click('#repeat')
  assert.equal(await p.locator('.slot23Row').count(), 0)
  assert.equal(await p.locator('.outcome .dropCard').count(), 10)
  assert.deepEqual(await p.evaluate(() => [wallet.credits, wallet.opened, wallet.items.length]), [22, 22, 22])
  await p.emulateMedia({ reducedMotion: 'no-preference' })
  await p.setViewportSize({ width: 1200, height: 720 })

  // Exercise every other pool and ensure skipping cannot reroll the saved prize.
  await p.evaluate(() => {
    wallet.credits = 5000
  })
  for (let index = 0; index < caseCatalog.length; index++) {
    if (index === 10) continue
    await p.click('#collections')
    await p.click('#case' + index)
    await p.click('#spend')
    const saved = await checkStrip(index, 1)
    await p.click('#skip')
    await checkResults(saved)
  }
  // The jackpot itself can be the highest-value item, so use a known spare.
  await p.evaluate(() => {
    wallet.items[0] = { id: 0, wear: 1, seed: 0 }
  })
  await p.click('#forge13')
  await p.click('#in13_0')
  await p.click('#auto13_1')
  await p.click('#roll13')
  await p.waitForFunction(() => document.querySelector('#dial output')?.textContent.startsWith('Roll '))
  assert.ok(
    await p.locator('#dial').evaluate((el) => {
      const r = el.getBoundingClientRect(),
        page = el.closest('.casePage').getBoundingClientRect()
      return r.top >= page.top && r.bottom <= page.bottom
    }),
  )
  const first = await p.innerText('#dial output')
  await p.waitForTimeout(220)
  assert.notEqual(first, await p.innerText('#dial output'))
  await p.waitForSelector('.caseNotice')
  assert.match(await p.innerText('.caseNotice'), /Won|Miss/)
  assert.deepEqual(errs, [])
  console.log(
    'Horizontal motion, prize pools, centered stops, 10-case resize, reduced motion, skip and upgrader passed',
  )
} finally {
  await b.close()
  await server.close()
}
