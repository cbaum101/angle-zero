import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const b=await chromium.launch({executablePath:process.env.CHROMIUM||'/tmp/chromium',args:['--enable-unsafe-swiftshader']})
try{
const p=await b.newPage({viewport:{width:1280,height:720}})
const errors=[]
p.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,160))})
p.setDefaultTimeout(60000)
await p.addInitScript(()=>localStorage.setItem('az-local-v1',JSON.stringify({mode:0,mute:true,lean:true,scale:.5,shadows:false})))
await p.goto(pathToFileURL('dist/AngleZero.html').href)
await p.waitForSelector('#start:enabled')
for(const [width,height] of [[1280,720],[800,460],[390,844]]){
 await p.setViewportSize({width,height})
 await p.screenshot({path:'/tmp/home'+width+'.jpg'})
}
await p.setViewportSize({width:1280,height:720})
for (const btn of ['news','careerTab','customTab','leaderTab','awardTab','passTab']){
 await p.click('#'+btn)
 if(btn==='news')await p.click('#newsNext')
 await p.screenshot({path:'/tmp/'+btn+'.jpg'})
 await p.click('#dialog .close')
}
await p.setViewportSize({width:800,height:460})
await p.click('#start');await p.click('#join1');await p.click('#deploy')
await p.waitForSelector('#hud:visible')
await p.keyboard.down('ControlLeft')
assert.match(await p.textContent('#tip'),/Ctrl/)
await p.keyboard.up('ControlLeft')
const prompted=new Promise(resolve=>p.once('dialog',async d=>{const t=d.type();await d.dismiss();resolve(t)}))
void p.reload().catch(()=>{})
assert.equal(await Promise.race([prompted,new Promise(resolve=>setTimeout(()=>resolve('no prompt'),35000))]),'beforeunload')
assert.equal(p.isClosed(),false)
assert.deepEqual(errors,[])
console.log('All home tabs, active match close warning and cancel OK')
}finally{await b.close()}
