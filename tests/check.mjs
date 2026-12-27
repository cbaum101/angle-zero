import {chromium} from 'playwright-core'
const b=await chromium.launch({executablePath:'/tmp/chromium',args:['--allow-loopback-in-peer-connection','--disable-features=WebRtcHideLocalIpsWithMdns']})
const p=await b.newPage()
console.log(await p.evaluate(async()=>{
const a=new RTCPeerConnection(),b=new RTCPeerConnection(),ch=a.createDataChannel('test')
let stats=[]
for(let x of [a,b])x.onicecandidate=e=>{stats.push(e.candidate?.type||'end');if(e.candidate)(x===a?b:a).addIceCandidate(e.candidate)}
await a.setLocalDescription(await a.createOffer());await b.setRemoteDescription(a.localDescription);await b.setLocalDescription(await b.createAnswer());await a.setRemoteDescription(b.localDescription)
await new Promise(r=>setTimeout(r,2500))
return [ch.readyState,a.connectionState,stats]
}));await b.close()
