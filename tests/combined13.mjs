import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const b=await chromium.launch({executablePath:process.env.CHROMIUM||'/tmp/chromium',args:['--enable-unsafe-swiftshader']})
try{
const p=await b.newPage({viewport:{width:1210,height:730}})
const errors=[]
p.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,160))})
p.on('dialog',d=>d.accept())
p.setDefaultTimeout(35000)
await p.addInitScript(()=>{if(!localStorage.getItem('az-local-v1'))localStorage.setItem('az-local-v1',JSON.stringify({points:27225,mute:true,lean:true,scale:.5,shadows:false,wallet:{playSeconds:310,items:[0,1,2,3].map(id=>({id,wear:0,seed:1}))}}))})
await p.goto(pathToFileURL('dist/AngleZero.html').href)
await p.waitForSelector('#start:enabled')
await p.click('#progressTab')
await p.screenshot({path:'/tmp/rank13.jpg'})
await p.click('#rise')
assert.match(await p.innerText('.career'),/Prestige 1 /)
await p.click('#dialog .close');await p.click('#casesTab')
await p.click('#gifts13');await p.click('#gift13Time');await p.click('#gift13Daily')
await p.click('#forge13');await p.click('#in13_0');await p.click('#auto13_2')
await p.screenshot({path:'/tmp/up13.jpg'})
await p.click('#roll13')
await p.waitForSelector('.caseNotice')
console.log(await p.innerText('.caseNotice'))
await p.click('#tradeMode');await p.click('#in13_0');await p.click('#in13_1');await p.click('#auto13_0');await p.click('#roll13')
assert.match(await p.innerText('.caseNotice'),/Exchanged/)
await p.reload();await p.waitForSelector('#start:enabled')
await p.click('#sideName')
assert.match(await p.innerText('.career'),/Prestige 1 /)
await p.click('#dialog .close');await p.click('#credits')
assert.equal(await p.locator('#dialog a').count(),10)
assert.deepEqual(errors,[]);console.log('Combined UI passed')
}finally{await b.close()}
