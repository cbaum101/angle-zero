import { pistols } from './firearms'
import { classes, guns } from './firearms'
import { kitSelect, pickKit } from './fieldKit'
import { silhouette } from './issuedMesh'
import type { Match } from './sim'
import { primaryId, primaryNames, teams } from './field'
import './gunWheel.css'
export function gunWheel(dialog: HTMLElement, m: Match, resume: () => void, equip: (s: boolean) => void) {
  dialog.classList.add('gunWheel')
  const body = document.createElement('section')
  dialog.append(body)
  const group=(name:string)=>guns.filter(g=>g.category===name)
  const columns=[
    ['Pistols',group('Pistols').slice(0,5)],
    ['SMGs',group('SMGs')],
    ['Heavy',[...group('Shotguns'),...group('Heavy')]],
    ['Rifles',group('Rifles')],
    ['Precision',group('Precision')],
    ['Reserve',group('Pistols').slice(5)]
  ] as const
  body.innerHTML = `<div class="azBuyTitle"><strong>${teams[m.side]}</strong>Buy menu<span>Free loadout</span></div>
  <div class="azList">${columns.map(([name,items])=>`<div class="azColumn"><h3>${name}</h3>${items.map(g=>{
    const active=m.loadout[g.slot]?.id===g.id
    return `<div class="azCell"><button data-gun="${g.id}" aria-pressed="${active}" title="${g.name} · ${g.mag} rounds · ${g.damage} damage · ${g.automatic?'Automatic':'Single'}"><span>${g.name}</span><img alt="" src="${silhouette(g.id)}"><small>${active?'✓ Equipped':g.mag+' RDS'}</small></button>${kitSelect(g.id,g.name)}</div>`
  }).join('')}</div>`).join('')}</div>
 <div class="azQuick"><button id="buy0"><small>1 · Rifle</small>${!m.side&&m.silenced?"M4A1-S":primaryNames[primaryId(m.side, false)]}</button><button id="buy1"><small>2 · Sniper</small>${primaryNames[primaryId(m.side, true)]}</button><button id="buy2"><small>Sidearm</small>${pistols[m.side].name}</button><button id="exitWheel">B &nbsp; / &nbsp; Resume</button></div>`
  const local = (id: string) => body.querySelector<HTMLButtonElement>('#' + id)!
  local('buy0').onclick = () => equip(false)
  local('buy1').onclick = () => equip(true)
  local('buy2').onclick = () => {
    if (m.sidearm()) resume()
  }
  local('exitWheel').onclick = resume
  const list = body.querySelector<HTMLElement>('.azList')!
    for (const s of list.querySelectorAll<HTMLSelectElement>('[data-shell]')) {
      s.onchange = () => {
        const id = s.dataset.shell!
        pickKit(id, Number(s.value))
        list.querySelector<HTMLImageElement>('[data-gun="' + id + '"] img')!.src = silhouette(id)
      }
    }
    for (const b of list.querySelectorAll<HTMLButtonElement>('[data-gun]'))
      b.onclick = () => {
        if (m.weapon(b.dataset.gun!)) resume()
      }
  list.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus({preventScroll:true})
}
