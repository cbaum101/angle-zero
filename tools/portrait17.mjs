import {build} from 'esbuild'
import {chromium} from 'playwright-core'
import fs from 'node:fs'
const result=await build({stdin:{contents:`import * as T from 'three';import {Swat,swatReady} from './src/swat'
window.pose=async(style)=>{
let op=new Swat(style)
await swatReady()
let scene=new T.Scene(),camera=new T.PerspectiveCamera(28,0.8,.03,30)
let renderer=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true})
renderer.setSize(800,1000)
scene.add(op.root,new T.HemisphereLight(0xe6f5ff,0xffdecc,2.05))
for(const [x,y,z,col,power] of [[-3,4,4,0xffeed7,3],[3,2,-3,0x7dd6ff,5],[-2,1,-2,0xff7943,2.5]]){
let light=new T.DirectionalLight(col,power);light.position.set(x,y,z);scene.add(light)}
camera.position.set(.08,1.38,2.97);camera.lookAt(0,1.18,0);op.root.rotation.y=-.38;op.rest()
renderer.render(scene,camera)
return renderer.domElement.toDataURL('image/webp',.94)
}`,resolveDir:process.cwd()},write:false,bundle:true,loader:{'.webp':'dataurl'}})
let b=await chromium.launch({executablePath:process.env.CHROMIUM||'/tmp/chromium',args:['--enable-unsafe-swiftshader']})
try{let p=await b.newPage();await p.addScriptTag({content:result.outputFiles[0].text});for(const style of [1,2,3]){let pic=await p.evaluate(s=>window.pose(s),style);fs.writeFileSync('assets/'+['','swat','elf','dusk'][style]+'-portrait.webp',Buffer.from(pic.split(',')[1],'base64'))}}finally{await b.close()}
