import test from 'node:test'
import assert from 'node:assert/strict'
import { sound, unlock } from '../src/sound.ts'
import { Actor } from '../src/sim.ts'

test('sound bursts remain bounded, leave room for player feedback, and release routing nodes', () => {
  const queued = []
  let live = 0,
    panners = 0
  const param = {
    value: 1,
    setValueAtTime() {},
    linearRampToValueAtTime() {},
    exponentialRampToValueAtTime() {},
  }
  function node() {
    live++
    return {
      gain: { ...param },
      frequency: { ...param },
      pan: { ...param },
      Q: { ...param },
      connect(dest) {
        return dest
      },
      disconnect() {
        live--
      },
      start() {
        queued.push(this)
      },
      stop() {},
    }
  }
  globalThis.AudioContext = class {
    state = 'running'
    currentTime = 0
    sampleRate = 44100
    createBuffer() {
      return { getChannelData: () => new Float32Array(100) }
    }
    createGain = node
    createBiquadFilter = node
    createBufferSource = node
    createOscillator = node
    createStereoPanner() {
      panners++
      return node()
    }
  }
  try {
    unlock()
    const player = new Actor(0),
      enemy = new Actor(1)
    for (let i = 1; i <= 20; i++) {
      for (let j = 0; j < 300; j++) sound('fire', enemy, player, 0, 0, false, 'metal', true, true)
      assert.equal(panners, 48 * i - 12)
      for (let j = 0; j < 20; j++) sound('fire', player, player, j % 3, 3)
      assert.equal(panners, 48 * i)
      while (queued.length) queued.pop().onended()
      assert.equal(live, 1, 'only the output bus should remain')
    }
  } finally {
    delete globalThis.AudioContext
  }
})
