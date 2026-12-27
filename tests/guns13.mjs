import { createServer } from 'vite'
const server = await createServer({
  server: { host: '127.0.0.1', port: 4753 },
  optimizeDeps: { holdUntilCrawlEnd: false },
})
await server.listen()
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import fs from 'node:fs'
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
  await page.goto((process.env.BASE || 'http://127.0.0.1:4753') + '/kit-test.html')
  const results = await page.evaluate(async () => {
    const { Arsenal } = await import('/src/weapons.ts'),
      kit = await import('/src/fieldKit.ts'),
      { guns } = await import('/src/firearms.ts')
    const T = await import('/node_modules/.vite/deps/three.js')
    const { gunWheel } = await import('/src/gunWheel.ts')
    const { Match } = await import('/src/sim.ts')
    const m = new Match(2, 1, false, false)
    const d = document.createElement('div')
    document.body.append(d)
    gunWheel(
      d,
      m,
      () => {},
      () => {},
    )
    if(d.querySelectorAll('[data-gun]').length!==34 || d.querySelector('option[value="0"]'))throw Error('buy grid')
    kit.pickKit('rif_galilar',0)
    if(kit.kitId('rif_galilar')!==0)throw Error('Classic restored')
    const selector = d.querySelector('[data-shell="snip_awp"]')
    if (selector.value !== '1') throw new Error('Default AWP missing')
    selector.value = '2'
    selector.dispatchEvent(new Event('change'))
    d.querySelector('[data-gun="snip_awp"]').click()
    if (
      kit.kitId('snip_awp') !== 4 ||
      m.primaryLabel !== 'AWP' ||
      m.ammo[0] !== 5 ||
      localStorage.getItem('az-shell-snip_awp') !== '2'
    )
      throw new Error('wheel model switch')
    d.remove()
    const scene = new T.Scene(),
      cam = new T.PerspectiveCamera(60, 640 / 360, 0.012, 5),
      renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
    renderer.setSize(640, 360)
    document.body.append(renderer.domElement)
    const weapon = new Arsenal()
    scene.add(weapon.root, new T.HemisphereLight(0xffffff, 0xaaaaaa, 1.7))
    const lamp = new T.DirectionalLight(0xffffff, 2.2)
    lamp.position.set(-3, 3, 3)
    scene.add(lamp)
    renderer.setClearColor(0x798795)
    const pics = {},
      ids = [],
      animations = []
    function tick(args = {}) {
      const s = { inspect: 0, reload: 0, draw: 0, land: 0, kick: 0, speed: 0, aim: 0, swing: 0, ...args }
      weapon.update(0.18, 1, s)
      renderer.render(scene, cam)
    }
    const snap = (id) => (pics[id] = renderer.domElement.toDataURL('image/jpeg', 0.9).split(',')[1])
    for (const { id, name, slot, category } of guns) {
      if (kit.kitId(id) === undefined) continue
      for (const variant of [1, ...(kit.kitSelect(id, name).includes('value="2"') ? [2] : [])]) {
        kit.pickKit(id, variant)
        const key = kit.kitId(id)
        ids.push(key)
        const set = (paint = 0) =>
          weapon.set(slot, 0, 0, category === 'Precision' ? 2 : 0, 0, 0, paint, 0.12, 0, 42, 0, undefined, id)
        set()
        let m = weapon.current.model
        if (m.userData.kit !== key) throw new Error('Missing ' + id)
        const tex = kit.kitPaint(key).map
        for (let j = 0; !tex.image && j < 100; j++) await new Promise((r) => setTimeout(r, 10))
        if (!tex.image) throw new Error('No texture ' + id)
        tick()
        snap(id + variant)
        if (key === 99) {
          for (const action of [
            { actionTime: 0.04, kick: 0.7 },
            { actionTime: 0.64 },
            { reload: 0.47 },
            { actionTime: -1 },
          ]) {
            tick(action)
            snap('action' + animations.length)
            animations.push([
              m.getObjectByName('trigger').rotation.z,
              m.getObjectByName('bolt').position.x,
              m.getObjectByName('bolt').rotation.x,
              weapon.current.mag.position.y,
            ])
          }
        }
        tick({ inspect: 0.5 })
        if (key === 3 || key === 99 || key === 21) snap('inspect' + id)
        tick({ reload: 0.54 })
        set(1)
        tick()
        if (key === 3) snap('paint')
        set()
        tick()
        if (m.getObjectByName('body').material !== kit.kitPaint(key)) throw new Error('paint reset ' + id)
      }
    }
    return { ids, animations, pics }
  })
  for (const [key, img] of Object.entries(results.pics))
    fs.writeFileSync('/tmp/kit-' + key + '.jpg', Buffer.from(img, 'base64'))
  console.log(results.ids, results.animations, errors.slice(0, 4))
  assert.equal(new Set(results.ids).size, 20)
  assert.ok(
    results.animations[0][0] > 0.05 &&
      results.animations[1][1] > 0.07 &&
      results.animations[1][2] > 0.8 &&
      results.animations[2][3] < -0.08,
  )
  assert.ok(results.animations[3].every((v) => Math.abs(v) < 1e-5))
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
