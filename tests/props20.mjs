import {build} from 'esbuild'
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const b=await chromium.launch({executablePath:process.env.CHROMIUM||'/tmp/chromium',args:['--enable-unsafe-swiftshader']})
try{
 const p=await b.newPage({viewport:{width:760,height:350}})
 const code=await build({stdin:{contents:`
import {Hound,plantedPack} from './src/props20'
import * as T from 'three'
const scene=new T.Scene(),c=new T.PerspectiveCamera(34,760/350,.01,30),r=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
document.body.style.margin=0;document.body.appendChild(r.domElement)
r.setSize(760,350)
scene.background=new T.Color(0x657687)
const l=new T.DirectionalLight(0xffefd0,3);l.position.set(2,4,1)
const h=new Hound(),p=plantedPack()
scene.add(h.root,p,new T.HemisphereLight(0xffffff,0xaacccc,2),l)
p.position.set(0,0,-1);p.scale.setScalar(1.7)
c.position.set(3.5,2.1,0);c.lookAt(0,.51,0)
window.renderProps=()=>{
 for(let i=0;i<120;i++){
  h.update({lastX:0,x:0,z:.75,lastZ:.75,y:0,lastY:0,dead:0,hp:100,yaw:0,vx:0,vz:5,cool:i<35?1.1-i/60:0},1/60,.5)
  for(const part of h.root.children)if(Math.abs(part.morphTargetInfluences.reduce((x,y)=>x+y)-1)>.0001)throw Error('invalid weights')
 }
 r.render(scene,c)
 return [r.getContext().getError(),r.info.render.calls,r.info.render.triangles,new T.Box3().setFromObject(h.root,true).getSize(new T.Vector3()).toArray()]
}`,resolveDir:process.cwd()},bundle:true,write:false})
 await p.addScriptTag({content:code.outputFiles[0].text})
 await p.waitForTimeout(500)
 const data=await p.evaluate(()=>window.renderProps())
 console.log(data);assert.equal(data[0],0)
 await p.screenshot({path:'/tmp/props20.png'})
}finally{await b.close()}
