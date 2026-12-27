import { createServer } from 'vite'
const server = await createServer({
  server: { host: '127.0.0.1', port: 4758 },
  optimizeDeps: { holdUntilCrawlEnd: false },
})
await server.listen()
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/tmp/chromium',
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } })
  const errors = []
  page.on('requestfailed', (r) => console.log(r.url(), r.failure()))
  page.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text().slice(0, 200))
  })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 200))
  })
  await page.route('**/kit-test.html', (r) =>
    r.fulfill({ body: '<!doctype html><body style="margin:0"></body>', contentType: 'text/html' }),
  )
  await page.goto((process.env.BASE || 'http://127.0.0.1:4758') + '/kit-test.html')
  const results = await page.evaluate(async () => {
    const { Arsenal } = await import('/src/weapons.ts'),
      kit = await import('/src/fieldKit.ts')
    const T = await import('/node_modules/.vite/deps/three.js')
    const { Match } = await import('/src/sim.ts')
    const m = new Match(0, 2, false, false, undefined, 0, 0)
    const scene = new T.Scene(),
      cam = new T.PerspectiveCamera(60, 640 / 360, 0.012, 5),
      renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
    renderer.setSize(480, 270)
    document.body.append(renderer.domElement)
    const weapon = new Arsenal()
    scene.add(weapon.root, new T.HemisphereLight(0xffffff, 0xaaaaaa, 1.7))
    const lamp = new T.DirectionalLight(0xffffff, 2.2)
    lamp.position.set(-3, 3, 3)
    scene.add(lamp)
    renderer.setClearColor(0x798795)

    function tick(args = {}) {
      const s = { inspect: 0, reload: 0, draw: 0, land: 0, kick: 0, speed: 0, aim: 0, swing: 0, ...args }
      weapon.update(0.18, 1, s)
      renderer.render(scene, cam)
    }

    if(kit.kitId('rif_m4a1')!==104 || kit.kitId('rif_m4a1_s')!==21)throw Error('wrong model')
    const paint=kit.kitPaint(104)
    await Promise.all([paint.map,paint.normalMap,paint.aoMap].map(async t=>{while(!t.image)await new Promise(requestAnimationFrame)}))
    const pics=[]
    const values = []
    const { drawDrops } = await import('/src/combatFx.ts')
    const actorGroup = new T.Group()
    scene.add(actorGroup)
    for (let i = 0; i < 25; i++) {
      if (!m.weapon('rif_m4a1')) throw new Error('missing M4 round ' + i)
      for (let j = 0; j < 100; j++) m.tick()
      for (const slot of [0, 1, 0]) {
        m.switch(slot)
        const id = m.loadout[m.slot].id
        weapon.set(m.slot, 0, 0, m.primaryModel, 0, m.side, i%2, 1, 0, 42, 0, undefined, id)
        for (let j = 0; j < 45; j++) m.tick()
        m.press()
        m.tick()
        m.clear()
        drawDrops(m, actorGroup, false)
        tick({ kick: m.player.flash })
        if(slot===0&&i===0&&pics.length===0){
          for(const pose of [{},{inspect:.55},{reload:.45}]){
            tick(pose);pics.push(renderer.domElement.toDataURL('image/jpeg').split(',')[1])
          }
        }
      }
      const side = i % 2
      m.damage(m.actors[side], m.actors[1 - side], true, 110, 0)
      for (let j = 0; j < 260 && !m.over; j++) m.tick()
      drawDrops(m, actorGroup, false)
      tick()
      values.push([
        renderer.info.memory.geometries,
        renderer.info.memory.textures,
        renderer.info.programs.length,
        weapon.cache.size,
      ])
      if (i % 3 === 0) await new Promise((resolve) => requestAnimationFrame(resolve))
    }
    const dual = []
    for (let i = 0; i < 10; i++) {
      kit.pickKit('pist_elite', i % 2)
      weapon.set(1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, undefined, 'pist_elite')
      tick()
      dual.push(renderer.info.memory.geometries)
    }
    return { pics,values, dual, round: m.round, over: m.over }
  })
  const fs=await import('node:fs')
  results.pics.forEach((pic,i)=>fs.writeFileSync('/tmp/m4pose'+i+'.jpg',Buffer.from(pic,'base64')))
  console.log(results.round,errors)
  assert.equal(results.over, true)
  assert.equal(results.dual.at(-1), results.dual[3])
  assert.deepEqual(errors, [])
  assert.deepEqual(results.values.at(-1), results.values[5])
} finally {
  await browser.close()
  await server.close()
}
