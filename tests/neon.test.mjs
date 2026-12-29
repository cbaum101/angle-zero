import { test } from 'node:test'
import assert from 'node:assert/strict'
import {Match,HOP} from '../src/sim.ts'
import {neonRoute} from './neonRoute.mjs'
test('Neon Drift clears every platform with movement keys and yaw alone',()=>{
 const m=new Match(HOP,1,false,false,undefined,0,0,false,100,false,true)
 assert.equal(m.sceneId,16)
 assert.equal(neonRoute(m),109)
 assert.equal(m.hop.finished,true)
 assert.equal(m.hop.splits.length,10)
 assert.equal(m.hop.falls,0)
 assert.equal(new Match(HOP,1,false,false).sceneId,2)
})
