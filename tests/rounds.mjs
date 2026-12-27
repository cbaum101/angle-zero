import {build} from 'esbuild'
import assert from 'node:assert/strict'
import {Match} from '../src/sim.ts'
import {mkdirSync} from 'node:fs'
mkdirSync('test-results',{recursive:true})
await build({entryPoints:['src/duel.ts'],bundle:true,format:'esm',outfile:'test-results/net.mjs',plugins:[{name:'mock-login',setup(b){b.onResolve({filter:/account$/},()=>({path:'account',namespace:'test'}));b.onLoad({filter:/.*/,namespace:'test'},()=>({contents:"export const playerName=()=>globalThis.player;export const verify=()=>{};export const api=()=>{}"}))}}]})
globalThis.document={getElementById:()=>null,createElement:()=>({}),body:{append(){}}}
const {linkMatch}=await import('../test-results/net.mjs')
for(const map of [0,1]){
 const a=new Match(0,2,false,false,undefined,map,0),b=new Match(0,2,false,false,undefined,map,1)
 const list=[],channel=()=>({readyState:'open',bufferedAmount:0,close(){},send(data){list.push(()=>this.other.onmessage({data}))}})
 const x=channel(),y=channel();x.other=y;y.other=x
 const flush=()=>{while(list.length)list.shift()()}
 const pc={close(){}}
 globalThis.player='alice'
 const off=linkMatch(a,{channel:x,side:0,rival:'bob',map,pc},()=>{})
 globalThis.player='bob'
 const off2=linkMatch(b,{channel:y,side:1,rival:'alice',map,pc},()=>{})
 flush()
 for(let i=0;i<15;i++){
 assert.equal(a.round,b.round)
 assert.equal(a.player.x,b.actors[1].x)
 assert.equal(a.player.z,b.actors[1].z)
 for(let j=0;j<130;j++){a.tick();b.tick();flush()}
 const shooter=i<2?b:a
 shooter.netHit(true,110,0);flush()
 assert.equal(a.player.kills,b.actors[1].kills)
 assert.equal(a.actors[1].kills,b.player.kills)
 for(let j=0;j<260;j++){b.tick();a.tick();flush()}
 }
 assert.ok(a.over&&b.over&&a.victory&&!b.victory)
 assert.equal(a.player.kills,13);assert.equal(b.player.kills,2)
 off();off2();console.log('13-2 synchronized',map)
}
