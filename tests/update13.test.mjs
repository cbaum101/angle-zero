import test from 'node:test'
import assert from 'node:assert/strict'
import {makeWallet,profileProgress,restore,sellValue} from '../src/vault.ts'
import {advance,startXP} from '../src/rank.ts'
import {targets,resolveForge,quote} from '../src/forge.ts'
test('prestige keeps wallet and lifetime XP, requires 100 and caps at ten',()=>{
const p={points:startXP(100)-1,prestige:0,banked:0,wallet:makeWallet()}
assert.equal(profileProgress(p.points).lv,99);assert.equal(advance(p),false)
p.wallet.credits=90
for(let i=0;i<10;i++){p.points=startXP(100);assert.ok(advance(p));assert.equal(p.points,0)}
assert.equal(p.banked,10*startXP(100));p.points=startXP(100);assert.equal(advance(p),false);assert.equal(p.wallet.credits,90)
})
test('forge protects equipped items, pays exact targets and preserves credits',()=>{
const w=makeWallet();w.items=[0,1,2,3,4].map(id=>({id,wear:0,seed:3}));w.gun=2
const k=targets.findIndex(x=>sellValue(x)===30)
assert.equal(quote(w,[2],k),0);assert.equal(quote(w,[0,0],k),0)
assert.equal(resolveForge(w,[0],k,.98,false,()=>.1).won,true)
assert.equal(w.gun,1);assert.equal(w.items.length,5);assert.equal(resolveForge(w,[0],k,.1,false,()=>.9).won,false)
assert.equal(w.gun,0);assert.equal(w.items.length,4);assert.equal(w.credits,0)
assert.equal(resolveForge(w,[1,2],k,0,true).won,true);assert.equal(w.items.length,3)
w.playSeconds=301.75;assert.equal(restore(w).playSeconds,w.playSeconds)
})
