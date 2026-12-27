import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const b=await chromium.launch({executablePath:process.env.CHROMIUM||'/tmp/chromium',args:['--enable-unsafe-swiftshader']})
try{
const p=await b.newPage({viewport:{width:930,height:550}})
p.setDefaultTimeout(80000)
const errors=[]
p.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,160))})
await p.addInitScript(()=>{if(!localStorage.getItem('az-local-v1'))localStorage.setItem('az-local-v1',JSON.stringify({mode:0,mute:true,lean:true,scale:.5,shadows:false}))})
await p.goto(pathToFileURL('dist/AngleZero.html').href)
const click=async id=>p.click('#'+id)
const snap=async id=>p.screenshot({path:'/tmp/az14'+id+'.jpg'})
await p.waitForSelector('#start:enabled')
await click('customTab');await click('swatLook');await snap('operator')
await click('azApplyLook')
await p.reload();await p.waitForSelector('#start:enabled')
await p.waitForSelector('.swatHero');await snap('home')
for(const [j,name] of ['City','Jungle','Winter','Paradise','Construction'].entries()){
 await click('config')
 if(!j)await snap('maps')
 await click('map'+(j+2))
 await click('accept')
 assert.match(await p.textContent('#config'),new RegExp(name))
 await click('start');await click('join1')
 await p.waitForSelector('#deploy')
 assert.match(await p.textContent('#briefing'),/S.W.A.T./)
 if(!j)await snap('squad')
 await click('deploy')
 await p.waitForSelector('#hud:visible')
 await p.keyboard.down('w');await p.mouse.down()
 await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))))
 await p.mouse.up();await p.keyboard.up('w')
 assert.match((await p.textContent('#arenaName')).toLowerCase(),new RegExp(name.toLowerCase()))
 await p.waitForTimeout(900)
 await snap(j)
 await p.keyboard.press('p');await click('quit')
 console.log('Deployed, movement, fire and exit',name)
}
await click('customTab');await click('originalLook');await click('azApplyLook')
assert.equal(await p.locator('.swatHero').count(),0)
assert.deepEqual(errors,[])
}finally{await b.close()}
