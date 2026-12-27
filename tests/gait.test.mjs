import {Gait} from '../src/gait.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
test('strafing tracks aim and smooths reversals',()=>{
 const g=new Gait()
 const walk=(yaw,x,z)=>{for(let i=0;i<60;i++)g.update(1/60,yaw,x,z)}
 walk(0,5,0)
 assert.ok(g.x<-.99 && g.z===0)
 g.update(1/60,0,-5,0)
 assert.ok(g.x<0)
 walk(0,-5,0)
 assert.ok(g.x>.99)
 walk(Math.PI/2,0,-5)
 assert.ok(g.x<-.99 && Math.abs(g.z)<.001)
 walk(0,5,-5)
 assert.ok(g.x<-.7 && g.z>.7 && Math.hypot(g.x,g.z)<=1.001)
 walk(0,0,0)
 assert.ok(Math.abs(g.x)+Math.abs(g.z)<.001)
 const phase=g.phase
 g.update(.1,0,5,5,false)
 assert.equal(phase,g.phase)
})
