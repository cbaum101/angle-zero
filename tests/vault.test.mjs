const weekday = Date.parse('2026-12-30T16:00:00Z')
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Match } from '../src/sim.ts'
import {
  makeWallet,
  shopDay,
  redeem,
  offers,
  openCase,
  restore,
  payout,
  price,
  refresh,
  claimPin,
  dropOdds,
  wearOdds,
  pools,
  caseCatalog,
  openBatch,
  sellItems,
  sellValue,
  rarity,
  claimGift,
  giftAZ,
  profileProgress,
  levelAZ,
  kits,
  slotFor, gunPaint, handPaint,
} from '../src/vault.ts'

test('Eastern rotation follows DST and replaces all four offers at 19:00', () => {
  for (const boundary of [
    '2026-12-27T00:00:00Z',
    '2026-06-26T23:00:00Z',
    '2026-03-08T23:00:00Z',
    '2026-11-02T00:00:00Z',
  ]) {
    const t = Date.parse(boundary)
    const day = shopDay(t)
    assert.equal(shopDay(t - 1), day - 1)
    assert.ok(offers(day).every((id) => !offers(day - 1).includes(id)))
  }
})
test('eligible XP, headshot, crouch and streak challenges pay once, refresh keeps earnings', () => {
  const w = makeWallet(),
    p = { points: 2, passXP: 390, season: weekday - 1, wallet: w }
  const m = new Match(0, 1, false, false)
  for (let i = 0; i < 5; i++) {
    m.player.spawn({ x: 0, z: 9 })
    const enemy = m.actors[1]
    enemy.spawn({ x: 0, z: 8 })
    enemy.shield = 0
    m.player.eye = enemy.eye = 1.02
    m.recoil = m.kickX = 0
    m.shoot(m.player)
  }
  assert.deepEqual([m.player.kills, m.headKills, m.crouchKills, m.bestStreak], [5, 5, 5, 5])
  assert.equal(payout(m, p, weekday).credits, 0)
  m.finish()
  const r = payout(m, p, weekday)
  assert.equal(r.bonus, 150)
  assert.equal(r.xp, 20)
  assert.equal(r.credits, 215)
  assert.equal(w.cases, 3)
  assert.equal(payout(m, p, weekday).credits, 0)
  const next = new Match(0, 1, false, false)
  next.player.kills = 8
  next.finish()
  assert.equal(payout(next, p, weekday).bonus, 0)
  refresh(w, w.day + 1)
  assert.deepEqual(w.counts, [0, 0, 0, 0])
  assert.ok(w.credits > 215)
})
test('spending and opening are bounded, seeds and grades persist', () => {
  const w = makeWallet()
  const id = offers()[0]
  assert.equal(redeem(w, id), undefined)
  w.credits = 300
  assert.equal(redeem(w, id).id, id)
  assert.equal(redeem(w, id), undefined)
  assert.equal(w.credits, 300 - price(id))
  assert.equal(openCase(w, 22), undefined)
  assert.deepEqual(
    openCase(w, 2, () => 0.999),
    { id: 11, wear: 3, seed: 999 },
  )
  assert.equal(openCase(w, 1), undefined)
  w.hands = 1
  assert.deepEqual(restore(JSON.parse(JSON.stringify(w))), w)
  for (let i = 0; i < 3; i++) {
    const ids = new Set(),
      grades = new Set()
    for (let j = 0; j < 100; j++) {
      w.cases = 1
      const item = openCase(w, i, () => j / 100)
      ids.add(item.id)
      grades.add(item.wear)
    }
    assert.equal(ids.size, 4)
    assert.equal(grades.size, 4)
  }
})
test('final free pass reward persists at cap, no double grant', () => {
  const profile = { points: 0, passXP: 9995, season: weekday, wallet: makeWallet() }
  for (let i = 0; i < 2; i++) {
    const m = new Match(1, 2, false, true)
    m.finish()
    payout(m, profile, weekday)
  }
  assert.equal(profile.passXP, 10000)
  assert.deepEqual(profile.wallet.items, [{ id: 11, wear: 0, seed: 777 }])
})

test('local pin codes are idempotent, earned pins and equipment survive reload', () => {
  const profile = { points: 0, passXP: 0, season: weekday, wallet: makeWallet() }
  const w = profile.wallet
  assert.equal(claimPin(w, ' firstlight '), 'Unlocked')
  assert.equal(claimPin(w, 'FIRSTLIGHT'), 'Already redeemed')
  assert.equal(claimPin(w, 'ANGLE'), 'Unknown code')
  assert.equal(claimPin(w, 'relay03'), 'Unlocked')
  w.pin = 4
  const m = new Match(3, 2, false, false)
  m.player.kills = 100
  m.finish()
  payout(m, profile, weekday)
  assert.deepEqual(restore(JSON.parse(JSON.stringify(w))).pins, [true, true, false, true, true, true, false])
  assert.equal(restore(w).pin, 4)
})

test('All collections match displayed drop and independent condition odds at exact boundaries', () => {
  const ticks = 100
  for (const [index, pool] of pools.entries()) {
    const w = makeWallet()
    w.cases = ticks * ticks
    const count = pool.map(() => wearOdds.map(() => 0))
    for (let r = 0; r < ticks; r++) {
      for (let v = 0; v < ticks; v++) {
        const draws = [r / ticks, v / ticks, 0.9999999]
        const item = openCase(w, index, () => draws.shift())
        assert.equal(item.seed, 999)
        count[pool.indexOf(item.id)][item.wear]++
      }
    }
    assert.deepEqual(
      count,
      dropOdds.map((chance) => wearOdds.map((condition) => chance * condition)),
    )
    assert.equal(w.cases, 0)
    assert.equal(w.items.length, ticks * ticks)
  }
})

test('Invalid case ids and out-of-range rolls cannot consume a token or create an item', () => {
  const w = makeWallet()
  for (const id of [NaN, -1, 0.1, pools.length, '0', 'map', 'constructor'])
    assert.equal(openCase(w, id), undefined)
  for (const value of [-1, 1, NaN, Infinity]) {
    for (let i = 0; i < 3; i++) {
      const draws = [0.2, 0.8, 0.5]
      draws[i] = value
      assert.equal(
        openCase(w, 0, () => draws.shift()),
        undefined,
      )
    }
  }
  assert.equal(w.cases, 1)
  assert.deepEqual(w.items, [])
})

test('A corrupt locker record cannot silently change the equipped duplicate after restore', () => {
  const a = { id: 1, wear: 0, seed: 70 }
  const b = { id: 1, wear: 0, seed: 71 }
  const glove = { id: 10, wear: 2, seed: 5 }
  const broken = { id: 1, wear: 0, seed: 1000 }
  const raw = { items: [broken, a, b, glove], gun: 1, hands: 3 }
  const w = restore(raw)
  assert.deepEqual(w.items, [a, b, glove])
  assert.deepEqual(w.items[w.gun], a)
  assert.deepEqual(w.items[w.hands], glove)
  assert.equal(restore({ ...raw, gun: 0 }).gun, -1)
  assert.equal(restore({ ...raw, gun: 3 }).gun, -1)
  assert.equal(restore({ ...raw, gun: -2 }).gun, -2)
})

test('Every advertised case returns its exact probabilities and every finish is reachable', () => {
  const seen = new Set()
  assert.equal(caseCatalog.length, 13)
  const collections = new Set()
  for (const [index, c] of caseCatalog.entries()) {
    collections.add(c.name)
    const w = makeWallet()
    if (!c.price) {
      const counts = c.drops.map(() => 0)
      for(let i=0;i<1000;i++){
        const [item]=openBatch(w,index,1,false,()=>i/1000)
        counts[c.drops.findIndex(d=>d.id===item.id)]++
      }
      assert.deepEqual(counts,[500,340,154,6])
      assert.equal(w.credits,1000)
      assert.equal(w.items.length,1000)
      assert.equal(w.cases,1)
      assert.deepEqual(openBatch(w,index,1,true),[])
      w.credits=Number.MAX_SAFE_INTEGER
      assert.deepEqual(openBatch(w,index,1,false),[])
      assert.equal(w.items.length,1000)
      continue
    }
    w.credits = c.price * 100
    const counts = c.drops.map(() => 0)
    let expected = 0
    for (let point = 0; point < 100; point++) {
      const draws = [point / 100, 0.1, 0.589]
      const [item] = openBatch(w, index, 1, false, () => draws.shift())
      assert.equal(item.wear, 1)
      assert.equal(item.seed, 589)
      const slot = c.drops.findIndex(
        (d) => d.id === item.id && d.souvenir === item.souvenir && d.exclusive === item.exclusive,
      )
      assert.ok(slot >= 0)
      seen.add(item.id)
      counts[slot]++
      for (const [wear, chance] of wearOdds.entries()) expected += (sellValue({ ...item, wear }) * chance) / 10000
    }
    assert.deepEqual(
      counts,
      c.drops.map((d) => d.odds),
    )
    assert.ok(expected < c.price, c.name + ' mean sell value ' + expected)
    assert.equal(w.credits, 0)
    assert.equal(w.cases, 1)
    assert.equal(w.opened, 100)
    assert.deepEqual(w.history, w.items.slice(-50).reverse())
    assert.deepEqual(restore(JSON.parse(JSON.stringify(w))), w)
  }
  assert.equal(collections.size, caseCatalog.length)
  assert.deepEqual(
    [...seen].sort((a, b) => a - b),
    kits.map((_, i) => i),
  )
})
test('Token and AZ batch counts commit in full or leave the wallet untouched', () => {
  const w = makeWallet()
  w.cases = 25
  const before = structuredClone(w)
  for (const count of [-1, 0, 1.5, 6, 7, 8, 9, 11, '1', NaN, Infinity])
    assert.deepEqual(openBatch(w, 0, count, true), [])
  for (const index of [3, 4, 5, 6, 7, 8, 9]) assert.deepEqual(openBatch(w, index, 1, true), [])
  assert.deepEqual(openBatch(w, 0, 1, false), [])
  let step = 0
  assert.deepEqual(
    openBatch(w, 0, 10, true, () => (++step === 30 ? 1 : 0.95)),
    [],
  )
  assert.deepEqual(w, before)
  for (const n of [1, 2, 3, 4, 5, 10]) assert.equal(openBatch(w, 0, n, true).length, n)
  assert.equal(w.cases, 0)
  assert.equal(w.opened, 25)
  assert.deepEqual(openBatch(w, 0, 1, true), [])
  w.credits = caseCatalog[8].price * 10 - 1
  assert.equal(openBatch(w, 8, 10, false).length, 0)
  assert.equal(w.opened, 25)
  w.credits++
  assert.equal(openBatch(w, 8, 10, false).length, 10)
  assert.equal(w.credits, 0)
  assert.equal(w.items.length, 35)
})
test('Exclusive souvenir, rarity and history survive sale and serialization', () => {
  const w = makeWallet()
  w.credits = caseCatalog[9].price * 2
  const draws = [0.989999, 0.12, 0.1, 0.99, 0.98, 0.98]
  const [ordinary, exclusive] = openBatch(w, 9, 2, false, () => draws.shift())
  assert.equal(ordinary.exclusive, undefined)
  assert.deepEqual(exclusive, { id: 23, wear: 3, seed: 980, souvenir: true, exclusive: true })
  assert.equal(rarity(exclusive), 'Mythical')
  assert.ok(sellValue(exclusive) > sellValue(ordinary))
  assert.equal(sellItems(w, [1]), sellValue(exclusive))
  assert.deepEqual(w.items, [ordinary])
  assert.deepEqual(restore(w).history, [exclusive, ordinary])
  assert.equal(sellItems(w, [1]), 0)
  assert.equal(w.credits, sellValue(exclusive))
})
test('Sales protect equipped copies and reindex the exact remaining firearm, gloves and knife', () => {
  const w = makeWallet()
  w.items = [0, 1, 1, 2, 6, 7, 21, 21].map((id, seed) => ({ id, seed, wear: 1 }))
  w.gun = 2
  w.hands = 5
  w.blade = 7
  const before = structuredClone(w)
  for (const invalid of [[], [0, 0], [0, 0.5], [NaN], [0, 8], [2], [5], [7], [6, 7], [0, -1]]) {
    assert.equal(sellItems(w, invalid), 0)
    assert.deepEqual(w, before)
  }
  const selected = [6, 1, 4, 0]
  const earned = selected.reduce((sum, index) => sum + sellValue(w.items[index]), 0)
  assert.equal(sellItems(w, selected), earned)
  assert.equal(w.credits, earned)
  assert.deepEqual(
    w.items.map((i) => i.seed),
    [2, 3, 5, 7],
  )
  assert.deepEqual([w.gun, w.hands, w.blade], [0, 2, 3])
  assert.deepEqual(restore(w), w)
  const damaged = { ...before, items: before.items.map((x, i) => (i === 0 ? null : x)) }
  assert.equal(restore(damaged).blade, 6)
})
test('An AZ store redemption followed by sale always costs credits', () => {
  const day = Date.parse('2026-12-12T23:00:00Z')
  for (const now of [day, day + 86400000]) {
    for (const id of offers(shopDay(now))) {
      const w = makeWallet()
      w.credits = price(id)
      const item = redeem(w, id, now)
      assert.equal(sellItems(w, [0]), sellValue(item))
      assert.ok(w.credits > 0 && w.credits < price(id))
      assert.equal(redeem(w, id, now), undefined)
    }
  }
})
test('One gift per Eastern rotation survives reload and clocks going backwards', () => {
  const w = makeWallet()
  const reset = Date.parse('2026-03-08T23:00:00Z')
  assert.ok(claimGift(w, reset - 1))
  const loaded = restore(JSON.parse(JSON.stringify(w)))
  assert.equal(claimGift(loaded, reset - 1), false)
  assert.ok(claimGift(loaded, reset))
  assert.equal(claimGift(loaded, reset - 1), false)
  assert.equal(loaded.cases, 3)
  assert.equal(loaded.credits, giftAZ(shopDay(reset - 1)) + giftAZ(shopDay(reset)))
})
test('Profile level AZ pays for each crossing once and stops at 100', () => {
  const p = { points: 29, wallet: makeWallet(), passXP: 0, season: weekday }
  assert.deepEqual(profileProgress(p.points), { lv: 1, xp: 29 })
  const m = new Match(3, 1, false, false)
  m.player.kills = 50
  m.finish()
  const r = payout(m, p, weekday)
  assert.equal(profileProgress(p.points).lv, 3)
  assert.equal(r.levelBonus, 2 * levelAZ)
  assert.equal(r.credits, r.levelBonus + r.bonus + 2 * r.xp + 25 * 3)
  assert.equal(payout(m, p, weekday).levelBonus, 0)
  p.points = 999999
  const next = new Match(3, 1, false, false)
  next.finish()
  assert.equal(profileProgress(p.points).lv, 100)
  assert.equal(payout(next, p, weekday).levelBonus, 0)
})

test('secret gold pin upgrades six-pin saves without changing equipment or awarding twice', () => {
  const w = restore({ ...makeWallet(), pin: 5, pins: [true, false, false, false, false, true] })
  assert.equal(w.pin, 5)
  assert.equal(w.pins[6], false)
  assert.equal(claimPin(w, 'neegy!'), 'Unknown code')
  assert.equal(claimPin(w, ' neegy '), 'Unlocked')
  assert.equal(w.pin, 5)
  w.pin = 6
  const loaded = restore(JSON.parse(JSON.stringify(w)))
  assert.equal(loaded.pin, 6)
  assert.equal(claimPin(loaded, 'NeEgY'), 'Already redeemed')
  assert.equal(restore({ ...w, pins: [true] }).pin, 0)
})

test('Pulse keeps existing inventory IDs and weapon assignments through restore and sale', () => {
  const items = [0,24,28,19,26,31].map((id,seed)=>({id,seed,wear:1}))
  for (const [id, paint] of [[0,1],[5,6],[24,7],[27,10]]) {
    assert.equal(slotFor(id),'gun')
    assert.equal(gunPaint(id),paint)
  }
  for (const [id, paint] of [[6,3],[11,8],[28,9],[31,12]]) {
    assert.equal(slotFor(id),'hands')
    assert.equal(handPaint(id),paint)
  }
  const w = restore({items,gun:1,hands:2,blade:3,finishes:{'0:rif_m4a1':4,'1:rif_ak47':1,'1:snip_awp':2}})
  assert.deepEqual(w.finishes,{'0:rif_m4a1':4,'1:rif_ak47':1})
  assert.equal(sellItems(w,[4]),0)
  assert.ok(sellItems(w,[0])>0)
  assert.deepEqual([w.gun,w.hands,w.blade],[0,1,2])
  assert.deepEqual(w.finishes,{'0:rif_m4a1':3,'1:rif_ak47':0})
  assert.deepEqual(restore(JSON.parse(JSON.stringify(w))),w)
  const broken = restore({items,gun:5,hands:1,blade:4})
  assert.deepEqual([broken.gun,broken.hands,broken.blade],[-1,-1,-1])
})
