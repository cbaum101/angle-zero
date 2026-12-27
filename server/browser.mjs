import { start } from './start.mjs'
import { once } from 'node:events'
import { chromium } from 'playwright-core'
import { build } from 'esbuild'
import assert from 'node:assert/strict'
const server = start(0)
await once(server.website, 'listening')
const url = 'http://127.0.0.1:' + server.website.address().port
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM })
try {
  const result = await build({
    stdin: {
      contents: `
 import {dedicated,linkDedicated} from './src/dedicated.ts'
 import {Match} from './src/sim.ts'
 const dialog=document.querySelector('dialog')
 dialog.showModal()
 dedicated(dialog.querySelector('section'),r=>{
   dialog.close()
   const m=window.match=new Match(0,2,false,false,undefined,r.map,r.side)
   window.closeRoom=linkDedicated(m,r,()=>{})
 })`,
      resolveDir: process.cwd(),
    },
    bundle: true,
    write: false,
    format: 'iife',
  })
  for (let map = 0; map < 7; map++) {
    const pages = []
    for (let i = 0; i < 2; i++) {
      const p = await browser.newPage()
      p.setDefaultTimeout(9000)
      await p.route(url + '/', (route) =>
        route.fulfill({ body: '<dialog><section></section></dialog>', contentType: 'text/html' }),
      )
      await p.goto(url)
      await p.addScriptTag({ content: result.outputFiles[0].text })
      await p.click('summary')
      await p
        .locator('input')
        .first()
        .fill('Player' + i)
      pages.push(p)
    }
    const [a, b] = pages
    await a.selectOption('select', String(map))
    await a.locator('button').first().click()
    await a.waitForFunction(() =>
      document.querySelector('[role=status]').textContent.startsWith('Share code'),
    )
    await b
      .locator('input')
      .last()
      .fill(await a.locator('input').last().inputValue())
    await b.locator('button').last().click()
    for (const [i, p] of pages.entries()) {
      await p.waitForFunction(() => window.match?.netReady && window.match.ping > 0)
      assert.deepEqual(await p.evaluate(() => [match.side, match.map, match.actors[1].alias]), [
        i,
        map,
        'Player' + (1 - i),
      ])
    }
    await a.evaluate(() => closeRoom())
    await Promise.all(pages.map((p) => p.close()))
    console.log('Dedicated browser lobby host, join, spawn, server RTT and teardown passed on map', map)
  }
} finally {
  await browser.close()
  server.close()
}
