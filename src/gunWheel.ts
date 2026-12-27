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
  const categories = classes
    .map((c, i) => {
      const a = (i * Math.PI) / 3
      return (
        '<button data-weapon-class="' +
        i +
        '" style="left:' +
        (50 + 34 * Math.sin(a)) +
        '%;top:' +
        (50 - 34 * Math.cos(a)) +
        '%"><small>0' +
        (i + 1) +
        '</small>' +
        c +
        '</button>'
      )
    })
    .join('')
  const pos = (deg: number, r: number) =>
    [50 + Math.sin((deg * Math.PI) / 180) * r, 50 - Math.cos((deg * Math.PI) / 180) * r].join(' ')
  const wedges = classes
    .map((c, i) => {
      const a = i * 60 - 29,
        b = a + 58
      return (
        '<path data-sector="' +
        i +
        '" d="M ' +
        pos(a, 49) +
        ' A49 49 0 0 1 ' +
        pos(b, 49) +
        ' L ' +
        pos(b, 19) +
        ' A19 19 0 0 0 ' +
        pos(a, 19) +
        ' Z"/>'
      )
    })
    .join('')
  body.innerHTML = `<div class="azRing"><svg viewBox="0 0 100 100" aria-hidden="true">${wedges}</svg>${categories}<strong>${teams[m.side]}<small>PAUSED</small></strong></div>
 <div class="azBrowse"><div class="azCaption"></div><div class="azList"></div></div>
 <div class="azQuick"><button id="buy0"><small>1 · Rifle</small>${!m.side&&m.silenced?"M4A1-S":primaryNames[primaryId(m.side, false)]}</button><button id="buy1"><small>2 · Sniper</small>${primaryNames[primaryId(m.side, true)]}</button><button id="buy2"><small>Sidearm</small>${pistols[m.side].name}</button><button id="exitWheel">B &nbsp; / &nbsp; Resume</button></div>`
  const local = (id: string) => body.querySelector<HTMLButtonElement>('#' + id)!
  local('buy0').onclick = () => equip(false)
  local('buy1').onclick = () => equip(true)
  local('buy2').onclick = () => {
    if (m.sidearm()) resume()
  }
  local('exitWheel').onclick = resume
  const list = body.querySelector<HTMLElement>('.azList')!
  const ring = body.querySelectorAll<HTMLButtonElement>('[data-weapon-class]')
  const sectors = body.querySelectorAll<SVGPathElement>('[data-sector]')
  function select(n: number) {
    const selected = guns.filter((g) => g.category === classes[n])
    body.querySelector('.azCaption')!.textContent =
      classes[n] + '   /   ' + selected.length + ' available   ·   Free'
    list.innerHTML = selected
      .map(
        (g) =>
          `<button data-gun="${g.id}" aria-pressed="${m.loadout[g.slot] === g}"><img alt="" src="${silhouette(g.id)}"><span>${g.name}<small>${g.mag} RDS &nbsp;·&nbsp; ${g.automatic ? 'Auto' : 'Single'} &nbsp;·&nbsp; ${g.damage} DMG</small></span><b>${m.loadout[g.slot] === g ? '✓' : '›'}</b></button>${kitSelect(g.id, g.name)}`,
      )
      .join('')
    list.scrollTop = 0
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
    ring.forEach((b, i) => {
      b.setAttribute('aria-pressed', String(i === n))
      sectors[i].classList.toggle('chosen', i === n)
    })
  }
  ring.forEach((b, i) => {
    b.onclick = sectors[i].onclick = () => select(i)
    b.onkeydown = (e) => {
      const d = ['ArrowLeft', 'ArrowUp'].includes(e.key)
        ? -1
        : ['ArrowRight', 'ArrowDown'].includes(e.key)
          ? 1
          : 0
      if (d) {
        e.preventDefault()
        const j = (i + d + 6) % 6
        select(j)
        ring[j].focus()
      }
    }
  })
  const initial = classes.indexOf(
    m.loadout[m.slot]?.category ?? (m.slot === 1 ? 'Pistols' : m.sniper ? 'Precision' : 'Rifles'),
  )
  select(initial)
  ring[initial].focus({ preventScroll: true })
}
