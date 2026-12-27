import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } })
  p.setDefaultTimeout(50000)
  p.on('pageerror', console.error)
  p.on('response', (r) => {
    if (r.url().includes('/api/')) console.log(r.url(), r.status())
  })
  const c = await p.context().newCDPSession(p)
  await c.send('WebAuthn.enable')
  await c.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  })
  await p.goto(process.env.SITE || 'http://localhost:8787/')
  const ready = () => p.waitForSelector('#start:enabled')
  await ready()
  assert.equal(await p.locator('#routes').count(), 0)
  async function action(id) {
    await p.click('#account')
    await p.screenshot({ path: '/tmp/account09.jpg' })
    await Promise.all([p.waitForEvent('load'), p.click('#' + id)])
    await ready()
  }
  await action('register')
  await p.waitForFunction(() =>
    document.querySelector('#account').textContent.startsWith('AZ-'),
  )
  const account = await p.innerText('#account')
  const post = async (body) =>
    p.evaluate(async (body) => {
      const r = await fetch('/api/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      return r.status
    }, body)
  const state = await p.evaluate(() =>
    JSON.parse(sessionStorage.getItem('az-session')),
  )
  const profile = await p.evaluate(
    (name) => JSON.parse(sessionStorage.getItem('az-profile-' + name)),
    state.name,
  )
  profile.points = 1234
  assert.equal(await post({ ...state, profile }), 200)
  assert.equal(await post({ ...state, profile }), 409)
  await action('logout')
  assert.equal(await post({ ...state, profile }), 401)
  await action('login')
  assert.equal(
    await p.evaluate(
      (name) => JSON.parse(sessionStorage.getItem('az-profile-' + name)).points,
      state.name,
    ),
    1234,
  )
  console.log('PASS', account)
  await p.click('#start')
  await p.click('#join0')
  await p.click('#deploy')
  await p.waitForSelector('#hud:visible')
  console.log('Public deployment to arena passed')
} finally {
  await b.close()
}
