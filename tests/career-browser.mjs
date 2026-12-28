import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const bundle = await build({
  stdin: {
    contents: `
import './src/style.css'
import './src/vault.css'
import {career} from './src/career'
import {makeWallet} from './src/vault'
const w=makeWallet()
Object.assign(w.stats,{kills:30,matches:2,wins:1,deaths:12,headshots:8,bestStreak:5})
career({points:230,passXP:4567,season:Date.now(),prestige:0,banked:0,wallet:w},
(id,title,body)=>{document.getElementById('dialog').innerHTML='<h2>'+title+'</h2>'+body},()=>{document.title='shop'})
`,
    resolveDir: process.cwd(),
  },
  outdir: 'unused',
  loader: { '.webp': 'dataurl', '.woff2': 'dataurl', '.woff': 'dataurl' },
  bundle: true,
  write: false,
})
const b = await chromium.launch({ executablePath: process.env.CHROMIUM })
try {
  const p = await b.newPage()
  await p.setContent('<main id="overlay"><div id="dialog" class="wide"></div></main>')
  for (const f of bundle.outputFiles)
    await (f.path.endsWith('.css') ? p.addStyleTag({ content: f.text }) : p.addScriptTag({ content: f.text }))
  assert.match(await p.innerText('.crLead'), /2.50/)
  await p.click('[data-page=awards]')
  assert.equal(await p.locator('.crAwards article').count(), 15)
  assert.equal(await p.locator('.crAwards .crWon').count(), 3)
  await p.click('[data-page=pass]')
  assert.match(await p.innerText('.crPassProgress'),/33 XP to tier 46/)
  assert.match(await p.innerText('.crPassProgress'),/900 · 9 case tokens/i)
  assert.equal(await p.locator('.crPassProgress [role=progressbar]').getAttribute('aria-valuenow'),'67')
  assert.equal(await p.locator('.crTier').count(), 100)
  assert.equal(await p.locator('.crTier.crWon').count(), 45)
  for (const [width, height] of [
    [1280, 720],
    [390, 844],
  ]) {
    await p.setViewportSize({ width, height })
    await p.click('[data-jump="100"]')
    assert(
      await p
        .locator('.crTrack')
        .evaluate((t) => t.scrollTop > 0 && t.scrollTop + t.clientHeight >= t.scrollHeight - 2),
    )
    assert(await p.locator('#dialog').evaluate((t) => t.scrollWidth <= t.clientWidth + 1))
    await p.click('[data-jump="1"]')
    assert(await p.locator('.crTrack').evaluate((t) => t.scrollTop < 2))
  }
  await p.click('#wallet')
  assert.equal(await p.title(), 'shop')
  console.log('Career ratios, achievement thresholds, 100 tiers, scroll jumps and shop handoff passed')
} finally {
  await b.close()
}
