import { createServer } from 'vite'
const server = await createServer({
  server: { host: '127.0.0.1', port: 4763 },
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
    r.fulfill({
      body: '<!doctype html><body style="margin:0"></body>',
      contentType: 'text/html',
    }),
  )
  await page.goto((process.env.BASE || 'http://127.0.0.1:4763') + '/kit-test.html')
  const results = await page.evaluate(async () => {
    const { Swat, swatReady } = await import('/src/swat.ts')
    const T = await import('/node_modules/.vite/deps/three.js')

    const actor = new Swat()
    await swatReady()
    const scene = new T.Scene(),
      cam = new T.PerspectiveCamera(34, 0.68, 0.01, 15),
      r = new T.WebGLRenderer({ antialias: true })
    r.setSize(380, 560)
    scene.add(actor.root, new T.HemisphereLight(0xffffff, 0xaaaaff, 2))
    const lamp = new T.DirectionalLight(0xffeecb, 2.5)
    lamp.position.set(2, 3, 3)
    scene.add(lamp)
    r.setClearColor(0x667882)
    cam.position.set(0, 1.1, 3.45)
    cam.lookAt(0, 0.91, 0)
    const out = []
    for (const [yaw, duck, speed, pitch = 0, recoil = 0] of [
      [0, -1, 0],
      [0, 0, 0],
      [1.15, 0, 0],
      [1.4, 1, 0],
      [1.2, 0, 5],
      [1.2, 0, 0, 0.65, 0.9],
      [1.2, 0, 0, -0.65, 0],
    ]) {
      actor.root.rotation.y = yaw
      if (duck >= 0) actor.update(1, speed, pitch, recoil, duck)
      r.render(scene, cam)
      if (r.info.render.calls !== 3 || r.info.render.triangles > 55000)
        throw Error('Operator draw budget changed')
      if (duck === -1) {
        const box = new T.Box3().setFromObject(actor.root, true)
        if (!(Math.abs(box.min.y) < 0.03 && Math.abs(box.max.y - 1.8) < 0.03))
          throw Error(JSON.stringify(box))
      }
      out.push(r.domElement.toDataURL('image/jpeg', 0.93).split(',')[1])
    }
    return out
  })
  const fs = await import('node:fs')
  for (const [i, pic] of results.entries())
    fs.writeFileSync('/tmp/swat14-' + i + '.jpg', Buffer.from(pic, 'base64'))
  assert.deepEqual(errors, [])
  assert.equal(new Set(results).size, 7)
} finally {
  await browser.close()
  await server.close()
}
