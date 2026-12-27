import test from 'node:test'
import assert from 'node:assert/strict'
import {announce,unlock,volume} from '../src/sound.ts'
import {Match} from '../src/sim.ts'
import {commander} from '../assets/commander17.ts'
test('One team-specific call per duel or C4 result, no timeout, plant or muted call',()=>{
 const played=[]
 function node(){return {gain:{value:1},connect(n){return n},disconnect(){},start(){played.push(this.buffer.data.length);this.onended()}}}
 globalThis.AudioContext=class{
 state='running';currentTime=0;sampleRate=44100
 createGain=node;createBufferSource=node
 createBuffer(_,n){return {data:new Float32Array(n),getChannelData(){return this.data}}}
 }
 unlock()
 const m=new Match(0,2,false,false,kind=>{if(kind==='round')announce(m)},0,0)
 const nova=atob(commander.nova[0]).length/2,rogue=atob(commander.rogue[0]).length/2
 assert.notEqual(nova,rogue)
 for(const side of [1,0,1,0]){
  m.damage(m.actors[side],m.actors[1-side],true,120,0)
  announce(m)
  for(let i=0;i<260&&m.wait;i++)m.tick()
 }
 assert.deepEqual(played,[rogue,nova,rogue,nova])
 m.endRound('Time expired');m.round++;m.banner='';m.emit('round',m.player)
 assert.equal(played.length,4)
 m.endRound('NOVA wins · C4 defused')
 m.round++;m.endRound('ROGUE wins · C4 detonated')
 volume(0);m.round++;m.endRound('NOVA wins')
 assert.deepEqual(played,[rogue,nova,rogue,nova,nova,rogue])
 delete globalThis.AudioContext
})
