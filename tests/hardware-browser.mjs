import { createServer } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'

const server = await createServer({server:{host:'127.0.0.1',port:4793},optimizeDeps:{holdUntilCrawlEnd:false}})
await server.listen()
const b = await chromium.launch({executablePath: process.env.CHROMIUM || '/tmp/chromium'})
try {
  const p=await b.newPage()
  await p.route('**/finish.html', r=>r.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}))
  await p.goto(server.resolvedUrls.local[0]+'finish.html')
  const results = await p.evaluate(async()=>{
    const {Arsenal}=await import('/src/weapons.ts')
    const {detail}=await import('/src/detail19.ts')
    const a=new Arsenal()
    const ids=['rif_ak47','pist_glock18','rif_m4a1','rif_m4a1_s']
    for(const id of ids){
      const slot=id.startsWith('pist_')?1:0
      const use=(skin)=>a.set(slot,0,0,0,0,0,skin,0,0,42,0,undefined,id)
      use(0)
      const m=a.activeModel, magazine=m.getObjectByName('mag'), body=m.getObjectByName('body')
      const hardware=magazine.material, base=body.material
      if(hardware===base||hardware.map!==base.map||hardware.normalMap!==base.normalMap)throw Error('shared textures '+id)
      for(let i=0;i<200;i++){
        detail(m,false)
        if(body.material.roughnessMap?.image?.width===4096&&body.material.roughnessMap.channel===1)break
        await new Promise(r=>setTimeout(r,15))
      }
      const atlas=body.material.roughnessMap
      if(atlas?.image?.width!==4096 || atlas.channel!==1 || magazine.material.roughnessMap!==atlas)throw Error('4K '+id)
      const detailed=magazine.material
      use(1)
      detail(m,false)
      if(!body.material.emissiveMap||magazine.material!==body.material)throw Error('skin '+id)
      use(0)
      if(magazine.material!==hardware||body.material!==base)throw Error('reset '+id)
      detail(m,false)
      if(magazine.material!==detailed)throw Error('cache '+id)
    }
    return ids.length
  })
  assert.equal(results,4)
  console.log('Factory hardware, shared maps, 4K detail, skin and reset passed for',results,'kits')
}finally{
  await b.close()
  await server.close()
}
