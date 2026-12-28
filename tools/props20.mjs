// Bake skinned poses offline. No skeleton, animation mixer or GLTF parser in the browser.
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptSimplifier as simp} from 'meshoptimizer'
import sharp from 'sharp'
import fs from 'node:fs'
globalThis.self=globalThis
await simp.ready
const dir=process.argv[2]??'../upload'
async function read(id){
 const b=fs.readFileSync(dir+'/'+id+'.glb'),len=b.readUInt32LE(12)
 const doc=JSON.parse(b.subarray(20,20+len)),bin=b.subarray(28+len)
 const images=doc.materials.map(m=>{
  const t=m.pbrMetallicRoughness.baseColorTexture
  if(!t)return null
  const v=doc.bufferViews[doc.images[doc.textures[t.index].source].bufferView]
  return bin.subarray(v.byteOffset??0,(v.byteOffset??0)+v.byteLength)
 })
 doc.materials=doc.materials.map((_,i)=>({name:'m'+i}))
 doc.buffers[0].uri='data:application/octet-stream;base64,'+bin.toString('base64')
 globalThis.ProgressEvent=class{}
 const {scene,animations}=await new GLTFLoader().parseAsync(JSON.stringify(doc),'')
 scene.updateMatrixWorld(true)
 const meshes=[]
 scene.traverse(m=>{if(m.isMesh)meshes.push(m)})
 const box=new T.Box3().setFromObject(scene,true)
 console.log(id,box.min.toArray(),box.max.toArray(),animations.map(a=>[a.name,a.duration]),meshes.length)
 return {images,scene,animations,meshes,box}
}
const encode = a=>Buffer.from(a.buffer).toString('base64')
const v=new T.Vector3()
for(const id of ['c4_bomb','hell_hound','apocalyptic_city']){
 if (id==='apocalyptic_city' && !fs.existsSync(dir+'/'+id+'.glb')) continue
 const {images,scene,animations,meshes,box}=await read(id)
 if(id==='apocalyptic_city'){
  const heights=new Map()
  for(const m of meshes) {
   const g=m.geometry; const a=new T.Vector3(), b=a.clone(), c=a.clone()
   for(let i=0;i<g.index.count;i+=3){
     for(const [k,pt] of [a,b,c].entries())m.getVertexPosition(g.index.getX(i+k),pt).applyMatrix4(m.matrixWorld)
     if(Math.max(Math.abs(a.y-b.y),Math.abs(a.y-c.y))<3){
       const y=Math.round(a.y/10)*10,area=Math.abs((b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x))/2
       heights.set(y,(heights.get(y)||0)+area)
     }
   }
  }
  console.log('largest horizontal surfaces',Array.from(heights).sort((a,b)=>b[1]-a[1]).slice(0,5))
  continue
 }
 const dog=id==='hell_hound', out=[]
 const center=box.getCenter(new T.Vector3())
 center.y=box.min.y
 const mix=new T.AnimationMixer(scene)
 for(const [idx,mesh] of meshes.entries()){
  const g=mesh.geometry, mat=Number(mesh.material.name.slice(1))
  const input=new Uint32Array(g.index.array)
  const [ix]=simp.simplify(input,g.attributes.position.array,3,dog?[9000,2400,1800][idx]:Math.min(input.length,Math.max(60,3*Math.ceil(input.length*.13))),.016)
  const ids=[...new Set(ix)],to=new Map(ids.map((val,k)=>[val,k]))
  const uv=new Uint16Array(ids.flatMap(k=>[g.attributes.uv.getX(k),g.attributes.uv.getY(k)].map(q=>Math.round((q+10)*2500))))
  const poses=[]
  const sample=()=>{
   scene.updateMatrixWorld(true)
   mesh.skeleton?.update()
   const buf=new Int16Array(ids.length*3)
   for(const [i,k] of ids.entries()){
    mesh.getVertexPosition(k,v).applyMatrix4(mesh.matrixWorld).sub(center).multiplyScalar(dog?0.145:0.29)
    if(dog)v.z+=.08
    for(let j=0;j<3;j++)buf[3*i+j]=Math.round(v.getComponent(j)*10000)
   }
   poses.push(encode(buf))
  }
  if(dog)for(const [index,count] of [[3,12],[2,8],[0,5]]){
   mix.stopAllAction()
   const clip=animations[index]
   mix.clipAction(clip).play()
   for(let i=0;i<count;i++){mix.setTime(i*clip.duration/count);sample()}
  }else sample()
  out.push({mat,ix:encode(Uint16Array.from(ix,k=>to.get(k))),uv:encode(uv),poses})
  console.log(id,idx,ix.length/3,ids.length)
 }
 const textures=await Promise.all(images.map(async (im,i)=>im?(await sharp(im).resize({width:dog&&i===0?512:256,withoutEnlargement:true}).webp({quality:82}).toBuffer()).toString('base64'):''))
 fs.writeFileSync('assets/'+id+'.json',JSON.stringify({textures,parts:out}))
}
