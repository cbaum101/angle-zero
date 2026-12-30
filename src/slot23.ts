import { loot } from './caseArt'
import { kits, wear, rarity, type Item } from './vault'
import './slot23.css'

const delay = 780
const hold = 1650
const stop = (row: number) => 2730 + row * 170
export const revealTime = (count: number) => delay + stop(count - 1) + hold

// Each row represents one item already in the locker. No wallet mutations or
// reward decisions here. Even the pattern stripe angle derives from the seed.
export function slotBank(prizes: Item[], filler: () => Item, colors: Record<string, string>) {
  const count = prizes.length
  function row(item: Item, i: number) {
    const reels = ['wear', 'item', 'seed'].map((key, column) => {
      const duration = stop(i) - [900, 0, 470][column]
      const stopIndex = 10 + column
      const cells = Array.from({ length: stopIndex + 2 }, (_, j) => {
        const winner = j === stopIndex
        const visual = winner ? item : filler()
        const value = [visual.wear, visual.id, visual.seed][column]
        const tone = colors[rarity(visual)]
        let symbol = ''
        if (column === 1)
          symbol = '<div class="itemArt">' + loot(value) + '</div><strong>' + kits[value] + '</strong>'
        else if (column === 0)
          symbol =
            '<div class="condition23">' +
            [0, 1, 2, 3].map((n) => '<i class="' + (n < 4 - value ? 'on' : '') + '"></i>').join('') +
            '</div><strong>' +
            wear[value] +
            '</strong>'
        else
          symbol =
            '<div class="pattern23" style="--angle:' +
            ((value % 160) + 10) +
            'deg"></div><strong>#' +
            String(value).padStart(3, '0') +
            '</strong>'
        return `<div class="symbol23" style="--ink:${tone}" ${winner ? 'data-stop' : ''} data-${key}="${value}">${symbol}</div>`
      })
      return `<div class="slot23Reel"><div class="band23" style="--duration:${duration}ms;--target:${-(stopIndex + 0.5) * 100}%">${cells.join('')}</div></div>`
    })
    return `<div class="slot23Row" style="--winner:${colors[rarity(item)]}">${reels.join('')}<div class="payline23"></div></div>`
  }
  const bank = (from: number, to: number) =>
    `<div class="slot23Bank" style="--rows:${to - from}"><div class="titles23"><span>Wear</span><span>Finish</span><span>Pattern</span></div>${prizes
      .slice(from, to)
      .map((it, i) => row(it, from + i))
      .join('')}</div>`
  return `<div class="slot23Machine ${count > 1 ? 'multi23' : ''} ${count > 3 ? 'dense23' : ''} ${count > 5 ? 'twin23' : ''}" style="--delay:${delay}ms">${bank(0, Math.min(5, count))}${count > 5 ? bank(5, count) : ''}</div>`
}
export function startSlots(root: HTMLElement) {
  // The middle (finish) reel lands last. Event listeners die with the
  // replaced page on Skip, Esc or navigation. No per-frame DOM work.
  root.querySelectorAll('.slot23Row').forEach((row) => {
    const middle = row.querySelector('.slot23Reel:nth-child(2) .band23')!
    middle.addEventListener('animationend', () => row.classList.add('landed'), { once: true })
  })
}
