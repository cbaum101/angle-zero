import {profileProgress, type Wallet} from './vault.ts'
export const need=(n:number)=>25+5*n
export const startXP=(n:number)=>(n-1)*(25+2.5*n)
export const ranks=['Copper','Tide','Quartz','Aurora','Solar','Cobalt','Violet','Ember','Frost','Zenith']
export function insignia(n:number){
 const color=['#c17b52','#41cbcb','#e6b2f8','#63f48e','#ffce56','#4f9bff','#ac80ff','#ff633b','#bcf1ff','#ffe38e'][n-1]
 const rays=Array.from({length:n+2},(_,i)=>`<path transform="rotate(${360*i/(n+2)} 32 32)" d="M25 15L32 1L39 15L32 21Z"/>`).join('')
 return `<svg viewBox="0 0 64 64" role="img" aria-label="Prestige ${n}" style="--rank:${color}" fill="${color}">${rays}<circle cx="32" cy="32" r="20" fill="#0e1823" stroke="${color}" stroke-width="3"/><text x="32" y="40" font-size="24" font-weight="bold" text-anchor="middle">${n}</text></svg>`
}
type Career={prestige:number;points:number;banked:number;wallet:Wallet}
export function advance(p:Career){
 if(p.prestige>=ranks.length||profileProgress(p.points).lv!==100)return false
 p.prestige++;p.banked+=p.points;p.points=0;p.wallet.levelGift=0
 return true
}
export const milestones=[5,10,20,30,40,50,60,70,80,100,120]
export const giftTime=(i:number)=>milestones[i]??120+30*(i-milestones.length+1)
export function hopLevel(p:Pick<Career,'points'|'wallet'>){
 const {lv}=profileProgress(p.points)
 if(lv>=100)return false
 p.points+=need(lv)
 p.wallet.credits+=50
 return true
}
export function levelMap(p:Career){
 const {lv,xp}=profileProgress(p.points)
 return `<div class="career"><div class="rankLine"><strong>Level ${lv}</strong><span>${lv===100?'Max level':xp+' / '+need(lv)+' XP'}</span><span>${(p.points+p.banked).toLocaleString()} lifetime XP</span></div>
 <div class="xpbar"><i style="width:${lv===100?100:100*xp/need(lv)}%"></i></div>
 <p>Combat, Zombies and Highline earn XP. Each new level awards $50. Claim a case every 10 levels in Cases → Gifts.</p>
 <div class="road">${Array.from({length:100},(_,i)=>`<span class="${i+1===lv?'here':i<lv?'done':''}" title="${startXP(i+1)} XP">${i+1}${(i+1)%10?'':' ◆'}</span>`).join('')}</div>
 <p>Prestige ${p.prestige} / 10 · At level 100 you can restart at level 1. Your inventory, pass, lifetime XP and credits stay with you.</p>
 <div class="emblems">${ranks.map((r,i)=>`<span title="${r}" style="opacity:${p.prestige>i?1:.46}">${insignia(i+1)}</span>`).join('')}</div></div>`
}
