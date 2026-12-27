import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const bundle = await build({
  stdin: {
    contents: `
import {Match} from './src/sim.ts'
import {Tape,report,readReport} from './src/report.ts'
import {payout,makeWallet} from './src/vault.ts'
import {showDebrief} from './src/debrief.ts'
import {sound,unlock} from './src/sound.ts'
let context,live=0,peak=0
window.AudioContext=class extends AudioContext {
 constructor(...args){super(...args);context=this}
 createStereoPanner(){
  const node=super.createStereoPanner()
  live++;peak=Math.max(peak,live)
  const disc=node.disconnect.bind(node)
  node.disconnect=()=>{live--;disc()}
  return node
 }
}
window.graphStats=()=>({live,peak,state:context?.state})
window.stress=async()=>{
 const healthy=window.AudioContext
 window.AudioContext=class {constructor(){throw Error('no device')}}
 unlock()
 window.AudioContext=healthy
 unlock()
 await context.resume()
 const profile={points:0,passXP:0,season:Date.now(),wallet:makeWallet()}
 for(let game=0;game<10;game++){
  const tape=new Tape()
  const m=new Match(0,2,false,false,(kind,a,x,y,z)=>sound(kind,a,m.player,0,a.side,false,'metal',true,false,x,z),game%2,game%2)
  m.weapon('rif_ak47')
  const before=profile.points
  for(let round=0;round<13;round++){
    const [a,b]=m.actors
    a.spawn({x:0,z:game%2?-4:4})
    b.spawn({x:0,z:game%2?-2:2})
    a.shield=b.shield=0
    a.yaw=game%2?Math.PI:0
    m.shoot(a)
    if(b.hp) throw Error('rifle failed at '+game+' / '+round)
    for(let i=0;i<260&&!m.over;i++){m.tick();tape.sample(m)}
    if(!tape.clip||tape.clip.frames.length>44) throw Error('oversize replay')
    await new Promise(r=>setTimeout(r,15))
  }
  if(!m.over||m.player.kills!==13) throw Error('incomplete match')
  const award=payout(m,profile)
  const r=readReport(report(m,tape,before,profile.points,award,1))
  if(!r)throw Error('invalid report')
  const root=document.createElement('div')
  document.body.append(root)
  const dispose=showDebrief(root,r,true,()=>'',{})
  const replay=root.querySelector('#tactical')
  if(game%2) replay.getContext=()=>null
  root.querySelector('#watch').click()
  if(game%2&&!root.querySelector('#film').hidden)throw Error('failed replay stayed active')
  await new Promise(requestAnimationFrame)
  dispose()
  root.remove()
 }
 return profile.wallet.stats
}
`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
})
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: ['--autoplay-policy=no-user-gesture-required'],
})
try {
  const p = await browser.newPage()
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.addScriptTag({ content: bundle.outputFiles[0].text })
  const stats = await p.evaluate(() => window.stress())
  await p.waitForFunction(() => window.graphStats().live === 0, null, { timeout: 5000 })
  const graphs = await p.evaluate(() => window.graphStats())
  console.log(stats, graphs)
  assert.equal(graphs.state, 'running')
  assert(graphs.peak > 0 && graphs.peak <= 48)
  assert.deepEqual(errors, [])
  assert.equal(stats.kills, 130)
} finally {
  await browser.close()
}
