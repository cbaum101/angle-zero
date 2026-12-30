import { addMatch, emptyStats, readStats } from './stats.ts'
import { unlimited } from './cash.ts'
import { tier, settle, xpRate } from './progress.ts'
import type { Match } from './sim.ts'

export const wear = ['Mintline', 'Light Trace', 'Roadworn', 'Fractured']
export const kits = [
  'Ember Relay',
  'Polar Static',
  'Pink Noise',
  'Solar Rift',
  'Blood Circuit',
  'Night Tide',
  'Ash Torque',
  'Zero Kelvin',
  'Fuchsia Drift',
  'Ion Quarry',
  'Red Shift',
  'Gilt Abyss',
  // 12–23 map to three knife shapes, four finishes per shape.
  'Prism Spear',
  'Ember Lance',
  'Jade Lance',
  'Arctic Spire',
  'Prism Talon',
  'Crimson Hook',
  'Viridian Fang',
  'Blue Crescent',
  'Photon Wing',
  'Solar Wing',
  'Jade Moth',
  'Twilight Wing',
  // Append only. Saved profiles and crafts refer to the existing IDs.
  'Ion Cascade', 'Solar Flare', 'Phase Shift', 'Reactor Bloom',
  'Ice Circuit', 'Solar Rush', 'Orchid Volt', 'Acid Sprint',
]
export const packs = ['Afterburn', 'Slipstream', 'Eclipse']
export const colors = ['#ff7333', '#8de6ff', '#f941ab', '#ffda38', '#ff4248', '#ad94ff']
// Shared by previews and the actual rolls. Percentages are per collection slot.
export const dropOdds = [40, 40, 15, 5] as const
export const wearOdds = [10, 25, 40, 25] as const
export const pools = [
  [0, 3, 6, 9],
  [1, 2, 7, 8],
  [4, 5, 10, 11],
]
export type Drop = { id: number; odds: number; exclusive?: boolean; souvenir?: boolean }
export type Collection = { name: string; group: string; color: string; price: number; bonus?: number; drops: Drop[] }
export const caseCatalog: Collection[] = [
  ...packs.map((name, i) => ({
    name,
    group: 'Classic',
    color: ['#ff8130', '#54c6ff', '#b488ff'][i],
    price: 60,
    drops: pools[i].map((id, j) => ({ id, odds: dropOdds[j] })),
  })),
  {
    name: 'Split Current',
    group: 'Featured',
    color: '#eb6fab',
    price: 20,
    drops: [
      { id: 2, odds: 50 },
      { id: 3, odds: 50 },
    ],
  },
  {
    name: 'Icebreak',
    group: 'Featured',
    color: '#3fc4ea',
    price: 75,
    drops: [
      { id: 1, odds: 55 },
      { id: 5, odds: 25 },
      { id: 7, odds: 15 },
      { id: 15, odds: 5 },
    ],
  },
  {
    name: 'Golden Zenith',
    group: 'Elite',
    color: '#ffcc42',
    price: 180,
    drops: [
      { id: 3, odds: 35 },
      { id: 9, odds: 25 },
      { id: 11, odds: 15 },
      { id: 12, odds: 20 },
      { id: 20, odds: 5 },
    ],
  },
  {
    name: 'Verdant Coil',
    group: 'Elite',
    color: '#49de90',
    price: 200,
    drops: [
      { id: 6, odds: 42 },
      { id: 9, odds: 28 },
      { id: 14, odds: 16 },
      { id: 18, odds: 10 },
      { id: 22, odds: 4 },
    ],
  },
  {
    name: 'Inferno Crest',
    group: 'Elite',
    color: '#ff5241',
    price: 230,
    drops: [
      { id: 4, odds: 30 },
      { id: 10, odds: 30 },
      { id: 13, odds: 20 },
      { id: 17, odds: 15 },
      { id: 21, odds: 5 },
    ],
  },
  {
    name: 'Aurora Crown',
    group: 'High Rollers',
    color: '#6bece6',
    price: 400,
    drops: [
      { id: 7, odds: 42, souvenir: true },
      { id: 8, odds: 30, souvenir: true },
      { id: 19, odds: 18, souvenir: true },
      { id: 20, odds: 10, souvenir: true },
    ],
  },
  {
    name: 'Astral Vault',
    group: 'High Rollers',
    color: '#d894ff',
    price: 550,
    drops: [
      { id: 5, odds: 25, souvenir: true },
      { id: 11, odds: 30, souvenir: true },
      { id: 16, odds: 25, souvenir: true },
      { id: 21, odds: 19, souvenir: true },
      { id: 23, odds: 1, souvenir: true, exclusive: true },
    ],
  },
  {
    name: 'Endless', group: 'Featured', color: '#45e5b4', price: 0, bonus: 1,
    drops: [
      { id: 0, odds: 50 },
      { id: 1, odds: 34 },
      { id: 2, odds: 15.4 },
      { id: 20, odds: 0.6 },
    ],
  },
  {
    name: 'Flux', group: 'Featured', color: '#34dbff', price: 100,
    drops: [
      { id: 24, odds: 30 }, { id: 28, odds: 24 }, { id: 26, odds: 24 }, { id: 30, odds: 18 },
      { id: 19, odds: 4 },
    ],
  },
  {
    name: 'Overdrive', group: 'Featured', color: '#ff6935', price: 100,
    drops: [
      { id: 25, odds: 30 }, { id: 29, odds: 24 }, { id: 27, odds: 24 }, { id: 31, odds: 18 },
      { id: 21, odds: 4 },
    ],
  },
]
const historyLimit = 50
const batches = [1, 2, 3, 4, 5, 10]
export const levelAZ = 50

export const jobs = ['5 eliminations', '3 in one life', '2 headshot kills', '2 crouch kills']
export const goals = [5, 3, 2, 2],
  bounty = [30, 45, 40, 35]
export type Item = { id: number; wear: number; seed: number; souvenir?: boolean; exclusive?: boolean }
export const slotFor = (id: number) =>
  id >= 24 ? (id < 28 ? 'gun' : 'hands') : id >= 12 ? 'blade' : id >= 6 ? 'hands' : 'gun'
export const gunPaint = (id: number) => id >= 24 ? id - 17 : id + 1
export const handPaint = (id: number) => id >= 28 ? id - 19 : id - 3
const accents = ['#3de3ff', '#ff6935', '#ec73ff', '#bbff5a']
export const finishColor = (id: number) => id >= 24 ? accents[(id - 24) % 4] : colors[id % 6]
function rank(item: Item) {
  const slot = slotFor(item.id)
  if (item.exclusive || (item.souvenir && slot === 'blade')) return 4
  if (item.souvenir || slot === 'blade') return 3
  if (slot === 'hands' || item.id >= 24) return 2
  return item.id >= 3 ? 1 : 0
}
export function rarity(item: Item) {
  return ['Common', 'Uncommon', 'Rare', 'Ultra Rare', 'Mythical'][rank(item)]
}
export function sellValue(item: Item) {
  const base = item.exclusive
    ? 2500
    : item.souvenir
      ? slotFor(item.id) === 'blade'
        ? 780
        : slotFor(item.id) === 'hands'
          ? 200
          : 125
      : [12, 30, 72, 320][rank(item)]
  return Math.floor(base * [1, 0.9, 0.78, 0.62][item.wear])
}
export function profileProgress(points: number) {
  let xp = points,
    lv = 1
  while (lv < 100 && xp >= 25 + 5 * lv) {
    xp -= 25 + 5 * lv
    lv++
  }
  return { lv, xp }
}
const clock = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  hourCycle: 'h23',
})
export function shopDay(now = Date.now()) {
  const parts = Object.fromEntries(clock.formatToParts(now).map((p) => [p.type, +p.value]))
  return Date.UTC(parts.year, parts.month - 1, parts.day - (parts.hour < 19 ? 1 : 0)) / 86400000
}
export function offers(day = shopDay()) {
  const ids = [0, 6, 1, 7, 2, 8, 3, 9]
  return [0, 1, 4, 5].map((i) => ids[(day * 2 + i) % 8])
}
export const price = (id: number) => (slotFor(id) === 'hands' ? 140 : 85)
export const makeWallet = () => ({
  stats: emptyStats(),
  credits: 0,
  pin: 0,
  pins: [true, false, false, false, false, false, false],
  cases: 1,
  opened: 0,playSeconds:0,gifts:0,wheelDay:0,spins:0,levelGift:0,
  history: [] as Item[],
  giftDay: -1,
  blade: -1,
  items: [] as Item[],
  gun: -1,
  finishes: {} as Record<string,number>,
  hands: -1,
  day: shopDay(),
  counts: [0, 0, 0, 0],
})
export type Wallet = ReturnType<typeof makeWallet>
function savedItem(item: Item) {
  if (
    !item ||
    !Number.isInteger(item.id) ||
    !kits[item.id] ||
    !Number.isInteger(item.wear) ||
    !wear[item.wear] ||
    !Number.isInteger(item.seed) ||
    item.seed < 0 ||
    item.seed >= 1000
  )
    return
  const copy: Item = { id: item.id, wear: item.wear, seed: item.seed }
  if (item.souvenir === true && caseCatalog.some((c) => c.drops.some((d) => d.id === item.id && d.souvenir)))
    copy.souvenir = true
  if (
    item.exclusive === true &&
    copy.souvenir &&
    caseCatalog.some((c) => c.drops.some((d) => d.id === item.id && d.exclusive))
  )
    copy.exclusive = true
  return copy
}
export function restore(raw: Partial<Wallet> | null): Wallet {
  const w = makeWallet()
  if (!raw) return w
  w.stats = readStats(raw.stats)
  w.playSeconds=Number.isFinite(raw.playSeconds)?Math.max(0,raw.playSeconds!):0
  w.pins = w.pins.map((on, i) => on || raw.pins?.[i] === true)
  if (raw.pin !== undefined && Number.isInteger(raw.pin) && w.pins[raw.pin]) w.pin = raw.pin
  for (const k of ['credits', 'cases', 'day', 'giftDay','gifts','wheelDay','spins','levelGift', 'opened'] as const)
    if (Number.isSafeInteger(raw[k]) && raw[k]! >= 0) w[k] = raw[k]!
  // A damaged save can contain invalid entries before the equipped copy.
  // Remap the original indexes as we compact. Never substitute a different drop.
  const indexes=new Map<number,number>()
  if (Array.isArray(raw.items)) {
    raw.items.forEach((item, original) => {
      const copy = savedItem(item)
      if (!copy) return
      const slot = slotFor(copy.id)
      if (raw[slot] === original) w[slot] = w.items.length
      if(slot==="gun")indexes.set(original,w.items.length)
      w.items.push(copy)
    })
  }
  for(const [k,i] of Object.entries(raw.finishes??{})){
    if(!/^[01]:(rif_m4a1(_s)?|rif_ak47|snip_awp|pist_(223|glock18))$/.test(k))continue
    if(i===-1||i===-2||indexes.has(i))w.finishes[k]=indexes.get(i)??i
  }
  if (Array.isArray(raw.history)) {
    for (const entry of raw.history) {
      const copy = savedItem(entry)
      if (copy) w.history.push(copy)
      if (w.history.length === historyLimit) break
    }
  }
  w.opened = Math.max(w.opened, w.history.length)
  if (raw.gun === -2) w.gun = -2
  w.counts = goals.map((goal, i) => Math.max(0, Math.min(goal, Math.floor(Number(raw.counts?.[i]) || 0))))
  return w
}
export function refresh(w: Wallet, day = shopDay()) {
  if (w.day !== day) {
    w.day = day
    w.counts.fill(0)
  }
}
export function redeem(w: Wallet, id: number, now = Date.now()) {
  if (
    !offers(shopDay(now)).includes(id) ||
    (!unlimited() && w.credits < price(id)) ||
    w.items.some((x) => x.id === id && x.wear === 0)
  )
    return
  if (!unlimited()) w.credits -= price(id)
  const item = { id, wear: 0, seed: Math.floor(Math.random() * 1000) }
  w.items.push(item)
  return item
}
function roll(odds: readonly number[], value: number) {
  let boundary = 0
  return odds.findIndex((weight) => {
    boundary += Math.round(weight * 10)
    return value < boundary / 1000
  })
}

// Validate the entire transaction before debiting the free local wallet.
// Only Classic cases can use tokens. No partial fills or mixed payments.
export function openBatch(
  w: Wallet,
  caseIndex: number,
  count: number,
  useTokens: boolean,
  random = Math.random,
): Item[] {
  if (!Number.isInteger(caseIndex) || !batches.includes(count) || typeof useTokens !== 'boolean') return []
  const entry = caseCatalog[caseIndex]
  if (!entry || (useTokens && entry.group !== 'Classic')) return []
  const currency = useTokens ? 'cases' : 'credits'
  const total = count * (useTokens ? 1 : unlimited() ? 0 : entry.price)
  if (!Number.isSafeInteger(w[currency]) || w[currency] < total || !Number.isSafeInteger(w.opened + count))
    return []
  const odds = entry.drops.map((d) => d.odds)
  const drops: Item[] = []
  for (let i = 0; i < count; i++) {
    const draws = [random(), random(), random()]
    if (!draws.every((v) => Number.isFinite(v) && v >= 0 && v < 1)) return []
    const pick = entry.drops[roll(odds, draws[0])]
    if (!pick) return []
    const item: Item = { id: pick.id, wear: roll(wearOdds, draws[1]), seed: Math.floor(draws[2] * 1000) }
    if (pick.souvenir) item.souvenir = true
    if (pick.exclusive) item.exclusive = true
    drops.push(item)
  }
  const bonus = count * (entry.bonus ?? 0)
  if (!Number.isSafeInteger(w.credits + bonus)) return []
  w[currency] -= total
  w.credits += bonus
  w.opened += count
  w.items.push(...drops)
  w.history = [...drops].reverse().concat(w.history).slice(0, historyLimit)
  return drops
}

export function openCase(w: Wallet, index: number, rng = Math.random): Item | undefined {
  return openBatch(w, index, 1, true, rng)[0]
}

// Indexes refer to the original inventory, including duplicate copies.
export function sellItems(w: Wallet, indices: number[]): number {
  const selected = new Set(indices)
  if (!selected.size || selected.size !== indices.length) return 0
  const equipped = [w.gun, w.hands, w.blade,...Object.values(w.finishes)]
  let amount = 0
  for (const i of selected) {
    if (!Number.isInteger(i) || i < 0 || i >= w.items.length || equipped.includes(i)) return 0
    amount += sellValue(w.items[i])
  }
  if (!Number.isSafeInteger(amount) || amount <= 0 || !Number.isSafeInteger(w.credits + amount)) return 0
  const kept: Item[] = []
  w.items.forEach((item, i) => {
    if (selected.has(i)) return
    const slot = slotFor(item.id)
    if (w[slot] === i) w[slot] = kept.length
    kept.push(item)
  })
  for(const [k,i] of Object.entries(w.finishes))if(i>=0)w.finishes[k]=i-indices.filter(n=>n<i).length
  w.items = kept
  w.credits += amount
  return amount
}

export const giftAZ = (day = shopDay()) => 40 + (day % 4) * 10
export function claimGift(w: Wallet, now = Date.now()): boolean {
  const day = shopDay(now)
  if (w.giftDay >= day || !Number.isSafeInteger(w.cases + 1) || !Number.isSafeInteger(w.credits + giftAZ(day)))
    return false
  w.giftDay = day
  w.cases++
  w.credits += giftAZ(day)
  return true
}

export function payout(
  m: Match,
  p: { points: number; passXP: number; season: number; wallet: Wallet },
  now = Date.now(),
) {
  const w = p.wallet
  const before = tier(p.passXP)
  const startLevel = profileProgress(p.points).lv
  const grant = settle(m, p, now)
  const receipt = { ...grant, ...(grant.xp && xpRate(now) === 2 ? {weekend:true} : {}), credits: 0, cases: 0, bonus: 0, levelBonus: 0 }
  if (!grant.xp) return receipt
  addMatch(w.stats, m, profileProgress(p.points).lv)
  // Only the two launch arenas award map pins. Other indices are reserved
  // for the 5v5 victory reward and code-only pins.
  if (m.map === 0 || m.map === 1) w.pins[1 + m.map] = true
  if (m.mode === 3 && m.victory) w.pins[3] = true
  refresh(w, shopDay(now))
  const stats = [m.player.kills, m.bestStreak, m.headKills, m.crouchKills]
  for (let i = 0; i < 4; i++) {
    const count = w.counts[i]
    w.counts[i] = Math.min(goals[i], i === 1 ? Math.max(count, stats[i]) : count + stats[i])
    if (count < goals[i] && w.counts[i] === goals[i]) receipt.bonus += bounty[i]
  }
  receipt.cases = 1
  receipt.levelBonus = (profileProgress(p.points).lv - startLevel) * levelAZ
  receipt.credits = grant.xp * 2 + receipt.bonus + receipt.levelBonus
  for (let level = before + 1; level <= tier(p.passXP); level++) {
    if (level === 100) w.items.push({ id: 11, wear: 0, seed: 777 })
    else if (level % 5 === 0) receipt.cases++
    else receipt.credits += 25
  }
  w.credits += receipt.credits
  w.cases += receipt.cases
  return receipt
}

export function claimPin(w: Wallet, code: string) {
  const id = ['FIRSTLIGHT', 'RELAY03', 'NEEGY'].indexOf(code.trim().toUpperCase()) + 4
  if (id < 4) return 'Unknown code'
  if (w.pins[id]) return 'Already redeemed'
  w.pins[id] = true
  return 'Unlocked'
}
