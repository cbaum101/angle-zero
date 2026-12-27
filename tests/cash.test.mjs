import { test, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { balance, setUnlimited, unlimited } from '../src/cash.ts'
import { makeWallet, openBatch, offers, price, redeem, restore, shopDay } from '../src/vault.ts'

afterEach(() => setUnlimited(false))

test('Developer cash covers valid purchases while preserving earned cash through restore and toggle', () => {
  const now = Date.UTC(2026, 11, 26, 12)
  const w = makeWallet()
  const [gun, gloves] = offers(shopDay(now))
  w.credits = 7
  assert.equal(unlimited(), false)
  assert.equal(balance(1234), '$ 1,234')
  assert.equal(redeem(w, gun, now), undefined)
  assert.deepEqual(openBatch(w, 9, 10, false), [])
  setUnlimited(true)
  assert.equal(balance(w.credits), '$ ∞')
  const id = gun
  assert.equal(redeem(w, id, now).id, id)
  assert.equal(redeem(w, id, now), undefined)
  assert.equal(redeem(w, 999, now), undefined)
  assert.equal(openBatch(w, 9, 10, false, () => 0.95).length, 10)
  assert.equal(w.credits, 7)
  assert.equal(w.cases, 1)
  const saved = restore(JSON.parse(JSON.stringify(w)))
  setUnlimited(false)
  assert.equal(balance(saved.credits), '$ 7')
  assert.equal(saved.items.length, 11)
  assert.deepEqual(openBatch(saved, 9, 1, false), [])
  assert.equal(redeem(saved, gloves, now), undefined)
  saved.credits += price(gloves)
  assert.equal(redeem(saved, gloves, now).id, gloves)
  assert.equal(saved.credits, 7)
})

test('Unlimited spending never substitutes cash for missing tokens or bypasses case validation', () => {
  const w = makeWallet()
  setUnlimited(true)
  const before = structuredClone(w)
  assert.deepEqual(openBatch(w, 0, 2, true), [])
  assert.deepEqual(openBatch(w, 9, 1, true), [])
  assert.deepEqual(openBatch(w, 9, 7, false), [])
  assert.deepEqual(openBatch(w, 9, 1, false, () => NaN), [])
  assert.deepEqual(w, before)
  assert.equal(openBatch(w, 0, 1, true).length, 1)
  assert.equal(w.cases, 0)
  assert.deepEqual(openBatch(w, 0, 1, true), [])
  assert.equal(openBatch(w, 0, 1, false).length, 1)
  assert.equal(w.items.length, 2)
  assert.equal(w.cases, 0)
  assert.equal(w.credits, 0)
})
