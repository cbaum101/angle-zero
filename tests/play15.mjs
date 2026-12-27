// Run two WebGL game clients over the real Relay codec with a local mailbox. Set RTC=1 to require WebRTC.
import { build } from 'esbuild'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const bundle = await build({
  stdin: {
    contents:
      readFileSync('src/main.ts', 'utf8') +
      `\nimport {ladders} from './ladder';import {paths,walk} from '../tests/paths15.mjs';import {Relay} from './transport';import {swatReady} from './swat'
Object.assign(window,{ladders,paths,walk,match:()=>m,home:()=>go('home'),check:()=>({lean:o.lean,page,modal,recovering,round:m?.round,wait:m?.wait,ping:m?.ping,ready:m?.netReady,over:m?.over,score:m?.actors.map(a=>a.kills),pos:m?.actors.map(a=>[a.x,a.y,a.z]),handles:{...window.handles}}),
render:()=>{
 if(recovering)throw Error('recovery screen')
 frame(performance.now()+10)
 const gl=canvas.getContext('webgl2')
 if(gl.isContextLost()||gl.getError())throw Error('WebGL error')
},prep:async(map)=>{prepareMap(combatScene(map));await swatReady()},
relay:(map,side)=>{o.swat=side===1;const channel=new Relay(String(map),!side,mailbox);deploy(undefined,{map,side,channel,rival:'peer'});channel.poll()},join:(map,side)=>{o.swat=side===1;deploy(undefined,{map,side,channel:control,motion,pc,rival:'other'})},
local:map=>{o.map=map;deploy()}})
`,
    loader: 'ts',
    resolveDir: process.cwd() + '/src',
  },
  outfile: 'test.js',
  write: false,
  bundle: true,
  target: 'es2022',
  loader: {
    '.woff2': 'dataurl',
    '.woff': 'dataurl',
    '.webp': 'dataurl',
    '.mp3': 'dataurl',
    '.glb': 'dataurl',
  },
})
const html = readFileSync('index.html', 'utf8').replace(
  '<script type="module" src="/src/main.ts"></script>',
  '<link rel="stylesheet" href="/test.css"><script src="/test.js"></script>',
)
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/tmp/chromium',
  args: [
    '--enable-unsafe-swiftshader',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
  ],
})
const errors = []
async function setup(lean) {
  const p = await b.newPage({ viewport: { width: 480, height: 270 } })
  p.setDefaultTimeout(150000)
  p.on('crash', () => errors.push('tab crashed'))
  p.on('console', (x) => {
    if (x.type() === 'error') console.error(x.text())
  })
  p.on('pageerror', (e) => {
    console.log(e.message)
    errors.push(e.message)
  })
  await p.route('**/*', (route) => {
    const path = new URL(route.request().url()).pathname
    if (path === '/') return route.fulfill({ body: html, contentType: 'text/html' })
    const file = bundle.outputFiles.find((f) => f.path.endsWith(path))
    if (!file) return route.abort()
    return route.fulfill({
      body: file.text,
      contentType: path.endsWith('.js') ? 'text/javascript' : 'text/css',
    })
  })
  await p.addInitScript(
    (lean) =>
      localStorage.setItem(
        'az-local-v1',
        JSON.stringify({
          mode: 0,
          mute: true,
          scale: 0.5,
          lean,
          graphicsRevision: 1,
          shadows: !lean,
          adaptive: false,
          sensitivity: 1,
        }),
      ),
    lean,
  )
  await p.addInitScript(() => {
    const raf = requestAnimationFrame.bind(window)
    window.requestAnimationFrame = (f) => (f.name === 'loop' ? 0 : raf(f))
    HTMLCanvasElement.prototype.requestPointerLock = async () => {}
    window.handles = {}
    for (const type of ['Buffer', 'Texture', 'Program', 'VertexArray', 'Framebuffer', 'Renderbuffer']) {
      const key = 'create' + type,
        drop = 'delete' + type
      const gl = WebGL2RenderingContext.prototype
      const create = gl[key],
        release = gl[drop],
        live = new WeakSet()
      handles[type] = 0
      gl[key] = function (...args) {
        const obj = create.apply(this, args)
        if (obj) {
          live.add(obj)
          handles[type]++
        }
        return obj
      }
      gl[drop] = function (obj) {
        if (live.delete(obj)) handles[type]--
        return release.call(this, obj)
      }
    }
  })
  await p.goto('http://127.0.0.1/?renderer=webgl')
  console.log('loaded', lean, await p.evaluate(() => [typeof window.match, document.title]))
  await p.waitForSelector('#start:enabled')
  console.log('initialized', lean)
  return p
}
try {
  const pages = await Promise.all([setup(true), setup(false)])
  const boxes = new Map()
  for (const p of pages)
    await p.exposeFunction('mailbox', async (path, { code, host, payload }) => {
      if (path !== 'pipe') return {}
      boxes.set(code + host, payload)
      await new Promise((resolve) => setTimeout(resolve, 14))
      return { msg: boxes.get(code + !host) }
    })
  const both = (fn, ...args) => Promise.all(pages.map((p, i) => p.evaluate(fn, [i, ...args])))
  const wait = async (fn) =>
    Promise.all(pages.map((p) => p.waitForFunction(fn, undefined, { polling: 25, timeout: 10000 })))
  const rtc = async (map) => {
    await both(async ([side, map]) => {
      await prep(map)
      window.pc = new RTCPeerConnection({ iceServers: [] })
      window.control = pc.createDataChannel('game', { negotiated: true, id: 18 })
      window.motion = pc.createDataChannel('motion', {
        negotiated: true,
        id: 20,
        ordered: false,
        maxRetransmits: 0,
      })
      window.desc = async (offer) => {
        if (offer) await pc.setRemoteDescription(offer)
        await pc.setLocalDescription(offer ? await pc.createAnswer() : await pc.createOffer())
        if (pc.iceGatheringState !== 'complete')
          await new Promise((resolve) => {
            setTimeout(resolve, 2000)
            pc.onicegatheringstatechange = () => {
              if (pc.iceGatheringState === 'complete') resolve()
            }
          })
        return pc.localDescription.toJSON()
      }
    }, map)
    const offer = await pages[0].evaluate(() => desc())
    const answer = await pages[1].evaluate((o) => desc(o), offer)
    console.log('ICE candidates', offer.sdp.includes('a=candidate:'), answer.sdp.includes('a=candidate:'))
    await pages[0].evaluate((a) => pc.setRemoteDescription(a), answer)
    await wait(() => control.readyState === 'open' && motion.readyState === 'open')
    await both(([side, map]) => join(map, side), map)
    await wait(() => match().netReady)
  }
  for (const map of [2, 3, 4, 5, 6]) {
    if (process.env.WALK) {
      const screenshots = await pages[0].evaluate(async (map) => {
        await prep(map)
        local(map)
        const shots = []
        for (const path of paths.filter((p) => p[0] === map)) {
          walk(path, match(), (i) => {
            if (i !== [1, 0, 4, 1, 2][map - 2] && path[1] !== 0) return
            const a = match().player
            a.pitch = -0.26
            a.yaw = { 2: 0.08, 3: 0, 4: -1.28, 5: 0, 6: -Math.PI / 2 }[map]
            render()
            shots.push(document.querySelector('#world').toDataURL('image/jpeg', 0.96).split(',')[1])
          })
        }
        for (const l of ladders.filter((l) => l.map === map)) {
          const m = match(),
            a = m.player
          m.keys.clear()
          a.spawn({ x: l.x - l.d * 0.65, z: l.z, y: l.low })
          a.yaw = (-l.d * Math.PI) / 2
          a.pitch = 0.55
          m.keys.add('KeyW')
          for (let j = 0; j < 480; j++) {
            m.tick()
            if (j === 85) {
              render()
              shots.push(document.querySelector('#world').toDataURL('image/jpeg', 0.96).split(',')[1])
            }
            if (a.ground && Math.abs(a.y - l.high) < 0.01) break
          }
          if (!a.ground || Math.abs(a.y - l.high) > 0.01) throw Error('failed ladder ascent ' + l.x)
          m.keys.clear()
          m.keys.add('KeyS')
          for (let j = 0; j < 480; j++) {
            m.tick()
            if (a.ground && Math.abs(a.y - l.low) < 0.01) break
          }
          if (!a.ground || Math.abs(a.y - l.low) > 0.01) throw Error('failed ladder descent ' + l.x)
        }
        home()
        return shots
      }, map)
      for (const [i, shot] of screenshots.entries())
        (await import('node:fs')).writeFileSync('/tmp/level' + map + i + '.jpg', Buffer.from(shot, 'base64'))
      console.log('walk', map, screenshots.length)
    }
    if (process.env.RTC) await rtc(map)
    else {
      await both(([side, map]) => prep(map), map)
      await both(([side, map]) => relay(map, side), map)
      await wait(() => match().netReady)
    }
    console.log('connected', map)
    const rounds = Number(process.env.ROUNDS || 13)
    const samples = []
    for (let r = 1; r <= rounds; r++) {
      await both(([side, r]) => {
        const m = match()
        if (m.round !== r || m.wait || !m.netReady) throw Error(JSON.stringify(check()))
        m.keys.add('KeyW')
        for (let i = 0; i < 32; i++) m.tick()
        m.clear()
        render()
      }, r)
      await pages[rounds === 13 ? 0 : r % 2].evaluate(() => match().netHit(true, 115, 0, true))
      await wait(() => match().wait > 0)
      const states = await both(() => {
        render()
        const m = match()
        for (let i = 0; i < 270; i++) m.tick()
        return check()
      })
      assert.deepEqual(states[0].score, states[1].score.slice().reverse())
      samples.push(states)
      if (r < rounds) await wait(() => match().wait === 0)
      if (r === rounds) {
        await both(() => render())
        const result = await both(() => check())
        assert.deepEqual(
          result.map((s) => s.lean),
          [true, false],
        )
        for (const state of result) {
          assert.equal(state.recovering, false)
          if (rounds === 13 || rounds === 25) assert.equal(state.modal, 'results')
        }
        console.log('rounds', r, map, JSON.stringify(result))
      }
    }
    for (let i = 0; i < 2; i++)
      for (const row of samples.slice(5)) assert.deepEqual(row[i].handles, samples[4][i].handles)
    assert.deepEqual(errors, [])
    await both(() => home())
  }
} finally {
  await b.close()
}
