import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const b=await chromium.launch({executablePath:process.env.CHROMIUM||'/tmp/chromium',args:['--enable-unsafe-swiftshader']})
try{
const p=await b.newPage({viewport:{width:1280,height:800}})
p.setDefaultTimeout(80000)
const errors=[]
p.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,160))})
await p.addInitScript(()=>{localStorage.setItem('az-shell-rif_galilar','0');if(!localStorage.getItem('az-local-v1'))localStorage.setItem('az-local-v1',JSON.stringify({mode:0,mute:true,lean:true,scale:.5,shadows:false}))})
await p.goto(pathToFileURL('dist/AngleZero.html').href)
const click=async id=>p.click('#'+id)
const snap=async id=>p.screenshot({path:'/tmp/az14'+id+'.jpg'})
await p.waitForSelector('#start:enabled')
await click('start');await click('join0');await click('deploy')
await p.waitForSelector('#hud:visible')
await p.keyboard.press('b')
await p.waitForSelector('[data-gun]')
await snap('buy')
assert.equal(await p.locator('[data-gun]').count(),34)
assert.equal(await p.locator('.gunWheel option[value="0"]').count(),0)
assert.equal(await p.evaluate(()=>localStorage.getItem('az-shell-rif_galilar')),null)
await p.selectOption('[data-shell="snip_awp"]','2')
await p.click('[data-gun="snip_awp"]')
await p.keyboard.press('b')
await p.waitForSelector('[data-gun="snip_awp"][aria-pressed="true"]')
await click('exitWheel')
assert.deepEqual(errors,[])
console.log('buy grid passed')
}finally{await b.close()}
