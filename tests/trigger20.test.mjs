import test from 'node:test'
import assert from 'node:assert/strict'
import {Match,step} from '../src/sim.ts'
function ready(id) {
  const m=new Match(2,0,false,false)
  m.weapon(id)
  m.player.cool=m.draw=0
  m.player.pitch=1.1
  return m
}
test('held automatic fire retains sub-tick cadence, one shot per tick at most, no shot on release',()=>{
  for(const id of ['rif_ak47','smg_mp9','mach_m249','rif_m4a1_s']){
    const m=ready(id)
    m.press()
    for(let i=0;i<120;i++)m.tick()
    const shots=m.shots
    assert.equal(shots,1+Math.floor((119*step+1e-8)/m.spec(0).interval),id)
    m.primary=false
    for(let i=0;i<40;i++)m.tick()
    assert.equal(m.shots,shots)
  }
})
test('a late held semi-auto click fires once when ready, never repeats or carries through a switch',()=>{
  for(const action of ['hold','release','switch','reload']){
    const m=ready('pist_deagle')
    m.player.cool=.024
    m.ammo[1]--
    m.press();m.tick()
    assert.equal(m.shots,0)
    if(action==='release')m.primary=false
    if(action==='reload')m.action('KeyR')
    if(action==='switch'){m.switch(2);m.primary=false}
    for(let i=0;i<75;i++)m.tick()
    assert.equal(m.shots,action==='hold'?1:0,action)
  }
})
