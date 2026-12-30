import test from 'node:test'
import assert from 'node:assert/strict'
import { Match } from '../src/sim.ts'

// Crossline, real 120 Hz simulation ticks. Deliver the clicks on frame
// boundaries, varying the number of ticks in each catch-up batch.
function frames(m, ...batches) {
  for (const size of batches) for (let i = 0; i < size; i++) m.tick()
}
function click(m) {
  m.press()
  m.primary = false
}

test('Glock late click buffer is four ticks at every match age and frame cadence', () => {
  const results = []
  for (const age of [120, 240, 960]) {
    for (const lead of [4, 5]) {
      const m = new Match(2, 0, false, false, undefined, 0, 1)
      m.switch(1)
      m.player.pitch = 1
      frames(m, age)
      assert.equal(m.loadout[1].id, 'pist_glock18')
      click(m)
      // The Glock needs 18 ticks between shots. Click again with 4 or 5 remaining.
      frames(m, 1, 4, 8, 6 - lead)
      m.press()
      frames(m, lead - 1)
      assert.equal(m.shots, 1)
      frames(m, 1, 12, 3, 10)
      results.push(m.shots)
    }
  }
  assert.deepEqual(results, [2, 1, 2, 1, 2, 1])
})

test('Round-start draw animation cannot extend the semi-auto trigger buffer over repeated Crossline rounds', () => {
  const m = new Match(0, 0, false, false, undefined, 0, 1)
  m.ai = () => {}
  m.switch(1)
  for (let round = 1; round <= 13; round++) {
    assert.equal(m.round, round)
    m.player.pitch = 1
    const before = m.shots
    click(m)
    frames(m, 5)
    m.press()
    frames(m, 8, 1, 12, 4)
    m.primary = false
    assert.equal(m.shots - before, 1, 'round ' + round)
    assert.equal(m.ammo[1], m.spec(1).mag - 1)
    m.applyHit(0, true, 110, 1)
    frames(m, 260)
  }
  assert.equal(m.over, true)
})
