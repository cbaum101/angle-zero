import { build } from 'esbuild'
import { chromium } from 'playwright-core'
const bundle = await build({
  stdin: {
    contents: `
import * as T from 'three'
import {Arsenal,gloveShowcase} from './src/weapons'
import {Glove} from './src/gloves'
const arm=new Arsenal()
window.check=()=>{
 const test=(ok,m)=>{if(!ok)throw Error(m)}
 const all=['blade','free','fore','pistol','trigger','mag'].map(shape=>new Glove(shape))
 let vertexTests=0,layouts=0,clips=0
 for (const g of all){
  const mesh=g.children[0],geo=mesh.geometry
  for (const attr of [...Object.values(geo.attributes),...geo.morphAttributes.position,...geo.morphAttributes.normal]){
   test(attr.count===geo.attributes.position.count && attr.array.every(Number.isFinite),'invalid morph')
  }
  test(geo.attributes.uv.array.every(x=>x>0&&x<1),'UVs')
  test(geo.index.array.every(x=>x<geo.attributes.position.count),'indices')
  for(let f=0;f<=10;f++)for(let e=0;e<=10;e++){
   g.pose(f*.1,e*.1)
   for (let i=0;i<geo.attributes.position.count;i+=9) {
     const v = mesh.getVertexPosition(i,new T.Vector3())
     test(v.length()<.5,'pose out of range')
     vertexTests++
   }
  }
 }
 const keys=new Set()
 for(let id=0;id<=12;id++){
  for(const g of all)g.design(id,2,1541)
  const mat=all[0].children[0].material
  test(all.every(g=>g.children[0].material===mat),'materials not pooled')
  const cvs=mat.map.image
  const key=cvs.getContext('2d').getImageData(893,380,3,3).data.toString()
  keys.add(key)
  const preview=gloveShowcase(id,2,1541)
  const meshes=[]
  preview.traverse(o=>{if(o.isMesh)meshes.push(o)})
  test(meshes.length===4,'missing mesh')
  test(meshes.every(m=>m.material.map.image.getContext('2d').getImageData(893,380,3,3).data.toString()===key),'preview mismatch')
  layouts++
  for(let slot=0;slot<=2;slot++){
   arm.set(slot,0,0,0,id,0,0,0,2,0,1541)
   for(let f=0;f<80;f++){
    arm.update(1/60,f/60,{speed:0,land:0,kick:0,draw:0,inspect:f<40?f*.025:0,reload:f<40?0:(f-40)*.025,swing:0,aim:0})
    arm.root.updateMatrixWorld(true)
    arm.root.traverseVisible(m=>{if(m.isMesh&&m.morphTargetInfluences)test(m.matrixWorld.elements.every(Number.isFinite),'bad outfit')})
    clips++
   }
  }
 }
 test(keys.size===13,'duplicate palette')
 return {layouts,clips,vertexTests,colors:keys.size}
}
`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  loader: { '.webp': 'dataurl' },
})
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/tmp/chromium',
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage()
  page.on('pageerror', (e) => {
    throw e
  })
  page.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text())
  })
  await page.goto('about:blank')
  await page.addScriptTag({ content: bundle.outputFiles[0].text })
  console.log(await page.evaluate(() => window.check()))
} finally {
  await browser.close()
}
