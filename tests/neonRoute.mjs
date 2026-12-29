export function neonRoute(m){
const p=m.player,r=m.hop, pads=r.track
let hops=0
for(let i=1;i<pads.length;i++){
 const q=pads[i]
 const aim=()=>Math.atan2(p.x-q.x,p.z-q.z)
 const dist=()=>Math.hypot(q.x-p.x,q.z-p.z)
 m.keys.clear(); m.keys.add('KeyW')
 const range=q.h>0?2.85:p.y>0?4.5:3.73
 for(let j=0;j<90&&dist()>range+.04&&!q.start;j++){
   p.yaw=aim(); m.tick()
   if(!p.ground)throw Error('walk off '+i)
 }
 p.yaw=aim();m.keys.add('Space')
 if(q.h>0)m.keys.add('KeyC')
 for(let t=0;t<104;t++){m.tick();if(r.landed)break}
 if(r.standing!==i || r.falls)throw Error('miss '+i+' '+JSON.stringify([p.x,p.z,q,r.standing,r.falls]))
 hops++
}
return hops
}
