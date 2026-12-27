import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const b=await chromium.launch({executablePath:process.env.CHROMIUM||'/tmp/chromium',args:['--enable-unsafe-swiftshader']})
try{
const p=await b.newPage({viewport:{width:1280,height:800}})
p.setDefaultTimeout(80000)
const errors=[]
p.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,160))})
await p.addInitScript(()=>{if(!localStorage.getItem('az-local-v1'))localStorage.setItem('az-local-v1',JSON.stringify({map:7,mode:0,mute:true,lean:true,scale:.5,shadows:false}))})
await p.goto(pathToFileURL('dist/AngleZero.html').href)
const click=async id=>p.click('#'+id)
const snap=async id=>p.screenshot({path:'/tmp/az14'+id+'.jpg'})
await p.waitForSelector('#start:enabled')
await click('start');await snap("dustMenu");await click('join0');await click('deploy')
await p.waitForSelector('#hud:visible')
await p.waitForTimeout(1700)
await snap('dust')
assert.deepEqual(errors,[])
assert.match(await p.locator('body').textContent(),/Dust II/)
}finally{await b.close()}
