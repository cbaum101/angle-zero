import * as T from 'three'
import {atmosphere} from './arena.ts'
import {fitSun, sandContacts} from './surface.ts'

// Looking north from Rogue spawn, Long A is right and B tunnels left.
export const dustSites=[{x:-14,z:15},{x:14,z:15}]
const blocks=[
 [-10,-15,12,5,6], [10,-15,9,6,7], [0,-18,4,3,4],
 [-12,-5,9,7,5],[-4,-7,2,10,7], [6,-6,5,7,5],[15,-6,4,7,6],
 [-12,5,8,6,6],[-4,4,2,10,4],[6,5,5,10,7],[15,5,4,10,5],
 [-6,15,5,5,4],[6,15,5,5,5], [0,19,6,2,4],
 [-20,0,2,5,5],[20,-1,2,5,5],
]
const doors=[[-1.45,1,1.9,.35,3],[1.45,2,1.9,.35,3],[-19,-11,.35,2.6,3],[-17,-9,.35,2,3],[11,10,2,.35,3]]
const crates=[[-17,17],[-15.5,18],[-11,13],[-18,8],[-9,-10],[-2,-3],[2,7],[11,17],[11,15.5],[17,13],[11,-8],[18,-16],[3,-13],[-11,21],[8,-21]]
export const dustCover=[...blocks,...doors,...crates.map(([x,z],i)=>[x,z,1.5,1.5,i%3?1.45:2.9])].map(([x,z,w,d,h])=>({x,z,w,d,h}))

export function buildDust(scene:T.Scene){
 let seed=47
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 atmosphere(scene,rand,false,true)
 for(const light of scene.children)if(light instanceof T.DirectionalLight)fitSun(light,22,26,10,2048,1)
 sandContacts(scene,dustCover,44,52)
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=512
 const ctx=canvas.getContext('2d')!
 ctx.fillStyle='#f7f5ef';ctx.fillRect(0,0,512,512)
 for(let i=0;i<48000;i++){
   ctx.fillStyle='rgba(66,37,17,'+rand()*.19+')'
   ctx.fillRect(rand()*512,rand()*512,rand()*3,rand()*3)
 }
 const tex=new T.CanvasTexture(canvas)
 tex.colorSpace=T.SRGBColorSpace
 tex.wrapS=tex.wrapT=T.RepeatWrapping
 const cube=new T.BoxGeometry()
 const parts:{matrix:T.Matrix4;color:T.Color}[]=[]
 function box(x:number,y:number,z:number,w:number,h:number,d:number,color:number,angle=0){
  const matrix=new T.Matrix4().makeRotationZ(angle).scale(new T.Vector3(w,h,d)).setPosition(x,y,z)
  parts.push({matrix,color:new T.Color(color)})
 }
 const sand=0xdab78d,trim=0xffe4b9,wood=0x865035,iron=0x423c38
 for(let i=-11;i<11;i++)for(let j=-13;j<13;j++)
   box(i*2+1,-.11,j*2+1,2,.22,2,[0xdfc198,0xe3c69f,0xe1c49c][Math.floor(rand()*3)])
 const walls=[[0,26.5,46,1,5],[0,-26.5,46,1,5],[22.5,0,1,52,6],[-22.5,0,1,52,6]]
 for(const [i,[x,z,w,d,h]] of [...blocks,...walls].entries()){
  box(x,h/2,z,w,h,d,[sand,0xf1d5b1,0xd49c76,0xf6e9d0][i%4])
  box(x,h,z,w+.34,.28,d+.34,trim)
  box(x,.3,z,w+.04,.6,d+.04,0xb59070)
  box(x,h-.48,z,w+.12,.13,d+.12,wood)
  for(const s of [-1,1]){
   for(let a=1.3;a<w-.7;a+=2.5){
    const u=x-w/2+a,v=z+s*(d/2+.05)
    box(u,h-1.7,v,1.05,1.46,.09,iron)
    box(u,h-2.45,v,1.3,.13,.25,trim)
    for(let j=0;j<8;j++)box(u,h-2.29+j*.17,v+s*.06,.95,.117,.065,0x487879)
   }
   for(let a=1.3;a<d-.7;a+=2.6){
    const v=z-d/2+a,u=x+s*(w/2+.06)
    box(u,h-1.65,v,.12,1.42,1,0x335557)
    box(u,h-2.4,v,.28,.16,1.3,trim)
    box(u,h-1.65,v,.16,1.42,.07,wood)
   }
  }
 }
 for(const [x,z,w,d,h] of doors){
   box(x,h/2,z,w,h,d,wood)
   for(const y of [.3,1.55,2.7])box(x,y,z,w+.05,.14,d+.05,iron)
 }
 for(const {x,z,h} of dustCover.slice(blocks.length+doors.length)){
  for(let y=.725;y<h;y+=1.45){
   box(x,y,z,1.46,1.44,1.46,0xbc8650)
   for(const s of [-1,1]){
    box(x,y+s*.61,z,1.51,.16,1.51,wood)
    box(x+s*.56,y,z,.1,1.45,1.52,iron)
    box(x,y,z+s*.75,1.49,.11,.05,wood,s*.74)
   }
  }
 }
 // Covered tunnel on the B flank and a stone arch over mid.
 box(10.75,3.9,4,4.6,.4,11,sand)
 for(const z of [-1,4,9])box(10.75,3.59,z,4.6,.24,.34,wood)
 box(0,4.85,1,7,2,.8,sand)
 for(let i=0;i<17;i++){
  const a=i*Math.PI/16
  box(Math.cos(a)*3,2+Math.sin(a)*2,1,.87,.57,.94,trim,a)
 }
 for(const s of [-1,1])box(s*3,1,1,.85,2,.92,trim)
 for(const [i,{x,z}] of dustSites.entries()){
   const c=document.createElement('canvas');c.width=c.height=256
   const g=c.getContext('2d')!
   g.strokeStyle=g.fillStyle='#b13515';g.lineWidth=10;g.beginPath();g.arc(128,128,119,0,Math.PI*2);g.stroke()
   g.font='bold 180px sans-serif';g.textAlign='center';g.fillText(i?'B':'A',128,190)
   const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace
   const sign=new T.Mesh(new T.PlaneGeometry(4,4),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}))
   sign.rotation.x=-Math.PI/2;sign.rotation.z=Math.PI;sign.position.set(x,.012,z);scene.add(sign)
   const wall=sign.clone();wall.rotation.set(0,Math.PI,0);wall.position.set(x,2.4,25.96);scene.add(wall)
 }
 const mesh=new T.InstancedMesh(cube,new T.MeshStandardMaterial({map:tex,roughness:1}),parts.length)
 parts.forEach(({matrix,color},i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color)})
 mesh.castShadow=mesh.receiveShadow=true
 scene.add(mesh)
}
