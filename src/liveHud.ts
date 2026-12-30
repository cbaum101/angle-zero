import type { Match } from './sim'
import './liveHud.css'

// HUD presentation follows the simulation. Nothing here changes the game clock,
// creates a separate frame loop, or animates the aiming reticle.
const node = (id: string) => document.getElementById(id)!
const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
const hp = node('hp'),
  weapon = node('weapon'),
  meter = node('magLevel')
const held = node('heldName'),
  speed = node('speedBar'),
  clock = node('clock')
const active = new WeakMap<Element, Animation>()
function pulse(el: HTMLElement, keyframes: Keyframe[], duration: number) {
  if (motion.matches || !el.animate) return
  active.get(el)?.cancel()
  active.set(el, el.animate(keyframes, { duration, easing: 'cubic-bezier(.2,.75,.3,1)' }))
}
const bump = [{ scale: '1.18' }, { scale: '1' }]
const rise = [
  { translate: '0 .45em', opacity: 0.35 },
  { translate: '0 0', opacity: 1 },
]
const shot = [{ translate: '0 -6%' }, { translate: '0 0' }]
let current: Match | undefined
let life = -1,
  own = -1,
  rival = -1,
  kills = -1,
  cash = -1,
  shots = -1
let lastAmmo = -1,
  load = -1,
  lastSlot = -1,
  lastWeapon = '',
  stage = -1,
  pace = -1
let wave = -1,
  danger = false,
  shielded = false

export function liveHud(m: Match) {
  const fresh = current !== m
  current = m
  const p = m.player
  if (m.hop) {
    if (fresh || stage !== m.hop.level) {
      stage = m.hop.level
      pulse(node('runName'), rise, 300)
    }
    const percent = Math.min(100, Math.round((p.speed * 100) / 12))
    if (fresh || pace !== percent) {
      pace = percent
      speed.style.transform = 'scaleX(' + pace / 100 + ')'
    }
    return
  }
  const h = m.horde
  if (fresh || life !== p.hp) {
    const critical = p.hp > 0 && p.hp <= (h?.maxHp ?? 100) * 0.25
    hp.classList.toggle('critical', critical)
    node('healthLabel').textContent = critical ? 'Critical' : 'Health'
    if (!fresh)
      pulse(
        node('life'),
        [
          { color: p.hp < life ? '#ff7359' : '#74ffd1', scale: '1.14' },
          { color: '#fff', scale: '1' },
        ],
        280,
      )
    life = p.hp
  }
  const guarded = p.shield > 0
  if (fresh || shielded !== guarded) {
    hp.classList.toggle('protected', guarded)
    shielded = guarded
  }
  const slot = m.slot,
    knife = slot === 2
  const name = knife ? 'Melee' : slot ? m.pistolLabel : m.primaryLabel
  const swapped = fresh || slot !== lastSlot || lastWeapon !== name
  if (swapped) {
    lastSlot = slot
    lastWeapon = name
    weapon.classList.toggle('melee', knife)
    pulse(weapon, rise, 185)
  }
  const ammo = m.ammo[slot]
  const progress = m.reload > 0 ? Math.round(m.reload * 100) : -1
  if (swapped || lastAmmo !== ammo || load !== progress) {
    if (swapped || progress >= 0 !== load >= 0) {
      held.textContent = progress >= 0 ? 'Reloading' : name
      weapon.classList.toggle('loading', progress >= 0)
    }
    const mag = knife ? 1 : m.spec(slot).mag
    const ratio = knife ? 1 : ammo / mag
    weapon.classList.toggle('low', ratio <= 0.2 && progress < 0)
    meter.style.transform = 'scaleX(' + (progress < 0 ? ratio : progress / 100) + ')'
    load = progress
    lastAmmo = ammo
  }
  if (!fresh && shots !== m.shots && !knife) pulse(node('ammo'), shot, 90)
  shots = m.shots
  if (fresh || kills !== p.kills) {
    if (!fresh && kills < p.kills) pulse(node('reward'), bump, 220)
    kills = p.kills
  }
  // The score labels are written by hud() in the same frame. Observe only
  // actual changes so simultaneous bot kills never retrigger the whole HUD.
  let a = p.kills,
    b = 0
  if (m.objective) {
    a = m.objective.score[m.side]
    b = m.objective.score[1 - m.side]
  } else if (h) {
    b = h.left
  } else if (m.mode === 3) {
    a = 0
    for (const actor of m.actors) {
      if (actor.side === m.side) a += actor.kills
      else b += actor.kills
    }
  } else {
    for (const actor of m.actors) if (actor.id && actor.kills > b) b = actor.kills
  }
  if (!fresh && a !== own) pulse(node('aScore'), bump, 220)
  if (!fresh && b !== rival) pulse(node('bScore'), bump, 220)
  own = a
  rival = b
  const urgent = !h && m.mode !== 2 && m.clock > 0 && m.clock <= 10
  if (fresh || urgent !== danger) {
    danger = urgent
    clock.classList.toggle('urgent', danger)
  }
  if (h) {
    if (!fresh && wave !== h.wave) pulse(clock, bump, 340)
    if (!fresh && cash !== h.cash) pulse(node('cash'), shot, 150)
    wave = h.wave
    cash = h.cash
  }
}

const marker = node('hit')
const readout = node('impactReadout')
export function impactHud(m: Match, enabled: boolean) {
  const visible = enabled && m.player.hp > 0
  const opacity = visible ? Math.min(1, m.marker * 13) : 0
  if (opacity && marker.dataset.impact !== m.impactKind) marker.dataset.impact = m.impactKind
  const alpha = String(opacity)
  if (marker.style.opacity !== alpha) marker.style.opacity = alpha
  // Show exact health loss only in local target practice. No enemy health information in duels.
  const show = visible && m.mode === 2 && m.impactDamage > 0 && m.elapsed - m.impactTime < 0.55
  if (readout.hidden === show) readout.hidden = !show
  if (!show) return
  const text = (m.impactKind.startsWith('head') ? 'Head  ' : 'Hit  ') + m.impactDamage
  if (readout.textContent !== text) readout.textContent = text
}
