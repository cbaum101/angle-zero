import test from 'node:test'
import assert from 'node:assert/strict'
import { caseCatalog, kits, makeWallet } from '../src/vault.ts'
import { giftTime } from '../src/rank.ts'
import { giftsClick } from '../src/gifts.ts'

test('gift reels receive the exact committed drop and case without consuming a token or credits', () => {
  const wallet = makeWallet()
  wallet.credits = 50
  wallet.playSeconds = giftTime(2) * 60
  const awards = []
  const reveal = (...args) => awards.push(args)
  for (const [i, collection] of [3, 0, 1, 3].entries()) {
    giftsClick(i === 3 ? 'gift13Level' : 'gift13Time', wallet, 10, assert.fail, reveal)
    assert.equal(awards.length, i + 1)
    const [id, item, message] = awards[i]
    assert.equal(id, collection)
    assert.ok(caseCatalog[id].drops.some((d) => d.id === item.id))
    assert.equal(item, wallet.items[i])
    assert.equal(item, wallet.history[0])
    assert.ok(message.includes(kits[item.id]))
    assert.equal(message.includes('bonus spin'), i >= 2)
    assert.equal(wallet.opened, i + 1)
  }
  assert.deepEqual([wallet.credits, wallet.cases, wallet.gifts, wallet.levelGift, wallet.spins], [50, 1, 3, 1, 2])
  for (const id of ['gift13Time', 'gift13Level']) {
    giftsClick(id, wallet, 10, (message) => assert.equal(message, 'Milestone locked.'), assert.fail)
  }
  assert.equal(wallet.items.length, 4)
})

test('legacy gift claims and currency wheels still refresh the gifts page', () => {
  const wallet = makeWallet()
  const messages = []
  const refresh = (message) => messages.push(message)
  giftsClick('gift13Level', wallet, 10, refresh)
  giftsClick('gift13Bonus', wallet, 10, refresh, assert.fail)
  giftsClick('gift13Daily', wallet, 10, refresh, assert.fail)
  assert.match(messages[0], /added to Locker/)
  assert.deepEqual(messages.slice(1), ['', ''])
  assert.equal(wallet.items.length, 1)
  assert.equal(wallet.spins, 0)
})
