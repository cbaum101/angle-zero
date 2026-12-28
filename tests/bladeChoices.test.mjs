import test from 'node:test'
import assert from 'node:assert/strict'
import { bladeKind, bladeNames, bladeSlot, edgeStations } from '../src/blades.ts'
import { guns } from '../src/firearms.ts'
import { shotVoices } from '../src/shotVoices.ts'
import { samples } from '../assets/shots16.ts'
import { m4audio } from '../assets/m4audio18.ts'
test('New knife slots round trip without taking firearm or glove ids',()=>{
  assert.equal(bladeNames.length,14)
  for(let i=0;i<bladeNames.length;i++){
    const slot=bladeSlot(i)
    assert.equal(bladeKind(slot),i)
    assert.ok(![0,1,5,6,7].includes(slot))
    if(i>=3)for(const [x,top,bottom] of edgeStations(i))assert.ok(Number.isFinite(x)&&top>=bottom)
  }
})
test('All firearms have a dedicated recording or a unique envelope',()=>{
  const voices=guns.map(g=>{
    if(samples[g.id]||m4audio[g.id])return g.id
    assert.ok(shotVoices[g.id],g.id)
    return JSON.stringify(shotVoices[g.id])
  })
  assert.equal(voices.length,new Set(voices).size)
})
