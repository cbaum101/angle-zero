import {uniforms,trims} from './uniforms'
import {style,selectStyle,names,uniform,trim} from './operator'
import swatPortrait from '../assets/swat-portrait.webp'
import elf from '../assets/elf-portrait.webp'
import dusk from '../assets/dusk-portrait.webp'
const portraits=['',swatPortrait,elf,dusk]
let onEquip:(enabled:number,cloth:number,accent:number)=>void=()=>{}
import heroArt from '../assets/rogue.webp'
import './custom.css'

type Panel = (id: string, title: string, inner: string, wide?: boolean) => void
const palettes = [
  ['Ember', '#ff8338', 'none'],
  ['Glacier', '#6deaff', 'hue-rotate(170deg) saturate(.88)'],
  ['Orchid', '#ec7fff', 'hue-rotate(-80deg) saturate(1.14)'],
  ['Hazard', '#bcec4d', 'hue-rotate(53deg) saturate(1.18)'],
  ['Ghost', '#c6d3db', 'grayscale(1) contrast(1.13)'],
]
const lens = [
  ['Stock', ''],
  ['Ice blue', '#00cfff'],
  ['Ruby', '#ff174a'],
  ['Gold', '#ffdc42'],
]
const marks = [
  ['Issued', ''],
  ['Flash', 'M0 -12 L-9 2 H-2 L-5 12 L10 -3 H3 L6 -12Z'],
  ['Chevron', 'M-12 -9 L0 -3 L12 -9 V-3 L0 3 L-12 -3Z M-12 0 L0 6 L12 0 V6 L0 12 L-12 6Z'],
  ['Crown', 'M-12 -7 L-5 -2 L0 -10 L5 -2 L12 -7 L8 6 H-8Z M-8 8 H8 V10 H-8Z'],
]
const lists = [palettes, lens, marks],
  labels = ['Colorway', 'Visor', 'Shoulder patch']
const key = 'az-operator-look-v1'
let equipped = [0, 0, 0]
function art(look: number[]) {
  const filter = palettes[look[0]][2]
  return `<svg class="azPortrait" viewBox="0 0 600 337.68" aria-hidden="true">
 <image href="${heroArt}" width="600" height="337.68" style="filter:${filter}"/>${accessories(look)}</svg>`
}
function accessories(look: number[]) {
  const [palette, visor, patch] = look
  const [, tone] = palettes[palette]
  const glass = lens[visor][1]
  return `
 ${
   glass
     ? `<g style="mix-blend-mode:color"><path fill="${glass}" d="M386 62Q388 47 413 43Q431 39 445 43L444 55Q415 55 402 60L391 77Z"/></g>
 <path d="M391 68Q394 47 441 46" stroke="${glass}" stroke-width="1.4" fill="none" opacity=".72"/>`
     : ''
 }
 ${
   patch
     ? `<g transform="translate(566 167) rotate(-12) skewX(21) scale(.96 .81)">
 <rect x="-18" y="-15" width="36" height="30" fill="#050911" stroke="#6a6660" stroke-width=".85" rx="3"/>
 <rect x="-16" y="-13" width="32" height="26" stroke="#66625f" fill="none" stroke-dasharray="1 2" stroke-width=".8" rx="2"/>
 <path fill="${tone}" d="${marks[patch][1]}"/>
 </g>`
     : ''
 }`
}
function portrait(index:number,cloth:number,hardware:number,home=false) {
  // A portrait is a flat image. Use a tint preview and a separate trim chip.
  const color=uniforms[cloth][1]
  const [r,g,b]=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16)/255)
  const id=home?'azHomeTint':'azPreviewTint'
  return `<span class="azUniformPortrait ${home?'azHomeUniform':''}" style="--trim:${trims[hardware][1]}">
    <svg width="0" height="0" aria-hidden="true" style="position:absolute"><filter color-interpolation-filters="sRGB" id="${id}">
      <feColorMatrix values="${r} 0 0 0 0  0 ${g} 0 0 0  0 0 ${b} 0 0  0 0 0 1 0"/>
    </filter></svg>
    <img class="${home?'swatHero':''}" alt="${names[index]}" style="filter:url(#${id})" src="${portraits[index]}">
  </span>`
}
function kitGroup(list:string[][],type:string,label:string) {
  return `<div class="azUniformControls"><div class="azLookTitle">${label}<span id="${type}Title"></span></div>
    <div class="azLookChoices" role="toolbar" aria-label="${label}">${list.map(([name,color],i)=>
      `<button  data-kit="${type}" data-index="${i}" title="${name}" aria-label="${name}"><i style="--swatch:${color}"></i></button>`
    ).join('')}</div></div>`
}
function apply() {
  const front = document.getElementById('front')!
  let layer = front.querySelector<HTMLDivElement>('.azLookLayer')
  if (!layer) {
    layer = document.createElement('div')
    layer.className = 'azLookLayer'
    front.prepend(layer)
  }
  front.classList.toggle('swatActive',!!style)
  layer.innerHTML = style?portrait(style,uniform,trim,true):equipped.some(Boolean) ? art(equipped) : ''
  layer.hidden = !style && !equipped.some(Boolean)
}
export function initCustom(active=0,save:typeof onEquip=()=>{},cloth=0,hardware=0) {
  selectStyle(active,cloth,hardware)
  onEquip=save
  try {
    const pref = JSON.parse(localStorage.getItem(key) ?? '[]')
    if (Array.isArray(pref))
      equipped = lists.map((list, i) => (Number.isInteger(pref[i]) && list[pref[i]] ? pref[i] : 0))
  } catch {}
  apply()
}
export function customize(panel: Panel, dismiss: () => void) {
  const draft = equipped.slice()
  let swat=style,cloth=uniform,hardware=trim
  panel(
    'custom',
    'Character',
    `<div class="azCustom">
  <div class="azPortraitStage"><div class="azPortraitScene"></div><div class="azLookName"><small>01　/　VECTOR</small><b></b></div></div>
  <div class="azLookTools"><div><div class="azLookTitle">Operator</div><div class="azLookChoices"><button id="originalLook">Vector</button><button id="swatLook">S.W.A.T.</button><button id="elfLook">Eleonor</button><button id="duskLook">Dusk</button></div></div>
  <div id="swatInfo"><b>S.W.A.T. Operator</b><p>Remastered by SpatialNeglect</p><p>Equips a third-person uniform and Vector. Your own loadout, first-person hands and hitboxes stay the same.</p></div>${kitGroup(uniforms,'uniform','Uniform')}${kitGroup(trims,'trim','Equipment')}${lists
    .map(
      (list, i) => `<div role="group" aria-label="${labels[i]}">
  <div class="azLookTitle">${labels[i]} <span></span></div>
  <div class="azLookChoices">${list.map(([name, symbol], j) => `<button data-group="${i}" data-index="${j}" title="${name}" aria-label="${name}">${i === 2 ? (symbol ? `<svg viewBox="-16 -16 32 32"><path d="${symbol}" fill="currentColor" stroke="none"/></svg>` : 'AZ') : `<i style="--swatch:${symbol || '#ff8038'}"></i>`}</button>`).join('')}</div>
  </div>`,
    )
    .join('')}
  <small role="status">Home screen only · Saved in this browser</small>
  <div class="azLookActions"><button id="azResetLook">Reset</button><button id="azApplyLook">Equip</button></div>
  </div></div>`,
    true,
  )
  const ui = document.querySelector<HTMLElement>('.azCustom')!
  function preview() {
    ui.style.setProperty('--look', palettes[draft[0]][1])
    ui.classList.toggle('showSwat',!!swat)
    ;['originalLook','swatLook','elfLook','duskLook'].forEach((id,i)=>ui.querySelector('#'+id)!.setAttribute('aria-pressed',String(i===swat)))
    ui.querySelector('.azLookName small')!.textContent=['01 / VECTOR','02 / REMASTERED','03 / DAWN','04 / TWILIGHT'][swat]
    ui.querySelector('[role=status]')!.textContent=swat?'Squad lineup · Private duels · Co-op':'Home styling · Saved in this browser'
    const scene = ui.querySelector('.azPortraitScene')!
    if(swat){
      ui.style.setProperty('--look',['','#9ad9ff','#ffbc90','#bdaaff'][swat])
      scene.innerHTML=portrait(swat,cloth,hardware)
      ui.querySelector('#uniformTitle')!.textContent=uniforms[cloth][0]
      ui.querySelector('#trimTitle')!.textContent=trims[hardware][0]
      ui.querySelectorAll<HTMLButtonElement>('[data-kit]').forEach(b=>{
        const selected=(b.dataset.kit==='uniform'?cloth:hardware)===Number(b.dataset.index)
        b.setAttribute('aria-pressed',String(selected))
      })
      ui.querySelector('.azLookName b')!.textContent=names[swat]
      ui.querySelector('#swatInfo')!.innerHTML='<b>'+names[swat]+'</b><p>'+(swat===1?'Operator Remastered by SpatialNeglect':'Anime elf by TopNotch Assets · '+(swat===2?'Dawn':'Twilight'))+'</p><p>Uniform colors apply to your legs and squad model. Equipment colors apply to the carried Vector and S.W.A.T. helmet.</p>'
      return
    }
    if(scene.querySelector('img'))scene.replaceChildren()
    if (!scene.firstElementChild) scene.innerHTML = art(draft)
    else {
      // Keep the decoded image in place while switching tints and patches.
      const portrait = scene.firstElementChild
      const image = portrait.firstElementChild as SVGImageElement
      image.style.filter = palettes[draft[0]][2]
      while (portrait.childElementCount > 1) portrait.lastElementChild!.remove()
      image.insertAdjacentHTML('afterend', accessories(draft))
    }
    ui.querySelector('.azLookName b')!.textContent = palettes[draft[0]][0]
    ui.querySelectorAll('[role=group] .azLookTitle span').forEach((s, i) => (s.textContent = lists[i][draft[i]][0]))
    ui.querySelectorAll<HTMLButtonElement>('button[data-group]').forEach((b) =>
      b.setAttribute('aria-pressed', String(draft[Number(b.dataset.group)] === Number(b.dataset.index))),
    )
  }
  ui.onclick = (e) => {
    const b = (e.target as Element).closest('button')
    if (!b) return
    if (b.id === 'azApplyLook') {
      equipped = draft.slice()
      selectStyle(swat,cloth,hardware);onEquip(swat,cloth,hardware)
      apply()
      try {
        localStorage.setItem(key, JSON.stringify(equipped))
      } catch {
        ui.querySelector('[role=status]')!.textContent = 'Equipped for this session. Storage unavailable.'
        return
      }
      return dismiss()
    }
    const chosen=['originalLook','swatLook','elfLook','duskLook'].indexOf(b.id);if(chosen>=0)swat=chosen
    else if (b.id === 'azResetLook'){swat=cloth=hardware=0;draft.fill(0)}
    else if (b.dataset.kit==='uniform')cloth=Number(b.dataset.index)
    else if (b.dataset.kit==='trim')hardware=Number(b.dataset.index)
    else draft[Number(b.dataset.group)] = Number(b.dataset.index)
    preview()
  }
  preview()
}
