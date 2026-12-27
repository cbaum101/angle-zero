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

for(const [button,name] of [['swatLook','S.W.A.T.'],['elfLook','Eleonor'],['duskLook','Dusk']]){
 await click('customTab');await click(button);await click('azApplyLook')
 await p.reload();await p.waitForSelector('#start:enabled')
 await p.waitForSelector('.swatHero')
 await click('start');await click('join0');await p.waitForSelector('#deploy')
 assert.ok((await p.textContent('#briefing')).includes(name))
 await snap(button)
 await click('deploy');await p.waitForSelector('#hud:visible')
 await p.waitForTimeout(550)
 await p.evaluate(()=>{document.dispatchEvent(new Event('pointerlockerror'));for(let i=0;i<40;i++)window.dispatchEvent(new MouseEvent('mousemove',{movementY:30}))})
 for(const key of ['a','d']){
   await p.keyboard.down(key)
   await p.waitForTimeout(430)
   await snap(button+key)
   await p.keyboard.up(key)
 }
 await p.keyboard.press('p');await click('quit')
 console.log(name,'passed')
}
assert.deepEqual(errors,[])
}finally{await b.close()}
