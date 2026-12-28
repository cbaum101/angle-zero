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
  await p.evaluate(async()=>{
    const { initCustom, customize }=await import('/src/custom.ts')
    const show=()=>{
      overlay.hidden=false
      initCustom(...[window.selected?.[0]??0,(...args)=>window.selected=args,window.selected?.[1]??0,window.selected?.[2]??0])
      customize((id,title,html)=>(dialog.innerHTML=html),()=>overlay.hidden=true)
    }
    window.show=show
    show()
  })
  await p.click('#swatLook')
  await p.click('[data-kit=uniform][data-index="2"]')
  await p.click('[data-kit=trim][data-index="3"]')
  await p.waitForSelector('[data-kit=trim][aria-pressed=true]')
  await p.screenshot({ path: '/tmp/looks20.jpg' })
  await p.click('#azApplyLook')
  assert.deepEqual(await p.evaluate(()=>window.selected),[1,2,3])
  await p.evaluate(()=>window.show())
  assert.match(await p.innerText('#uniformTitle'),/Copper/i)
  assert.match(await p.innerText('#trimTitle'),/Jade/i)
  const painted=await p.evaluate(async()=>{
    const {Swat,swatReady}=await import('/src/swat.ts')
    const actor=new Swat(),second=new Swat()
    await swatReady()
    const base=second.body.material
    actor.colors(2,3)
    const applied=actor.body.material
    const matches=base.color.getHexString()==='ffffff' && applied.color.getHexString()==='ffb58c' &&
      actor.head.material.color.getHexString()==='71ffc1' && actor.gun.material.color.getHexString()==='71ffc1'
    actor.colors(0,0)
    return matches && applied===actor.body.material && actor.body.material.color.equals(base.color) &&
      applied.map===base.map && applied.normalMap===base.normalMap
  })
  assert.ok(painted)
  await p.click('#elfLook')
  await p.click('[data-kit=uniform][data-index="5"]')
  await p.click('#azApplyLook')
  assert.deepEqual(await p.evaluate(()=>window.selected),[2,5,3])
  assert.deepEqual(errs, [])
  console.log('Preview, color, visor, patch, equip and reload passed')
} finally {
  await b.close()
  await server.close()
}
