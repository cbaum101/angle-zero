import './upgrade23.css'

// The pointer and CSS conic gradient both measure clockwise from twelve.
// This view never draws a random number or changes inventory.
type Roll = { won: boolean; roll: number; odds: number }

const number = (n: number) => (Math.floor(n * 10000) / 100).toFixed(2)
export function upgradeDial(zone: number, odds: number, landed?: Roll) {
  const text = landed ? (landed.won ? 'Won ' : 'Miss ') + number(landed.roll) : 'Ready'
  const result = landed ? 'data-result="' + (landed.won ? 'won' : 'miss') + '"' : ''
  return `<div id="dial" ${result} style="--start:${zone * 360}deg;--odds:${odds * 360}deg">
    <i aria-hidden="true" style="transform:rotate(${(landed?.roll ?? 0) * 360}deg)"></i>
    <b><small>Win chance</small><span>${(odds * 100).toFixed(2)}%</span>
    <output aria-live="off">${text}</output></b>
  </div>`
}

export function spinUpgrade(
  dial: HTMLElement,
  zone: number,
  result: Roll,
  frame: (id: number) => void,
  complete: () => void,
) {
  const pointer = dial.querySelector('i')!
  const output = dial.querySelector('output')!
  const start = performance.now()
  dial.classList.add('spinning')
  function tick(now: number) {
    const t = Math.max(0, (now - start) / 3250)
    if (t >= 1) return complete()
    // Brief acceleration then a long coast into the exact committed angle.
    // Both segments have equal velocity at the splice.
    const launch = 0.105
    const split = (3 * launch) / (2 + launch)
    const eased = t < launch ? split * (t / launch) ** 2 : 1 - (1 - split) * ((1 - t) / (1 - launch)) ** 3
    const turns = (4 + result.roll) * eased
    const value = turns % 1
    pointer.style.transform = 'rotate(' + turns * 360 + 'deg)'
    dial.classList.toggle('inZone', (value - zone + 1) % 1 < result.odds)
    const text = 'Roll ' + number(value)
    if (output.textContent !== text) output.textContent = text
    frame(requestAnimationFrame(tick))
  }
  tick(start)
}
