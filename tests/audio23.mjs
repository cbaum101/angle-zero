// Exercise the UI gesture gate and route live events through real Web Audio nodes.
import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'

const bundle = await build({
  stdin: {
    contents: `
      import {unlock,volume,bindMenuAudio,sound,announce} from './src/sound.ts'
      const p = {id:0,x:0,z:0,yaw:0,eye:1.61,foot:0}
      const m = {player:p,hop:{level:1,finished:false}}
      const stats = window.stats = {sources:0, contexts:0, live:0, pan:[]}
      window.AudioContext = class extends AudioContext {
        constructor() { super(); stats.contexts++ }
        createStereoPanner(){
          const node=super.createStereoPanner()
          const connect=node.connect.bind(node)
          node.connect=(dest)=>{stats.pan.push(node.pan.value); return connect(dest)}
          return node
        }
        createBufferSource(){
          stats.sources++;stats.live++
          const node=super.createBufferSource()
          node.addEventListener('ended',()=>stats.live--)
          return node
        }
      }
      volume(0)
      bindMenuAudio()
      bindMenuAudio()
      window.volume=volume
      window.check=()=>{
        sound('hurt',p,p,0,0,false,'concrete',false,false,-6,0)
        sound('hurt',p,p,0,0,false,'concrete',false,false,6,0)
        p.yaw=Math.PI/2
        sound('step',{...p,id:1,z:5},p,0)
        sound('step',{...p,id:1,z:-5},p,0)
        sound('fire',{...p,id:1,x:30},p,0,0,false,'metal',true,true,30,0,'rif_ak47')
        announce(m)
        announce(m)
        m.hop.level=2
        m.hop.finished=true
        announce(m)
        announce(m)
        return stats.pan
      }
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
})
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/tmp/chromium' })
try {
  const p = await browser.newPage()
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.setContent('<button id="first">First</button><button id="second"><b>Second</b></button>')
  await p.addScriptTag({ content: bundle.outputFiles[0].text })
  await p.click('#first')
  assert.equal(await p.evaluate(() => stats.contexts), 0)
  await p.evaluate(() => volume(0.8))
  await p.click('#second b')
  await p.waitForTimeout(200)
  await p.hover('#first')
  await p.waitForFunction(() => stats.sources >= 2)
  const pan = await p.evaluate(() => check())
  assert.equal(pan.length, 7)
  assert.ok(pan[0] < -0.5 && pan[1] > 0.5 && pan[2] < -0.8 && pan[3] > 0.8)
  await p.waitForFunction(() => stats.live === 0)
  const count = await p.evaluate(() => {
    volume(0)
    return stats.sources
  })
  await p.click('#second')
  await p.evaluate(() => check())
  assert.equal(await p.evaluate(() => stats.sources), count)
  assert.deepEqual(errors, [])
  console.log(
    'Spatial directions, mute before/after activation, focus, click and checkpoint deduplication passed.',
  )
} finally {
  await browser.close()
}
