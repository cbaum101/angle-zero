import { build } from 'esbuild'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM })
try {
  const p = await browser.newPage({ viewport: { width: 1100, height: 700 } })
  const bundle = await build({
    stdin: {
      resolveDir: process.cwd(),
      contents: `
import {gifts,giftsClick} from './src/gifts.ts'
import {makeWallet} from './src/vault.ts'
const w=makeWallet()
w.playSeconds=300
const screen=document.querySelector('#caseDesk')
function render(note){screen.innerHTML=gifts(w,10,render)}
screen.onclick=e=>giftsClick(e.target.id,w,10,render)
render('')
`,
    },
    bundle: true,
    write: false,
  })
  await p.setContent(
    '<style>' +
      readFileSync('src/cases.css', 'utf8') +
      readFileSync('src/gifts.css', 'utf8') +
      '</style><div id="caseDesk"></div>',
  )
  await p.addScriptTag({ content: bundle.outputFiles[0].text })
  await p.click('#gift13Time')
  assert.ok(await p.isDisabled('#gift13Time'))
  await p.click('#gift13Level')
  assert.equal(await p.innerText('#gift13Bonus'), 'Bonus × 1')
  await p.click('#gift13Daily')
  assert.ok(await p.isDisabled('#gift13Daily'))
  assert.equal(await p.locator('.giftSpin.turn').count(), 1)
  await p.evaluate(() =>
    Promise.all(document.getAnimations().map((a) => a.finished)),
  )
  assert.match(await p.innerText('.revealGift'), /WON \$/)
  await p.click('#gift13Bonus')
  assert.ok(await p.isDisabled('#gift13Bonus'))
  console.log(
    'Gift wheel daily, play and level claims, animation and bonus passed',
  )
} finally {
  await browser.close()
}
