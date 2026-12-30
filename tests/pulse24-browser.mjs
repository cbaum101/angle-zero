import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import fs from 'node:fs'

const bundle = await build({
  stdin: {
    contents: `
import * as T from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { Arsenal, showcase } from './src/weapons'
import { detail } from './src/detail19'
import { animateFinish } from './src/pulse24'
import { decorate, clearArt } from './src/craft'
import { guns } from './src/firearms'
const renderer = new T.WebGLRenderer({antialias:true})
renderer.setSize(700,300)
const scene=new T.Scene(), camera=new T.PerspectiveCamera(60,700/300,.012,5)
scene.background=new T.Color(0x121d2d)
const key=new T.DirectionalLight(0xffeee5,2.35)
key.position.set(-3,4,2)
const rim=new T.DirectionalLight(0x9bccff,3.1)
rim.position.set(3,1,-3)
scene.add(key,rim,new T.HemisphereLight(0xffffff,0x9c92ad,1.35))
const pm=new T.PMREMGenerator(renderer)
scene.environment=pm.fromScene(new RoomEnvironment(),.035).texture
scene.environmentIntensity=.85
const sheet=document.createElement('canvas')
sheet.width=1400;sheet.height=1800
const ctx=sheet.getContext('2d')
const state={speed:0,land:0,kick:0,draw:0,inspect:0,reload:0,swing:0,aim:0}
const arm=new Arsenal()
const ids=['rif_ak47','rif_m4a1','pist_deagle','snip_awp']
const paint=(g)=>g.getObjectByName('body').material
const check=(flag,s)=>{if(!flag)throw Error(s)}
function capture(row,col){
 renderer.render(scene,camera)
 ctx.drawImage(renderer.domElement,col*700,row*300)
}
window.test=async()=>{
 for(let i=0;i<6;i++){
   const slot=i>3?2:i===2?1:0, kind=i===5?1:0
   const seed=156, skin=7+i
   const print=i===5?{id:16,wear:1,seed,souvenir:true}:undefined
   const model=showcase(slot,kind,0,0,skin,0,seed,print,'studio',ids[i])
   scene.add(model)
   camera.position.z=slot===1?1.37:.96
   model.rotation.set(.14,-.1,.055)
   if(slot<2){
     animateFinish(model.children[0],0)
     renderer.render(scene,camera)
     const before=renderer.domElement.toDataURL()
     animateFinish(model.children[0],1)
     renderer.render(scene,camera)
     check(renderer.domElement.toDataURL()!==before,'static finish '+skin)
   } else {
     let blade
     model.traverse(m=>{if(m.isMesh && m.material.clearcoat>.8) blade=m})
     check(blade?.material.clearcoatRoughness<.15,'missing blade polish')
   }
   capture(i,0)
   scene.remove(model)
   model.traverse(m=>{if(m.isMesh)m.geometry.dispose()})
   camera.position.z=0
   scene.add(arm.root)
   arm.set(slot,kind,0,0,1,0,skin,0,0,seed,0,print,ids[i])
   arm.update(.1,1,state)
   capture(i,1)
   if(slot<2){
     const base=paint(arm.activeModel)
     const u=base.emissiveMap.offset.clone()
     arm.update(.02,1.3,{...state,reload:.42})
     check(!u.equals(base.emissiveMap.offset),'live paint frozen')
     check(base.map.channel===2 && base.emissiveMap.channel===2,'decal UV lost')
     check(!arm.activeModel.children.some(m=>m.userData.pulse&&!Number.isFinite(m.position.x)),'bad muzzle')
   }
   scene.remove(arm.root)
 }
 for(const {id,slot} of guns){
   const choose=(skin)=>arm.set(slot,0,0,0,1,0,skin,1,0,43,0,undefined,id)
   choose(0)
   const m=arm.activeModel
   const original=m.children.length
   choose(7)
   check(m.children.length===original+2,'missing shroud '+id)
   choose(9)
   check(m.children.length===original+2,'duplicate shroud '+id)
   for(const lean of [false,true]){
     detail(m,lean)
     const parts=[]
     m.traverse(o=>{if(o.isMesh&&!o.userData.pulse)parts.push(o)})
     const mesh=parts.findIndex(o=>o.material.emissiveMap?.channel===2)
     check(mesh!==-1,'skin lost '+id)
     if(ids.includes(id)){
       const g=parts[mesh].geometry
       const i=g.index?.getX(0)??0
       const n=new T.Vector3().fromBufferAttribute(g.attributes.normal,i).normalize()
       const p=new T.Vector3().fromBufferAttribute(g.attributes.position,i).toArray()
       const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,0,1),n).toArray()
       const stamp={src:document.createElement('canvas').toDataURL(),size:60,angle:0,pin:{mesh,p,q}}
       decorate(m,{name:'Pulse',slots:[stamp,{},{},{},stamp]})
       check(parts[mesh].children.filter(o=>o.userData.art&&o.geometry.attributes.position.count).length===2,'craft attachment '+id)
       clearArt(m)
     }
   }
   check(m.children.length===original+2,'craft erased shroud '+id)
   choose(0)
   check(m.children.length===original,'retained shroud '+id)
 }
 return [sheet.toDataURL('image/jpeg',.95),guns.length]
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
  await p.goto('about:blank')
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await p.addScriptTag({ content: bundle.outputFiles[0].text })
  assert.deepEqual(errors, [])
  const [photo, count] = await p.evaluate(() => window.test())
  if (process.env.SHEET) fs.writeFileSync(process.env.SHEET, Buffer.from(photo.split(',')[1], 'base64'))
  assert.deepEqual(errors, [])
  console.log('Pulse motion, weapon fittings, craft and reset verified on', count, 'guns')
} finally {
  await browser.close()
}
