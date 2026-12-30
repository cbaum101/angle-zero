import { caseCatalog, kits, openBatch, shopDay, type Item, type Wallet } from './vault.ts'
import { crate } from './caseArt.ts'
import { giftTime } from './rank.ts'

const route = [3, 0, 1, 2, 4, 5, 6, 7, 8, 9]
const caseId = (n: number) => route[Math.min(route.length - 1, n)]
const prizes = [25, 50, 75, 100, 150, 200, 250, 500]
const landing = new WeakMap<Wallet, number>()

// Roll against an isolated balance to reuse the real collection rules
// without ever granting credits or deducting from the player's wallet.
function awardCase(w: Wallet, level: number, career: boolean, random = Math.random) {
  const n = career ? w.levelGift : w.gifts
  if (career ? level < (n + 1) * 10 || n >= 10 : w.playSeconds < giftTime(n) * 60) return
  const id = caseId(n)
  const holder = { ...w, credits: caseCatalog[id].price, items: [] }
  const [item] = openBatch(holder, id, 1, false, random)
  if (!item) return
  w.opened = holder.opened
  w.history = holder.history
  w.items.push(item)
  if (career) w.levelGift++
  else w.gifts++
  const bonus = career || w.gifts % 3 === 0
  if (bonus) w.spins++
  const message = caseCatalog[id].name + ' · ' + kits[item.id] + ' added to Locker' + (bonus ? ' · +1 bonus spin' : '')
  return { id, item, message }
}
export function claimCase(w: Wallet, level: number, career: boolean, random = Math.random) {
  return awardCase(w, level, career, random)?.message ?? ''
}
export function spinGift(w: Wallet, daily: boolean, random = Math.random) {
  const today = shopDay()
  if (daily ? w.wheelDay >= today : w.spins < 1) return -1
  const pick = Math.floor(random() * prizes.length)
  if (!Number.isSafeInteger(w.credits + prizes[pick])) return -1
  if (daily) w.wheelDay = today
  else w.spins--
  w.credits += prizes[pick]
  return pick
}

type Refresh = (message: string) => void
export function giftsClick(
  id: string,
  w: Wallet,
  level: number,
  refresh: Refresh,
  reveal?: (collection: number, item: Item, message: string) => void,
) {
  if (id === 'gift13Time' || id === 'gift13Level') {
    const award = awardCase(w, level, id === 'gift13Level')
    if (award && reveal) reveal(award.id, award.item, award.message)
    else refresh(award?.message ?? 'Milestone locked.')
  } else if (id === 'gift13Daily' || id === 'gift13Bonus') {
    const i = spinGift(w, id === 'gift13Daily')
    if (i === -1) return
    landing.set(w, i)
    refresh('')
  }
}

export function gifts(w: Wallet, level: number, _refresh: Refresh) {
  const spin = landing.get(w)
  landing.delete(w)
  const control = (name: string, label: string, locked: boolean) =>
    `<button class="blueBtn" id="gift13${name}" ${locked ? 'disabled' : ''}>${label}</button>`
  const card = (career: boolean) => {
    const n = career ? w.levelGift : w.gifts
    if (career && n >= 10)
      return '<article><small>LEVEL GIFTS</small><strong>All 10 cases claimed</strong><p>Prestige to begin again.</p></article>'
    const goal = career ? 10 * (n + 1) : giftTime(n)
    const count = career ? level : Math.floor(w.playSeconds / 60)
    const id = caseId(n),
      c = caseCatalog[id]
    return `<article style="--tint:${c.color}"><small>${career ? 'LEVEL ' + goal : goal + ' MIN ACTIVE PLAY'}</small>
   <div class="giftCrate">${crate(id, c.color)}</div>
   <strong>${c.name}</strong>
   <progress value="${Math.min(count, goal)}" max="${goal}"></progress>
   <small>${count} / ${goal} ${career ? 'levels' : 'minutes'} · $${c.price} value</small>
   ${control(career ? 'Level' : 'Time', count >= goal ? 'Open free case' : 'Locked', count < goal)}</article>`
  }
  return `<div class="giftDesk">
 <section>
 <small>DAILY WHEEL</small>
 <div class="giftDial"><div class="giftSpin ${spin === undefined ? '' : 'turn'}" style="--landing:${1800 - (spin ?? 0) * 45}deg">${prizes.map((v, i) => `<span style="transform:rotate(${45 * i}deg)">$${v}</span>`).join('')}</div><b>$</b></div>
 <strong role="status" class="${spin === undefined ? '' : 'revealGift'}">${spin === undefined ? '8 equal chances' : 'Won $' + prizes[spin]}</strong>
 <div>${control('Daily', w.wheelDay >= shopDay() ? 'Used today' : 'Free spin', w.wheelDay >= shopDay())} ${control('Bonus', 'Bonus × ' + w.spins, !w.spins)}</div>
 <small>Daily reset at 7 PM Eastern</small></section>
 <section><small>PLAY REWARDS</small><div class="giftCards">${card(false)}${card(true)}</div><p>Get a bonus spin with every third playtime case and each level case. Free cases open straight into your Locker.</p></section></div>`
}
