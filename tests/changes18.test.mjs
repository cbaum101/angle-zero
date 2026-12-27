import test from 'node:test'
import assert from 'node:assert/strict'
import { guns } from '../src/firearms.ts'
import { impulse, patterns } from '../src/recoil.ts'
import { restore, sellItems, makeWallet } from '../src/vault.ts'
import { announce, unlock } from '../src/sound.ts'
import { Match } from '../src/sim.ts'
import { Objective } from '../src/objective.ts'
import { calls } from '../assets/calls18.ts'
import { commander } from '../assets/commander17.ts'
test('all firearms have distinct learnable impulses and lower shotgun damage', () => {
  assert.deepEqual(guns.map((g) => g.id).sort(), Object.keys(patterns).sort())
  const series = (g) => JSON.stringify(Array.from({ length: 15 }, (_, i) => impulse(g, i)))
  assert.equal(new Set(guns.map(series)).size, guns.length)
  assert.ok(guns.filter((g) => g.category === 'Shotguns').every((g) => g.damage < 100))
})
test('per-gun equipped copies survive selling spares and reopening the locker', () => {
  const w = makeWallet()
  w.items = [1, 2, 3].map((seed) => ({ seed, id: 2, wear: 1 }))
  w.finishes = { '0:rif_m4a1_s': 1, '1:rif_ak47': 2 }
  assert.equal(sellItems(w, [1]), 0)
  assert.ok(sellItems(w, [0]) > 0)
  assert.deepEqual(restore(w).finishes, { '0:rif_m4a1_s': 0, '1:rif_ak47': 1 })
})
test('both voices wait for completed objectives, deduplicate and queue the win after defuse', () => {
  const played = []
  function node() {
    return {
      gain: { value: 1 },
      connect(n) {
        return n
      },
      disconnect() {},
      start(t) {
        played.push([this.buffer.data.length, t])
      },
      stop() {},
    }
  }
  globalThis.AudioContext = class {
    state = 'running'
    currentTime = 0
    sampleRate = 44100
    createGain = node
    createBufferSource = node
    createBuffer(_, n) {
      return {
        duration: n / 44100,
        data: new Float32Array(n),
        getChannelData() {
          return this.data
        },
      }
    }
  }
  unlock()
  for (const anime of [false, true]) {
    played.length = 0
    const m = new Match(
      3,
      2,
      true,
      false,
      (e) => {
        if (e === 'round') announce(m, anime)
      },
      0,
      1,
    )
    m.ai = () => {}
    const o = (m.objective = new Objective(m, true))
    const tick = (n) => {
      for (let i = 0; i < n; i++) m.tick()
    }
    m.player.spawn(o.sites[0])
    m.keys.add('KeyE')
    tick(300)
    m.keys.clear()
    tick(1)
    assert.equal(played.length, 0)
    m.keys.add('KeyE')
    tick(384)
    announce(m, anime)
    assert.equal(played.length, 1)
    m.player.side = 0
    tick(50)
    m.keys.clear()
    tick(1)
    assert.equal(played.length, 1)
    m.keys.add('KeyE')
    tick(605)
    announce(m, anime)
    const expected = ['plant', 'defuse', 'nova'].map(
      (k) => atob({ ...commander, ...calls }[(anime ? 'anime' : '') + k][0]).length / 2,
    )
    assert.deepEqual(
      played.map((a) => a[0]),
      expected,
    )
    assert.ok(played[2][1] > played[1][1] + expected[1] / 44100)
  }
  delete globalThis.AudioContext
})
