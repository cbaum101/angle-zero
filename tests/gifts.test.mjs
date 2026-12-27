import test from 'node:test'
import assert from 'node:assert/strict'
import { makeWallet, restore, shopDay } from '../src/vault.ts'
import { giftTime } from '../src/rank.ts'
import { gifts, giftsClick, claimCase, spinGift } from '../src/gifts.ts'
test('playtime thresholds award increasingly valuable free cases once and bonus spins', () => {
  let w = makeWallet()
  for (let i = 0; i < 15; i++) {
    w.playSeconds = giftTime(i) * 60 - 1
    assert.equal(claimCase(w, 1, false), '')
    w.playSeconds++
    assert.ok(claimCase(w, 1, false))
    assert.equal(w.credits, 0)
    assert.equal(w.cases, 1)
    w = restore(w)
    assert.equal(w.items.length, i + 1)
    assert.equal(w.spins, Math.floor((i + 1) / 3))
    assert.equal(w.gifts, i + 1)
  }
})
test('level gifts stop at 100, consume no tokens, and reject invalid rolls', () => {
  const w = makeWallet()
  assert.equal(
    claimCase(w, 10, true, () => NaN),
    '',
  )
  assert.equal(w.levelGift, 0)
  for (let lv = 10; lv <= 100; lv += 10) {
    assert.equal(claimCase(w, lv - 1, true), '')
    assert.ok(claimCase(w, lv, true))
  }
  assert.equal(claimCase(w, 100, true), '')
  assert.equal(w.spins, 10)
  assert.equal(w.cases, 1)
  assert.equal(w.history.length, 10)
})
test('daily and bonus wheel persist independently and animate only the winning render', () => {
  const w = makeWallet()
  let html = ''
  giftsClick('gift13Daily', w, 1, () => (html = gifts(w, 1, () => {})))
  assert.match(html, /giftSpin turn/)
  assert.match(html, new RegExp('Won \\$' + w.credits))
  assert.doesNotMatch(
    gifts(w, 1, () => {}),
    /giftSpin turn/,
  )
  assert.equal(restore(w).wheelDay, shopDay())
  assert.equal(spinGift(restore(w), true), -1)
  assert.equal(spinGift(w, false), -1)
  w.spins = 1
  const before = w.credits
  assert.equal(
    spinGift(w, false, () => 0.999),
    7,
  )
  assert.equal(w.spins, 0)
  assert.equal(w.credits, before + 500)
})
