import {quote,resolveForge,targets} from './forge'
import {gifts,giftsClick} from './gifts'
import './gifts.css'
import './unseal.css'
import { unlimited } from './cash'
import {
  caseCatalog,
  claimGift,
  giftAZ,
  kits,
  levelAZ,
  openBatch,
  rarity,
  sellItems,
  sellValue,
  shopDay,
  wear,
  wearOdds,
  type Item,
  type Wallet,
} from './vault'
import { crate, loot } from './caseArt'
import { names } from './sim'

const groups = ['All', 'Classic', 'Featured', 'Elite', 'High Rollers']
const grades: Record<string, string> = {
  Common: '#9dbad4',
  Uncommon: '#56bcff',
  Rare: '#a989ff',
  'Ultra Rare': '#f772c6',
  Mythical: '#ffcd4d',
}
const kind = (id: number) =>
  id >= 12 ? names[2 + Math.floor((id - 12) / 4)] : id >= 6 ? 'Sport gloves' : 'Firearm finish'
const slot = (id: number) => (id >= 12 ? 'blade' : id >= 6 ? 'hands' : 'gun')
const coin = (n: number) => `<span class="azCoin">$${n.toLocaleString('en-US')}</span>`
const tag = (it: Item) =>
  (it.exclusive ? 'Exclusive · ' : '') + (it.souvenir ? 'Souvenir · ' : '') + rarity(it)
const art = (id: number) => `<div class="itemArt">${loot(id)}</div>`
const btn = (id: string, label: string, c = '', disabled = false) =>
  `<button id="${id}" class="${c}" ${disabled ? 'disabled' : ''}>${label}</button>`
const glyph = (path: string) => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${path}"/></svg>`
const gift = glyph('M3 9H21V13H3ZM5 13V21H19V13M12 9V21M12 9C2 9 5 1 9 4Q11 5 12 9C22 9 19 1 15 4Q13 5 12 9')
const box = glyph('M2 7L12 2L22 7V17L12 22L2 17ZM2 7L12 12L22 7M12 12V22M7 5L17 10')
const tally = (items: Item[]) => items.reduce((a, it) => a + sellValue(it), 0)
type Hooks = {level:()=>number;
  save: () => void
  instant: () => boolean
  blade: (id: number) => void
  preview: (id: number) => void
  exit: () => void
  card: (it: Item) => string | null
  pass: () => void
}
type Page = 'forge'|'gifts'|'collections' | 'contents' | 'rewards' | 'locker' | 'spin' | 'results' | 'confirm'

export function caseDesk(root: HTMLElement, w: Wallet, h: Hooks) {
  let view: Page = 'collections',
    group = 0,
    index = 0,
    count = 1,
    note = '',
    day = shopDay(),
    spinFrame = 0,
    timer = 0,
    lockerPage = 0
  let fromArsenal = false
  let results: Item[] = [],
    previous: Page = 'locker',
    tokens = false
  const selected = new Set<number>()
  const active = (i: number) => w[slot(w.items[i].id)] === i || Object.values(w.finishes).includes(i)
  const available = () => w.items.map((_, i) => i).filter((i) => !active(i))
  const current = () => caseCatalog[index]
  const reduced = () => h.instant() || window.matchMedia('(prefers-reduced-motion: reduce)').matches
  function stop() {
    rolling=false;clearTimeout(timer)
    cancelAnimationFrame(spinFrame)
    spinFrame=0
    timer = 0
  }
  function show(locker = false, message = '', returnToArsenal = false) {
    fromArsenal = returnToArsenal
    stop()
    group = 0
    lockerPage = 0
    selected.clear()
    results = []
    count = 1
    render(locker ? 'locker' : 'collections', message)
  }
  function rail() {
    return `<aside class="dropRail"><b><i></i>Recent drops</b><small>Local profile</small>
   ${
     w.history.length
       ? w.history
           .slice(0, 15)
           .map(
             (it) =>
               `<div style="--tone:${grades[rarity(it)]}">${art(it.id)}<div><strong>${kits[it.id]}</strong><small>${wear[it.wear]}</small>${coin(sellValue(it))}</div></div>`,
           )
           .join('')
       : `<div class="noHistory">${box}<strong>No drops yet</strong><span>Your openings will appear here.</span></div>`
   }
   </aside>`
  }
  function catalog() {
    return `<div class="caseFilters">${groups.map((g, i) => btn('group' + i, g, i === group ? 'current' : '')).join('')}<span class="spacer"></span>${btn('giftLink', gift + (w.giftDay < day ? 'Claim daily gift' : 'Daily gift claimed'), 'giftLink')}</div>
   <div class="caseGrid">${caseCatalog
     .map((c, i) =>
       group && groups[group] !== c.group
         ? ''
         : btn(
             'case' + i,
             `<span class="caseCover" style="--tone:${c.color}">
   <small>${c.group}${i === 3 ? ' · 50/50' : !c.price ? ' · Unlimited' : i > 7 ? ' · Souvenir' : ''}</small>
   <span class="chest">${crate(i, c.color)}</span>
   <strong>${c.name}</strong>
   <span class="costLine">${c.price ? coin(c.price) : 'FREE · +$1'} ${i < 3 ? '<span>or 1 token</span>' : ''}<i>›</i></span></span>`,
             'chooseCase',
           ),
     )
     .join('')}</div>
   <p>Open a collection to see every finish, its odds and its exchange value. Credits and tokens are earned through play and have no cash value.</p>`
  }
  function itemCard(it: Item, header: string, info: string, actions = '') {
    // Reuse the already-loaded vector art. Never resize or read the WebGL canvas on a reveal.
    let actual = ''
    if (view === 'results' && results.length === 1) {
      loot(it.id)
      const sprite = document.getElementById('azloot' + it.id + '_')
      if (sprite)
        actual =
          'data:image/svg+xml;charset=utf-8,' +
          encodeURIComponent(
            '<svg xmlns="http://www.w3.org/2000/svg" fill="none" width="560" height="272" viewBox="0 0 280 136">' +
              sprite.innerHTML +
              '</svg>',
          )
    }
    return `<article class="dropCard" style="--tone:${grades[rarity(it)]}"><div class="itemMeta"><span>${tag(it)}</span>${header}</div>
    ${actual ? `<div class="itemArt"><img src="${actual}" alt=""></div>` : art(it.id)}<small>${kind(it.id)}</small><strong>${kits[it.id]}</strong>${info}${actions}</article>`
  }
  function detail() {
    const c = current()
    return `<div class="detailHero" style="--tone:${c.color}"><div class="heroCrate">${crate(index, c.color)}</div>
    <div><small>${c.group} &nbsp; / &nbsp; ${c.price ? coin(c.price) + ' each' : 'Free · Repeat anytime'}</small><h2>${c.name}</h2>${c.bonus ? '<p>Earn $1 and a skin every time. Photon Wing jackpot · 0.6% per opening.</p>' : ''}
    <div class="probBar">${c.drops.map((d) => `<i style="background:${grades[rarity({ ...d, wear: 0, seed: 0 })]};flex:${d.odds}"></i>`).join('')}</div>
    <div class="amounts">${[1, 2, 3, 4, 5, 10].map((n) => btn('qty' + n, '×' + n, n === count ? 'current' : '')).join('')}</div>
    <div class="caseRow">${index < 3 ? btn('open', 'Spin · ' + count + ' token' + (count === 1 ? '' : 's'), 'blueBtn', w.cases < count) : ''}
    ${btn('spend', c.price ? 'Spin · $' + c.price * count : 'Open free · ×' + count, 'mainBtn', !unlimited() && w.credits < count * c.price)}</div>
    </div></div><div class="caseRow"><b>Contents &amp; odds</b><span class="spacer"></span>${btn('collectionsBack', '‹ All cases')}</div>
    <div class="dropGrid">${c.drops
      .map((d) => {
        const it = { ...d, wear: 0, seed: 0 }
        return itemCard(
          it,
          `<b>${d.odds}%</b>`,
          '<span>' + coin(sellValue({ ...it, wear: 3 })) + ' – ' + coin(sellValue(it)) + '</span>',
        )
      })
      .join('')}</div>
    <p>Independent wear odds &nbsp; / &nbsp; ${wear.map((n, i) => n + ' ' + wearOdds[i] + '%').join(' · ')}. Each roll gives one permanent item. Duplicates possible. Exchange values depend on wear.</p>
    ${!unlimited() && w.credits < count * c.price && (index >= 3 || w.cases < count) ? btn('earn', 'Earn $ & tokens  ›', 'blueBtn') : ''}`
  }
  function rewards() {
    const claimed = w.giftDay >= day
    return `<h2>Rewards</h2><div class="rewardGrid"><article>${gift}<strong>Daily gift</strong><p>One classic case token and ${coin(giftAZ(day))} today. A new gift arrives at 7 PM Eastern.</p>
    ${btn('claim', claimed ? 'Gift claimed' : 'Claim free gift', 'mainBtn', claimed)}</article>
    <article>${box}<strong>Free cases</strong><p>Spend a token on any Classic case. Earn one more for each completed combat match.</p>${btn('classic', 'Browse classic · ' + w.cases + ' tokens', 'blueBtn')}</article>
    <article>${glyph('M2 8L12 2L22 8M2 14L12 8L22 14M2 20L12 14L22 20')}<strong>Level rewards</strong><p>Earn $2 per match XP and ${coin(levelAZ)} per profile level. Complete contracts for more.</p>${btn('passLink', 'Free pass & contracts', 'blueBtn')}</article></div>
    <p>Collector level starts at 1 and rises with each case opened. It tracks your collection separately from match XP and never changes your odds.</p>`
  }
  const rowCount = () => count
  const spinDuration = (i: number) => 2800 + i * (count >= 5 ? 130 : 310)
  // Local animation only. The saved reward and success roll are resolved
  // before the first frame. Skipping or hiding a tab never rerolls a prize.
  function animateWheel(duration:number,turns:number,draw:(degrees:number,done:boolean)=>void,delay=0){
    const start=performance.now()+delay
    const tick=(now:number)=>{
      const t=Math.min(1,Math.max(0,(now-start)/duration))
      draw(turns*360*(1-(1-t)**3),t===1)
      if(t<1)spinFrame=requestAnimationFrame(tick)
    }
    spinFrame=requestAnimationFrame(tick)
  }
  const segments=10
  function caseWheel(filler:()=>Item) {
    const stop=Math.floor(Math.random()*segments)
    const cells=Array.from({length:segments},(_,i)=>i===stop?results[0]:filler())
    const colors=cells.map((it,i)=>grades[rarity(it)]+' '+10*i+'% '+10*(i+1)+'%').join(',')
    return `<div class="caseRotor">
      <div class="orbit" data-stop-index="${stop}" style="background:conic-gradient(from -18deg,${colors})">
       ${cells.map((it,i)=>`<div class="orbitSlot" style="--turn:${i*36}deg;--tone:${grades[rarity(it)]}" data-item="${it.id}" ${i===stop?'data-stop':''}>${art(it.id)}</div>`).join('')}
      </div>
      <div class="orbitHub"><small>Rolling</small><div class="itemArt"></div><strong></strong></div>
    </div>`
  }
  function runCaseWheel() {
    const rotor=root.querySelector<HTMLElement>('.orbit')!
    const hub=root.querySelector<HTMLElement>('.orbitHub')!
    const cells=Array.from(rotor.children) as HTMLElement[]
    let current=-1
    animateWheel(spinDuration(0),5-Number(rotor.dataset.stopIndex)/segments,(angle,done)=>{
      rotor.style.transform='rotate('+angle+'deg)'
      const i=(segments-Math.round(angle/36)%segments)%segments
      if(current!==i){
        current=i
        const id=Number(cells[i].dataset.item)
        hub.querySelector('strong')!.textContent=kits[id]
        hub.querySelector('.itemArt')!.innerHTML=loot(id)
        hub.style.setProperty('--tone',cells[i].style.getPropertyValue('--tone'))
      }
      if(done){
        hub.querySelector('small')!.textContent='Saved'
        hub.classList.add('landed')
      }
    },780)
  }
  function reel() {
    const picks = current().drops
    // Only openBatch issues items. The center of each stopped strip reads the saved result.
    function filler(): Item {
      let roll = Math.random() * 100,
        condition = Math.random() * 100
      const d = picks.find((d) => (roll -= d.odds) < 0) ?? picks[picks.length - 1]
      return {
        ...d,
        wear: wearOdds.findIndex((n) => (condition -= n) < 0),
        seed: Math.floor(Math.random() * 1000),
      }
    }
    function row(i: number) {
      const label = count === 1 ? '' : 'Drop ' + (i + 1)
      const cells = Array.from({ length: 22 }, (_, j) => {
        const stop = j === 17
        const d = stop ? results[i] : filler()
        const tone = grades[rarity(d)], icon = art(d.id), value = kits[d.id]
        return `<div ${stop ? 'data-stop' : ''} style="--tone:${tone}">${icon}<strong>${value}</strong></div>`
      })
      return `<div class="reel" style="--duration:${spinDuration(i)}ms">${label ? '<b>' + label + '</b>' : ''}<div class="strip">${cells.join('')}</div></div>`
    }
    const rows = count===1?[]:Array.from({ length: rowCount() }, (_, i) => row(i))
    const bank = (group: string[]) => `<div class="drums">${group.join('')}</div>`
    return `<div class="spinWrap unseal">
      <div class="slotHeader"><span>${current().name} &nbsp; ×${count}</span><b>${count===1?'Prize wheel':'Center line'}</b>${btn('skip', 'Skip animation', 'blueBtn')}</div>
      <div class="reels ${count === 10 ? 'double' : count === 1 ? 'soloReel' : ''}" aria-hidden="true">
        <div class="keySplash" style="--tone:${current().color}">
          <div class="keyCrate">${crate(index,current().color)}</div>
          <svg viewBox="0 0 100 44"><path fill="#f8c458" fill-rule="evenodd" d="M99 19V25L92 32H86V27H80V34H73V27H40a21 21 0 1 1 0-11H93ZM26 22a8 8 0 1 0-16 0a8 8 0 1 0 16 0Z"/></svg>
        </div>${count===1?caseWheel(filler):bank(rows.slice(0, 5))}${count === 10 ? bank(rows.slice(5)) : ''}</div>
      <p role="status">${count === 1 ? 'One drop · Wear and pattern revealed at the stop' : count + ' drops · One per row'} &nbsp; / &nbsp; Saved to locker</p></div>`
  }
  function outcome() {
    const value = tally(results)
    return `<div class="outcome ${results.length === 1 ? 'solo' : ''} ${results.some((it) => it.exclusive) ? 'special' : ''} ${reduced() ? '' : 'animated'}">
   <small>${current().name} &nbsp; / &nbsp; Collector level +${results.length}</small>
   <h2>${results.some((it) => it.exclusive) ? 'Exclusive drop' : results.length === 1 ? kits[results[0].id] : results.length + ' new drops'}</h2>
   <div class="dropGrid">${results.map((it, i) => itemCard(it, '', `<span>${wear[it.wear]} · #${it.seed}</span>${coin(sellValue(it))}`, btn(i === 0 ? 'equipNow' : 'take' + i, 'Equip', 'equipBtn'))).join('')}</div>
   <p>Saved to locker &nbsp; / &nbsp; ${coin(value)} total ${current().bonus ? ' · +$' + count + ' credited' : tokens ? '' : ' · ' + (value / (results.length * current().price)).toFixed(2) + '× opening cost'}</p>
   <div class="caseRow">${btn('sellDrop', 'Sell for $' + value, 'sellBtn')}${btn('keep', 'Keep', 'blueBtn')}
   ${btn('repeat', current().bonus ? 'Open again · Free' : 'Spin again · ' + (tokens ? count + ' token' + (count === 1 ? '' : 's') : '$' + count * current().price), 'mainBtn', tokens ? count > w.cases : !unlimited() && count * current().price > w.credits)}
   ${btn('oddsBack', 'View odds')}</div></div>`
  }
  const priceToRestore = (it: Item) =>
    Math.max(25, sellValue({ ...it, wear: it.wear - 1 }) - sellValue(it) + 15)
  function locker() {
    const list = w.items.map((_, i) => i).reverse(),
      pageSize = 10,
      pages = Math.max(1, Math.ceil(list.length / pageSize))
    lockerPage = Math.min(pages - 1, lockerPage)
    return `<div class="caseRow">${fromArsenal ? btn('returnStudio', '‹ Arsenal', 'studioBack') : ''}<b>Locker &nbsp; / &nbsp; ${list.length}</b><span class="spacer"></span>${btn('selectAll', selected.size === available().length && selected.size ? 'Clear selection' : 'Select all spare', '', !available().length)}
   ${btn('sellSelect', 'Sell selected · $' + tally([...selected].map((i) => w.items[i])), 'sellBtn', !selected.size)}
   ${btn('sellAll', 'Sell all spare', 'blueBtn', !available().length)}</div>
   <div class="dropGrid">${list
     .slice(lockerPage * pageSize, (lockerPage + 1) * pageSize)
     .map((i) => {
       const it = w.items[i],
         on = active(i)
       return itemCard(
         it,
         btn(
           'select' + i,
           on ? 'In use' : selected.has(i) ? '✓ Selected' : 'Select',
           selected.has(i) ? 'marked' : '',
           on,
         ),
         `<span>${wear[it.wear]} · #${it.seed}</span>${coin(sellValue(it))}`,
         `<div>${btn('equip' + i, on ? 'Remove' : it.id<6?'Equip all guns':'Equip', 'equipBtn')} ${on ? btn('view' + i, 'Inspect', 'equipBtn') : ''}</div>` +
           (it.wear > 0
             ? btn(
                 'repair' + i,
                 'Restore to ' + wear[it.wear - 1] + ' · $' + priceToRestore(it),
                 'restoreBtn',
                 !unlimited() && w.credits < priceToRestore(it),
               )
             : '<small>Top condition</small>'),
       )
     })
     .join('')}</div>
   ${list.length ? '' : `<p>Your locker is empty. ${btn('classic', 'Find a free Classic case ›')}</p>`}
   ${pages > 1 ? `<div class="caseRow">${btn('newer', '‹ Newer', '', !lockerPage)} ${lockerPage + 1} / ${pages} ${btn('older', 'Older ›', '', lockerPage + 1 >= pages)}</div>` : ''}
   <p>Restore improves wear by one grade immediately and preserves the pattern. Equipped items are protected. Select any number of spare items to sell for local credits. Firearm finishes apply to all guns.</p>`
  }
  function confirmSale() {
    const amount = tally([...selected].map((i) => w.items[i]))
    return `<div class="confirmSale"><small>Exchange for earned credits</small><h2>Sell ${selected.size} item${selected.size === 1 ? '' : 's'}?</h2>
   <p>${[...selected]
     .slice(0, 6)
     .map((i) => kits[w.items[i].id] + ' #' + w.items[i].seed)
     .join(' · ')}${selected.size > 6 ? ' and ' + (selected.size - 6) + ' more' : ''}</p>
   <p>Your new balance will be ${coin(w.credits + amount)}. This removes the selected copies permanently.</p>
   <div class="caseRow">${btn('cancelSale', 'Cancel', 'blueBtn')}${btn('confirmSale', 'Confirm · $' + amount, 'mainBtn')}</div></div>`
  }
  const stakes=new Set<number>()
  let target=-1,zone=.05,contract=false,rolling=false
  const refreshGift=(message:string)=>{h.save();render('gifts',message)}
  function forge(){
    const items=[...stakes],amount=tally(items.map(i=>w.items[i])),odds=quote(w,items,target,contract)
    const chosen=targets[target]
    const option=(it:Item,id:string,yes:boolean,disabled=false)=>btn(id,art(it.id)+'<small>'+tag(it)+'</small><strong>'+kits[it.id]+'</strong>'+coin(sellValue(it)),'pick13 '+(yes?'picked':''),disabled)
    return `<div class="caseRow">${btn('upgradeMode','Upgrader',!contract?'current':'')}${btn('tradeMode','Trade-up contract',contract?'current':'')}<span class="spacer"></span>Inventory ${coin(tally(w.items))}</div>
    <section class="forge"><div><small>YOUR ITEMS · ${items.length}</small>${items.length?art(w.items[items[0]].id):'<strong>Choose spare items</strong>'}${coin(amount)} ${btn('clearForge','Clear')}</div>
    <div><div id="dial" style="--start:${zone*360}deg;--odds:${odds*360}deg"><i></i><b><span>${(odds*100).toFixed(2)}%</span><small>Win chance</small><output>Ready</output></b></div>
    ${contract?'':'<label>Win zone <input id="zone" type="range" min="0" max="99" value="'+Math.round(zone*100)+'"></label>'}
    ${btn('roll13',contract?'Exchange':'Upgrade','mainBtn',!odds)}</div>
    <div><small>TARGET · MINTLINE</small>${chosen?art(chosen.id)+'<strong>'+kits[chosen.id]+'</strong>'+coin(sellValue(chosen)):'<strong>Choose a target</strong>'}
    <div class="caseRow">${(contract?[1]:[1.5,2,5,10]).map((m,i)=>btn('auto13_'+i,contract?'Auto':m+'×','',!amount)).join('')}</div></div></section>
    <p>${contract?'Exchange two or more spare items for one target up to their combined value. No change returned.':'Selected copies are consumed even on a loss. Odds equal 90% of the input-to-target value ratio, rounded down. Multipliers find the nearest eligible target. Moving the zone does not change your odds.'} Virtual items only.</p>
    <div class="forgeLists"><section><b>Spare items</b><div>${available().map(i=>option(w.items[i],'in13_'+i,stakes.has(i))).join('')||btn('classic','Open a case ›')}</div></section>
    <section><b>All targets</b><div>${targets.map((it,i)=>option(it,'out13_'+i,target===i,!!amount&&!quote(w,items,i,contract))).join('')}</div></section></div>`
  }
  function forgeClick(id:string){
    const i=Number(id.split('_')[1])
    if(id==='upgradeMode'||id==='tradeMode'){contract=id==='tradeMode';target=-1}
    if(id==='clearForge'){stakes.clear();target=-1}
    if(id.startsWith('in13_'))stakes.has(i)?stakes.delete(i):stakes.add(i)
    if(id.startsWith('out13_'))target=i
    if(id.startsWith('auto13_')){
      const amount=tally([...stakes].map(k=>w.items[k]))*(contract?1:[1.5,2,5,10][i])
      let best=Infinity;target=-1
      targets.forEach((it,k)=>{const cost=Math.abs(sellValue(it)-amount);if(cost<best&&quote(w,[...stakes],k,contract)){best=cost;target=k}})
      if(target<0)return render('forge','No eligible target. Adjust your selection.',true)
    }
    if(id==='roll13'){
      const result=resolveForge(w,[...stakes],target,zone,contract)
      if(!result)return
      h.save();stakes.clear();target=-1
      const text=result.won?(contract?'Exchanged for ':'Won ')+result.title+' · Saved in locker':'Miss · Selected copies consumed'
      if(reduced()||contract)return render('forge',text)
      rolling=true
      const dial=root.querySelector<HTMLElement>('#dial')!
      const pointer=dial.querySelector('i')!, label=dial.querySelector('output')!
      root.querySelector<HTMLInputElement>('#zone')!.disabled=true
      root.querySelector<HTMLButtonElement>('#roll13')!.disabled=true
      animateWheel(2260,4+result.roll,(angle,done)=>{
        pointer.style.transform='rotate('+angle+'deg)'
        const value=done?result.roll:(angle%360)/360
        const inside=done?result.won:((value-zone+1)%1)<result.odds
        dial.classList.toggle('inZone',inside)
        label.textContent=(done?(inside?'Won ':'Miss '):'Roll ')+(value*100).toFixed(2)
        if(done)timer=window.setTimeout(()=>render('forge',text),780)
      })
      return
    }
    const scrolls=Array.from(root.querySelectorAll('.forgeLists section>div'),a=>a.scrollTop)
    render('forge','',true)
    root.querySelectorAll('.forgeLists section>div').forEach((a,k)=>a.scrollTop=scrolls[k])
  }
  root.oninput=e=>{const el=e.target as HTMLInputElement;if(el.id==='zone'&&!rolling){zone=+el.value/100;root.querySelector<HTMLElement>('#dial')!.style.setProperty('--start',zone*360+'deg')}}
  function render(next: Page, message = '', persistScroll = false) {
    stop()
    const scroll = persistScroll ? root.querySelector('.casePage')?.scrollTop : 0
    day = shopDay()
    view = next
    note = message
    const section =
      view==='forge'?3:view==='gifts'?4:view === 'rewards' ? 1 : view === 'locker' || (view === 'confirm' && previous === 'locker') ? 2 : 0
    const content = {
      forge,gifts:()=>gifts(w,h.level(),refreshGift),collections: catalog,
      locker,
      contents: detail,
      rewards,
      spin: reel,
      results: outcome,
      confirm: confirmSale,
    }[view]()
    root.innerHTML = `<div class="caseBar">${btn('collections', box + 'Cases', section === 0 ? 'current' : '')}${btn('rewards', gift + 'Rewards' + (w.giftDay < day ? '<i></i>' : ''), section === 1 ? 'current' : '')}${btn('gifts13','Gifts',section===4?'current':'')}${btn('forge13','Upgrader',section===3?'current':'')}${btn('lockerTab', 'Locker · ' + w.items.length, section === 2 ? 'current' : '')}<span class="spacer"></span>
   <span>Collector Lv. ${1 + w.opened}</span><span class="tokenCount">${w.cases} token${w.cases === 1 ? '' : 's'}</span>${unlimited() ? '<span class="azCoin">$∞</span>' : coin(w.credits)}</div>
   <div class="caseBody">${view === 'spin' ? '' : rail()}<div class="casePage">${note ? `<div class="caseNotice" role="status">${note}</div>` : ''}${content}</div></div>`
    if (scroll) root.querySelector('.casePage')!.scrollTop = scroll
  }
  function open(useTokens: boolean) {
    const batch = openBatch(w, index, count, useTokens)
    if (!batch.length) return render('contents', 'Opening unavailable. Check your balance.')
    tokens = useTokens
    results = batch
    h.save()
    if (reduced()) return render('results')
    render('spin')
    if(count===1)runCaseWheel()
    const duration = spinDuration(rowCount() - 1) + 1430
    if (results.some((it) => it.exclusive)) {
      timer = window.setTimeout(() => {
        const reels = root.querySelector('.reels')
        if (reels) {
          reels.className = 'reels goldFlash'
          reels.innerHTML =
            '<div class="exclusiveFlash"><strong>✦ &nbsp; Exclusive recovered &nbsp; ✦</strong></div>'
        }
        timer = window.setTimeout(() => render('results'), 1050)
      }, duration)
    } else timer = window.setTimeout(() => render('results'), duration)
  }
  function equip(i: number) {
    const it = w.items[i],
      key = slot(it.id),
      on = active(i)
    if(key==='gun'){
      if(on){
        for(const k in w.finishes)if(w.finishes[k]===i)delete w.finishes[k]
        if(w.gun===i)w.gun=-1
      }else{w.finishes={};w.gun=i}
    }else w[key] = on ? -1 : i
    if (key === 'blade' && !on) h.blade(it.id)
    selected.delete(i)
    h.save()
    render('locker', on ? 'Removed ' + kits[it.id] : kits[it.id] + ' equipped', true)
  }
  function back() {
    if (view === 'collections') return false
    if (view === 'locker' && fromArsenal) {
      h.exit()
      return true
    }
    if (view === 'confirm') render(previous)
    else if (view === 'spin') render('results')
    else if (view === 'results') render('contents')
    else render('collections')
    return true
  }
  root.onclick = (e) => {
    const button = (e.target as Element).closest('button')
    if (!button || button.disabled) return
    const id = button.id,
      n = Number(id.match(/\d+$/)?.[0])
    if(rolling)return
    if(view==='gifts'&&id.startsWith('gift13'))return giftsClick(id,w,h.level(),refreshGift)
    if(view==='forge'&&/^(auto13_|in13_|out13_|roll13|upgradeMode|tradeMode|clearForge)/.test(id))return forgeClick(id)
    switch (id) {
      case 'gifts13':return render('gifts')
      case 'forge13':stakes.clear();target=-1;contract=false;return render('forge')
      case 'returnStudio':
        return h.exit()
      case 'collections':
      case 'collectionsBack':
        group = 0
        return render('collections')
      case 'rewards':
      case 'giftLink':
      case 'earn':
        return render('rewards')
      case 'lockerTab':
        selected.clear()
        lockerPage = 0
        return render('locker')
      case 'classic':
        group = 1
        return render('collections')
      case 'passLink':
        return h.pass()
      case 'claim': {
        const before = w.credits
        if (!claimGift(w)) return render('rewards', 'Daily gift already claimed.')
        h.save()
        return render('rewards', 'Gift claimed · +1 Classic token and +$' + (w.credits - before))
      }
      case 'open':
        return open(true)
      case 'spend':
        return open(false)
      case 'repeat':
        return open(tokens)
      case 'skip':
        return render('results')
      case 'oddsBack':
      case 'keep':
        return render('contents')
      case 'newer':
        lockerPage--
        return render('locker')
      case 'older':
        lockerPage++
        return render('locker')
      case 'selectAll': {
        const all = available(),
          clear = all.length === selected.size
        selected.clear()
        if (!clear) all.forEach((i) => selected.add(i))
        return render('locker', '', true)
      }
      case 'sellDrop':
      case 'sellSelect':
      case 'sellAll': {
        if (id !== 'sellSelect') {
          selected.clear()
          const list = id === 'sellDrop' ? results.map((it) => w.items.indexOf(it)) : available()
          list.forEach((i) => selected.add(i))
        }
        if (!selected.size) return
        previous = view
        return render('confirm')
      }
      case 'cancelSale':
        return render(previous)
      case 'confirmSale': {
        const total = sellItems(w, [...selected])
        h.save()
        selected.clear()
        return render(
          previous === 'results' ? 'contents' : 'locker',
          total ? 'Items sold · +$' + total : 'Sale cancelled',
        )
      }
      case 'equipNow':
        return equip(w.items.indexOf(results[0]))
    }
    if (!Number.isInteger(n)) return
    if (id.startsWith('group')) {
      group = n
      return render('collections')
    }
    if (id.startsWith('case')) {
      index = n
      count = 1
      return render('contents')
    }
    if (id.startsWith('qty')) {
      count = n
      return render('contents', '', true)
    }
    if (id.startsWith('take')) return equip(w.items.indexOf(results[n]))
    if (id.startsWith('repair') && view === 'locker') {
      const it = w.items[n]
      if (!it || it.wear <= 0) return
      const price = priceToRestore(it)
      if (!unlimited() && w.credits < price) return
      if (!unlimited()) w.credits -= price
      // Copy before changing wear so the historical drop remains accurate.
      w.items[n] = { ...it, wear: it.wear - 1 }
      h.save()
      return render(
        'locker',
        kits[it.id] + ' · ' + wear[it.wear] + ' → ' + wear[it.wear - 1] + ' · #' + it.seed,
        true,
      )
    }
    if (id.startsWith('select')) {
      if (selected.has(n)) selected.delete(n)
      else selected.add(n)
      return render('locker', '', true)
    }
    if (id.startsWith('equip')) return equip(n)
    if (id.startsWith('view')) return h.preview(w.items[n].id)
  }
  return {
    show,
    back,
    close() {
      stop()
      root.replaceChildren()
      selected.clear()
      results = []
    },
    refresh() {
      if (!rolling && day !== shopDay() && view !== 'spin') render(view, '', true)
    },
  }
}
