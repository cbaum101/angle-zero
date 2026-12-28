import * as T from 'three'
import dog from '../assets/hell_hound.json'
import bomb from '../assets/c4_bomb.json'
import type {Actor} from './sim'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
function buffer(s:string){
 const raw=atob(s), a=new Uint8Array(raw.length)
 for(let i=0;i<a.length;i++)a[i]=raw.charCodeAt(i)
 return a.buffer
}
function attribute(s:string){
 const a=Float32Array.from(new Int16Array(buffer(s)),v=>v*.0001)
 return new T.BufferAttribute(a,3)
}
function build(data:typeof dog){
 const group=new T.Group()
 const bins=new Map<number,T.BufferGeometry[]>()
 for(const part of data.parts){
  const g=new T.BufferGeometry()
  g.setIndex(new T.BufferAttribute(new Uint16Array(buffer(part.ix)),1))
  g.setAttribute('position',attribute(part.poses[0]))
  g.setAttribute('uv',new T.BufferAttribute(Float32Array.from(new Uint16Array(buffer(part.uv)),u=>u/2500-10),2))
  if(part.poses.length>1)g.morphAttributes.position=part.poses.map(attribute)
  g.computeVertexNormals()
  if(!bins.has(part.mat))bins.set(part.mat,[])
  bins.get(part.mat)!.push(g)
 }
 for(const [key,list] of bins){
  const tex=data.textures[key]
  const map=tex?new T.TextureLoader().load('data:image/webp;base64,'+tex):null
  if(map){
   map.flipY=false
   map.wrapS=map.wrapT=T.RepeatWrapping
   map.colorSpace=T.SRGBColorSpace
   map.anisotropy=4
  }
  const material=new T.MeshStandardMaterial({map,roughness:.58,metalness:data===dog?.06:.28})
  const mesh=new T.Mesh(list.length===1?list[0]:mergeGeometries(list),material)
  mesh.castShadow=mesh.receiveShadow=true
  group.add(mesh)
 }
 return group
}
export const plantedPack=()=>build(bomb)
let prototype:T.Group|undefined
export class Hound {
 root=(prototype??=build(dog)).clone()
 private phase=0
 private blend=0
 private attack=0
 private stride=0
 update(a:Actor,dt:number,alpha:number){
  const lerp=T.MathUtils.lerp
  const x=lerp(a.lastX,a.x,alpha),z=lerp(a.lastZ,a.z,alpha)
  const run=Math.min(1,Math.hypot(a.vx,a.vz)/4)
  const rate=1-Math.exp(-dt*13)
  this.blend+=(run-this.blend)*rate
  this.stride=(this.stride+dt*(.78+1.6*this.blend))%1
  this.phase=(this.phase+dt*.28)%1
  this.attack+=((a.cool>.29?1:0)-this.attack)*rate
  const fall=a.hp?0:Math.min(1,a.dead*3)
  this.root.visible=true
  this.root.position.set(x,lerp(a.lastY,a.y,alpha)+.035*this.blend*(1-Math.cos(this.stride*4*Math.PI))+.21*fall,z)
  // This model faces +Z. Actor yaw 0 in the engine looks towards -Z.
  this.root.rotation.set(0,a.yaw+Math.PI,fall*1.45,'YXZ')
  for(const mesh of this.root.children as T.Mesh[]){
   const weights=mesh.morphTargetInfluences!
   weights.fill(0)
   interpolate(weights,0,12,this.stride,this.blend*(1-this.attack))
   interpolate(weights,12,8,Math.min(.874,Math.max(0,(.86-a.cool)*1.45)),this.attack)
   interpolate(weights,20,5,this.phase,(1-this.blend)*(1-this.attack))
  }
 }
}
function interpolate(a:number[],start:number,n:number,t:number,w:number){
 const k=Math.floor(t*n),f=t*n-k
 a[start+k]=w*(1-f)
 a[start+(k+1)%n]=w*f
}
