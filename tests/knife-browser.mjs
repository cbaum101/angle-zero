import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const bundle = await build({
  stdin: {
    contents: `
import * as T from 'three'
import {bladeNames} from './src/blades'
import {Arsenal, showcase} from './src/weapons'
const renderer = new T.WebGLRenderer({antialias:true})
renderer.setSize(480,270)
const scene=new T.Scene(), camera=new T.PerspectiveCamera(60,480/270,.012,5)
scene.background=new T.Color(0x727f8f)
const key=new T.DirectionalLight(0xffffff,3.3)
key.position.set(2,2,1)
const rim=new T.DirectionalLight(0xffccaa,3.8)
rim.position.set(-1,2,-1)
const arm=new Arsenal()
scene.add(arm.root,key,rim,new T.HemisphereLight(0xffffff,0xffddaa,2.1))
window.sheet=async()=>{
 const sheet=document.createElement('canvas')
 sheet.width=1920;sheet.height=270*2*bladeNames.length
 const ctx=sheet.getContext('2d')
 for(let kind=0;kind<bladeNames.length;kind++){
  const finish=kind%4
  const print=kind>=3?undefined:{id:12+kind*4+finish,wear:1,seed:111,souvenir:true}
  const preview=showcase(2,kind,finish,0,0,0,0,print)
  preview.traverse(o=>{if(o.isMesh)o.geometry.dispose()})
  arm.set(2,kind,finish,0,0,0,0,0,0,0,0,print)
  if(kind===2)await Promise.all(arm.current.model.children.filter(x=>x.isMesh&&x.material.map?.image).map(x=>x.material.map.image.decode()))
  let count=0, peak=0, previous=null
  const rest=arm.current.model
  arm.update(1/60,0,{speed:0,land:0,kick:0,draw:0,inspect:0,reload:0,swing:0,aim:0})
  const initial=rest.position.clone()
  if(!rest.getObjectByProperty("isMesh",true))throw Error("missing weapon")
  for(let i=0;i<=176;i++){
    const inspect=i<145?i/145:0
    arm.update(1/60,i/60,{speed:0,land:0,kick:0,draw:0,inspect,reload:0,swing:0,aim:0})
    const wrist=arm.knifeHand.getWorldQuaternion(new T.Quaternion())
    if(previous && wrist.angleTo(previous)>.18)throw Error('wrist snap '+kind+' frame '+i)
    previous=wrist
    if(Math.abs(arm.rig.rotation.x)>.7)throw Error('excess wrist roll')
    peak=Math.max(peak,Math.abs((kind!==1 && kind!==2) ? arm.rig.rotation.x + .34 : kind===1 ? Math.sin(rest.rotation.z/2) : arm.current.blade.rotation.z))
    if(![0,35,46,59,73,90,110,176].includes(i))continue
    renderer.render(scene,camera)
    const box=new T.Box3().setFromObject(arm.current.model,true)
    if(box.max.z>=-.012||box.isEmpty()||!isFinite(box.min.y))throw Error('invalid pose')
    ctx.drawImage(renderer.domElement,count%4*480,(kind*2+Math.floor(count/4))*270)
    count++
  }
  if(peak<([.65,.98,2][kind]??.65))throw Error("missing motion")
  if(rest.position.distanceTo(initial)>.0001||Math.abs(arm.current.blade.rotation.z)>.0001)throw Error("residual pose")
  for(const hz of [30,60,144]){
   arm.setLeftHanded(hz===144)
   for(const heavy of [false,true]){
     const length=Math.ceil(hz*(heavy?.65:.42))
     let prior
     for(let j=0;j<=length;j++){
       arm.update(1/hz,j/hz,{speed:0,land:0,kick:0,draw:0,inspect:0,reload:0,swing:j/length,aim:0,heavy})
       const tip=rest.localToWorld(new T.Vector3(-.14,0,0))
       if(tip.z>-.03 || prior && prior.distanceTo(tip)>.28) throw Error('attack clipping '+kind)
       prior=tip
     }
   }
   for(let i=0;i<hz*1.3;i++){
    const t=i/hz
    arm.update(1/hz,t,{speed:.5,land:0,kick:0,draw:0,inspect:t<.79?t/2.42:0,reload:0,swing:t>=.79&&t<1.21?(t-.79)/.42:0,aim:0})
   }
   if(rest.position.distanceTo(initial)>.0001||Math.abs(arm.current.blade.rotation.z)>.0001)throw Error('cancel failed')
  }
  arm.setLeftHanded(false)
 }
 return sheet.toDataURL('image/jpeg',.9)
}
`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  loader: { '.webp': 'dataurl' },
})
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const p = await browser.newPage()
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await p.goto('about:blank')
  await p.addScriptTag({ content: bundle.outputFiles[0].text })
  assert.deepEqual(errors, [])
  const result = await p.evaluate(() => window.sheet())
  if (process.env.SHEET) fs.writeFileSync(process.env.SHEET, Buffer.from(result.split(',')[1], 'base64'))
  assert.deepEqual(errors, [])
  console.log('Passed all knife cycles, attacks and disposable previews')
} finally {
  await browser.close()
}
