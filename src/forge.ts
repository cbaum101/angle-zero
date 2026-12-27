import {caseCatalog,kits,sellItems,sellValue,type Item,type Wallet} from './vault.ts'
export const targets:Item[]=[]
for(const c of caseCatalog)for(const d of c.drops){
 if(!targets.some(t=>t.id===d.id&&!!t.souvenir===!!d.souvenir&&!!t.exclusive===!!d.exclusive))
 targets.push({id:d.id,seed:0,wear:0,...(d.souvenir?{souvenir:true}:{}),...(d.exclusive?{exclusive:true}:{})})
}
targets.sort((a,b)=>sellValue(a)-sellValue(b))
export function quote(w:Wallet,ids:number[],target:number,trade=false){
 if(!ids.length||new Set(ids).size!==ids.length||!targets[target]||ids.some(i=>!Number.isInteger(i)||!w.items[i]||[w.blade,w.hands,w.gun,...Object.values(w.finishes)].includes(i)))return 0
 const amount=ids.reduce((a,i)=>a+sellValue(w.items[i]),0),cost=sellValue(targets[target])
 if(trade)return ids.length>=2&&cost<=amount?1:0
 return cost>amount?Math.floor(9000*amount/cost)/10000:0
}
export function resolveForge(w:Wallet,ids:number[],target:number,zone:number,trade=false,random=Math.random){
 const odds=quote(w,ids,target,trade)
 if(!odds||!Number.isFinite(zone)||zone<0||zone>1)return
 const roll=random(),seed=random()
 if(![roll,seed].every(x=>x>=0&&x<1))return
 const won=((roll-zone+1)%1)<odds
 const credit=w.credits
 if(!sellItems(w,ids))return
 w.credits=credit
 const item={...targets[target],seed:Math.floor(seed*1000)}
 if(won){w.items.push(item);w.history=[item,...w.history].slice(0,50)}
 return {won,roll,odds,title:kits[item.id]}
}
