import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {fitSun, sandContacts} from './surface.ts'
import {atmosphere} from './arena.ts'
export const street=[{x:0,z:0,w:12,d:1.4,h:3.1}]
for(const s of [-1,1])for(const t of [-1,1]){
 street.push({x:s*10,z:t*7,w:2.3,d:3,h:1.5},{x:s*4.8,z:t*12,w:1.65,d:1.65,h:1.88})
}
export function western(world:T.Scene){
 let seed=120
 const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 atmosphere(world,random,false,true)
 const sun=world.children.find((o)=>o instanceof T.DirectionalLight)!
 sun.position.set(-31,18,12)
 sun.color.setHex(0xffc58c)
 fitSun(sun,14,20,8,1792,1.4)
 sandContacts(world,street,28,40)
 world.fog=new T.FogExp2(0xffd69b,.016)
 const bins:T.BufferGeometry[]=[]
 function block(x:number,y:number,z:number,w:number,h:number,d:number,color:number){
  const g=new T.BoxGeometry(w,h,d).translate(x,y,z)
  const c=new T.Color(color).multiplyScalar(.82+random()*.25)
  const rgb=new Float32Array(g.attributes.position.count*3)
  for(let i=0;i<rgb.length;i+=3)c.toArray(rgb,i)
  bins.push(g.setAttribute('color',new T.BufferAttribute(rgb,3)))
 }
 const tex=document.createElement('canvas');tex.width=tex.height=512
 const ctx=tex.getContext('2d')!
 ctx.fillStyle='#d7ab7b';ctx.fillRect(0,0,512,512)
 for(let i=0;i<68000;i++){
  ctx.fillStyle=i%2?'#fff1ba29':'#724b3226'
  ctx.fillRect(random()*512,random()*512,random()*4,random()*2)
 }
 const map=new T.CanvasTexture(tex);map.colorSpace=T.SRGBColorSpace;map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(8,10)
 const sand=new T.Mesh(new T.PlaneGeometry(84,90),new T.MeshStandardMaterial({map,roughness:1}))
 sand.rotation.x=-Math.PI/2;sand.receiveShadow=true;world.add(sand)
 for(const b of street){
  block(b.x,b.h/2,b.z,b.w,b.h,b.d,0x78412e)
  for(const s of [-1,1]){
   for(let i=0;i<9;i++)block(b.x,(i+.5)*b.h/9,b.z+s*(b.d/2+.01),b.w,b.h/9-.014,.03,0xab7241)
   for(let i=0;i<=Math.ceil(b.w/2);i++) block(b.x+b.w*(i/Math.ceil(b.w/2)-.5),b.h/2,b.z+s*b.d/2,.12,b.h+.04,.18,0x57382b)
  }
 }
 for(const s of [-1,1]){
  for(let i=0;i<7;i++){
   const z=i*6-18, h=4+random()*3.4
   block(s*17,h/2,z,6,h,5.98,[0xd6a262,0x9c6350,0xebb970,0x668584][i%4])
   block(s*14,h,z,.35,.33,6,0x663e2b)
   block(s*14.1,2.72,z,1.8,.23,6,0x743e2a)
   block(s*13.99,1.1,z,.08,2.2,1.3,0x493025)
   for(const d of [-2,2]){
    block(s*13.99,1.52,z+d,.1,1.45,1.24,0x31383a)
    block(s*13.91,1.52,z+d,.11,.07,1.28,0xd5bd8b)
    block(s*13.92,1.52,z+d,.11,1.46,.07,0xd5bd8b)
    block(s*13.97,3.7,z+d,.17,1.05,1,0x543931)
   }
  }
  for(let i=0;i<8;i++)block(i*4-14,1.35,20.25*s,4,2.7,.5,0xc98c57)
  for(let i=0;i<32;i++)block(random()*76-38,0,s*(28+random()*10),3+random()*5,6+random()*18,7,0xc87f58)
 }
 const town=new T.Mesh(mergeGeometries(bins),new T.MeshStandardMaterial({vertexColors:true,roughness:.88}))
 town.castShadow=town.receiveShadow=true;world.add(town)
 const straw:number[]=[]
 for(let i=0;i<95;i++){
  let p=new T.Vector3(random()-.5,random()-.5,random()-.5).normalize().multiplyScalar(.29)
  for(let k=0;k<4;k++){
   const q=p.clone().add(new T.Vector3(random()-.5,random()-.5,random()-.5).multiplyScalar(.29)).normalize().multiplyScalar(.24+.08*random())
   straw.push(...p.toArray(),...q.toArray());p=q
  }
 }
 const twigs=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(straw,3))
 const dry=new T.LineBasicMaterial({color:0x85582e})
 for(let i=0;i<3;i++){
  const tuft=new T.LineSegments(twigs,dry)
  tuft.frustumCulled=false
  tuft.onBeforeRender=()=>{
   const x=(performance.now()*.0022+i*8.2)%28-14
   tuft.position.set(x,.3+.09*Math.abs(Math.sin(x*3)),[-4.5,3.6,9.6][i]+.3*Math.sin(x))
   tuft.rotation.z=-x*3;tuft.updateMatrixWorld()
  }
  world.add(tuft)
 }
}
