import { loot } from './caseArt'
import { kits, rarity, type Item, type Drop } from './vault'
import './slot23.css'

const delay = 820
const hold = 1600
const duration = (row: number) => 4550 + row * 135
export const revealTime = (count: number) => delay + duration(count - 1) + hold

// Previews never touch the wallet. The only card at the marker is the item
// already awarded by openBatch. Percentages track card widths even during resize.
export function slotBank(
  prizes: Item[],
  pool: Drop[],
  colors: Record<string, string>,
  kind: (id: number) => string,
  phases: number[],
) {
  const count = prizes.length
  const cards = new Map(
    pool.map((d) => {
      const grade = rarity({ ...d, wear: 0, seed: 0 })
      const type = (d.exclusive ? 'Exclusive · ' : d.souvenir ? 'Souvenir · ' : '') + kind(d.id)
      const contents = `<div class="itemArt">${loot(d.id)}</div><div class="label23"><small>${type}</small><strong>${kits[d.id]}</strong></div>`
      return [d.id, { ink: colors[grade], contents }]
    }),
  )
  function preview(phase: number) {
    let roll = phase * 100
    return (pool.find((d) => (roll -= d.odds) < 0) ?? pool[pool.length - 1]).id
  }
  function row(prize: Item, i: number) {
    const stop = 32 + (i % 3)
    // Space previews across the weighted pool to avoid long runs of identical art.
    // The random starting phase is independent of the actual prize.
    const phase = phases[i]
    const cells = Array.from({ length: stop + 6 }, (_, j) => {
      const id = j === stop ? prize.id : preview((phase + j * 0.38196601125) % 1)
      const card = cards.get(id)!
      return `<div class="symbol23" data-item="${id}" ${j === stop ? 'data-stop' : ''} style="--ink:${card.ink}">${card.contents}</div>`
    })
    return `<div class="slot23Row">
      <div class="band23" style="--duration:${duration(i)}ms;--target:${-(stop + 0.5) * 100}%">${cells.join('')}</div>
      <div class="payline23"></div></div>`
  }
  const bank = (from: number, to: number) =>
    `<div class="slot23Bank" style="--rows:${to - from}">${prizes
      .slice(from, to)
      .map((it, i) => row(it, from + i))
      .join('')}</div>`
  return `<div class="slot23Machine ${count > 1 ? 'multi23' : ''} ${count > 3 ? 'dense23' : ''} ${count > 5 ? 'twin23' : ''}" style="--delay:${delay}ms">${bank(0, Math.min(5, count))}${count > 5 ? bank(5, count) : ''}</div>`
}

export function startSlots(root: HTMLElement) {
  root.querySelectorAll('.slot23Row').forEach((row) => {
    row
      .querySelector('.band23')!
      .addEventListener('animationend', () => row.classList.add('landed'), { once: true })
  })
}
