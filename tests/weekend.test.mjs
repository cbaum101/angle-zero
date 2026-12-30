import test from 'node:test'
import assert from 'node:assert/strict'
import {xpRate, survivalGrant, duration} from '../src/progress.ts'
import {Match,HOP} from '../src/sim.ts'
import {payout,makeWallet} from '../src/vault.ts'
const saturday=Date.parse('2027-01-02T05:00:00Z')
test('Eastern weekends include both DST change Sundays, with exact midnight boundaries',()=>{
 for (const [start,end] of [
 ['2027-01-02T05:00Z','2027-01-04T05:00Z'],
 ['2027-03-13T05:00Z','2027-03-15T04:00Z'],
 ['2027-11-06T04:00Z','2027-11-08T05:00Z']
 ]){
  const a=Date.parse(start),b=Date.parse(end)
  assert.deepEqual([a-1,a,b-1,b].map(xpRate),[1,2,2,1])
 }
})
test('Double combat and pass XP is awarded once, capped and cannot revive an expired pass',()=>{
 for(const passXP of [0,9998,10000]){
  const m=new Match(1,1,false,false),p={points:0,passXP,season:saturday-1,wallet:makeWallet()}
  m.player.kills=10;m.finish()
  const result=payout(m,p,saturday)
  assert.equal(result.weekend,true)
  assert.equal(p.points,50)
  assert.equal(p.passXP,Math.min(10000,passXP+380))
  assert.equal(payout(m,p,saturday).xp,0)
 }
 const m=new Match(1,1,false,false);m.finish()
 assert.equal(payout(m,{points:0,passXP:0,season:saturday-duration,wallet:makeWallet()},saturday).pass,0)
})
test('Zombies doubles on weekends. Practice and BHOP are excluded from combat payout',()=>{
 assert.equal(survivalGrant(10,5,true,saturday).xp,130)
 assert.equal(survivalGrant(10,5,true,saturday-1).xp,65)
 for(const mode of [2,HOP,0]){
  const m=new Match(mode,1,false,false)
  m.practiceFill=mode===0;m.finish()
  assert.equal(payout(m,{points:0,passXP:0,season:saturday,wallet:makeWallet()},saturday).xp,0)
 }
})
