import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const bundle = await build({
  stdin: {
    contents: `
import {sound,unlock,volume} from './src/sound.ts'
window.mix=async (count,key)=>{
 const ac=new OfflineAudioContext(2,44100*3,44100)
 const ctx=new Proxy(ac,{get(target,prop){
   if(prop==='state')return 'running'
   const val=target[prop]
   return typeof val==='function'?val.bind(target):val
 }})
 window.AudioContext=function(){return ctx}
 unlock();volume(1)
 const p={x:0,z:0,id:0,yaw:0}
 for(let j=0;j<count;j++)sound('fire',j?{...p,id:j}:p,p,0,0,false,'metal',true,false,0,0,key)
 const result=await ac.startRendering()
 const data=result.getChannelData(0)
 let peak=0,sum=0,last=0
 for(let i=0;i<data.length;i++){
   peak=Math.max(peak,Math.abs(data[i]))
   sum+=data[i]**2
   if(Math.abs(data[i])>.00001)last=i
 }
 return {key,count,peak,energy:sum,last:last/44100}
}
`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
})
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/tmp/chromium',
})
try {
  const page = await b.newPage()
  for (const key of [
    'rif_ak47',
    'rif_m4a1_s',
    'snip_awp',
    'pist_glock18',
    'pist_deagle',
    'pist_223',
  ]) {
    for (const count of [1, 10]) {
      await page.addScriptTag({ content: bundle.outputFiles[0].text })
      const result = await page.evaluate(([n, k]) => mix(n, k), [count, key])
      console.log(key, count, result.peak.toFixed(3), result.last.toFixed(3))
      assert(
        result.peak > 0.05 &&
          result.peak < 0.91 &&
          result.last < 1.27 &&
          result.energy > 1,
      )
    }
  }
} finally {
  await b.close()
}
