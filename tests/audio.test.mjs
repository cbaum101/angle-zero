import test from 'node:test'
import assert from 'node:assert/strict'
import { sound, unlock, volume } from '../src/sound.ts'
import { Actor } from '../src/sim.ts'

test('sound bursts remain bounded, leave room for player feedback, and release routing nodes', () => {
  const queued = [], pitches = []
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
    createOscillator() {
      const osc = node()
      osc.frequency.setValueAtTime = f => pitches.push(f)
      return osc
    }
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
    const play = (id, actor = player, event = 'fire') => {
      pitches.length = 0
      sound(event, actor, player, 0, 0, false, 'metal', false, false, 0, 0, 'rif_galilar', id)
      while (queued.length) queued.pop().onended()
      assert.equal(live, 1)
      return pitches.slice(0,2).join(',')
    }
    const voices = [24, 25, 26, 27].map(id => play(id))
    assert.equal(new Set(voices).size, 4)
    assert.notEqual(play(24, player, 'switch'), voices[0])
    assert.equal(play(27, enemy), play(0, enemy))
    volume(0)
    assert.equal(play(24), '')
    volume(1)
  } finally {
    delete globalThis.AudioContext
  }
})
