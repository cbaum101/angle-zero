import { shotVoices } from './shotVoices.ts'
import { calls } from '../assets/calls18.ts'
import { m4audio } from '../assets/m4audio18.ts'
import { commander } from '../assets/commander17.ts'
import { samples } from '../assets/shots16.ts'

const bank = new Map<string, AudioBuffer[]>()
const rotations = new Map<string, number>()
function prepareSamples(context: AudioContext) {
  bank.clear()
  rotations.clear()
  for (const [key, clips] of Object.entries({ ...samples, ...commander, ...m4audio, ...calls })) {
    const buffers = clips.map((encoded) => {
      const bytes = atob(encoded)
      const buffer = context.createBuffer(1, bytes.length / 2, 44100)
      const channel = buffer.getChannelData(0)
      for (let i = 0; i < channel.length; i++) {
        const pcm = bytes.charCodeAt(i * 2) | (bytes.charCodeAt(i * 2 + 1) << 8)
        channel[i] = ((pcm << 16) >> 16) / 32768
      }
      return buffer
    })
    bank.set(key, buffers)
  }
}
// Linear below -6 dB. Soft knee leaves room for coincident impacts and nearby bots.
function master(context: AudioContext, output: GainNode) {
  if (!context.createWaveShaper) {
    output.connect(context.destination)
    return
  }
  const pad = context.createGain(),
    ceiling = context.createWaveShaper()
  pad.gain.value = 0.25
  const curve = new Float32Array(4097)
  for (let i = 0; i < curve.length; i++) {
    const x = (i / 2048 - 1) * 4
    curve[i] = Math.abs(x) <= 0.5 ? x : Math.sign(x) * (0.5 + 0.39 * Math.tanh((Math.abs(x) - 0.5) / 0.39))
  }
  ceiling.curve = curve
  output.connect(pad).connect(ceiling).connect(context.destination)
}
import type { Actor, EventKind } from './sim'
let ctx: AudioContext, noise: AudioBuffer, bus: GainNode
// Bound simultaneous event graphs during a catch-up frame. Reserve room
// for the local player and release all routing nodes when the last layer ends.
let playing = 0
export function unlock() {
  let pending: AudioContext | undefined
  try {
    if (!ctx || ctx.state === 'closed') {
      // A denied or exhausted audio device must never prevent pointer lock or respawning.
      const next = (pending = new AudioContext())
      const output = next.createGain()
      const buffer = next.createBuffer(1, next.sampleRate, next.sampleRate)
      const data = buffer.getChannelData(0)
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
      prepareSamples(next)
      master(next, output)
      bus = output
      noise = buffer
      ctx = next
      pending = undefined
    }
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
  } catch {
    if (pending) void pending.close().catch(() => {})
    // Continue silently. The next explicit resume will retry initialization.
  }
}
export function volume(n: number) {
  if (ctx) bus.gain.value = n * 0.55
}
export function sound(
  event: EventKind,
  a: Actor,
  p: Actor,
  slot: number,
  primary = 0,
  heavy = false,
  surface = 'concrete',
  indoor = false,
  blocked = false,
  sourceX = a.x,
  sourceZ = a.z,
  weapon = '',
) {
  if (
    !ctx ||
    ctx.state !== 'running' ||
    !bus.gain.value ||
    event === 'round' ||
    (event === 'impact' && a.id > 0) ||
    playing >= (a.id ? 36 : 48)
  )
    return
  const x = sourceX - p.x,
    z = sourceZ - p.z,
    d = Math.hypot(x, z)
  const pan = ctx.createStereoPanner()
  pan.pan.value = (Math.cos(p.yaw) * x - Math.sin(p.yaw) * z) / Math.max(1, d)
  const low = blocked ? ctx.createBiquadFilter() : null
  if (low) {
    low.type = 'lowpass'
    low.frequency.value = 1180
    pan.connect(low)
    low.connect(bus)
  } else pan.connect(bus)
  let layers = 0
  function release(source: AudioScheduledSourceNode, gain: GainNode, filter?: BiquadFilterNode) {
    if (++layers === 1) playing++
    source.onended = () => {
      source.disconnect()
      gain.disconnect()
      filter?.disconnect()
      if (--layers === 0) {
        pan.disconnect()
        low?.disconnect()
        playing--
      }
    }
  }
  const amp = (blocked ? 0.48 : 1) / (1 + 0.078 * d)
  function layer(f: number, length: number, v: number, delay = 0, tone = false, high = false) {
    const t = ctx.currentTime + delay,
      g = ctx.createGain()
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(v * amp, t + 0.003)
    g.gain.exponentialRampToValueAtTime(0.0001, t + length)
    g.connect(pan)
    if (tone) {
      const s = ctx.createOscillator()
      s.frequency.setValueAtTime(f, t)
      s.frequency.exponentialRampToValueAtTime(f * 0.44, t + length)
      s.connect(g)
      release(s, g)
      s.start(t)
      s.stop(t + length)
    } else {
      const s = ctx.createBufferSource(),
        filter = ctx.createBiquadFilter()
      filter.type = high ? 'highpass' : 'lowpass'
      filter.frequency.value = f
      s.buffer = noise
      s.connect(filter)
      filter.connect(g)
      release(s, g, filter)
      s.start(t, Math.random() * 0.33, length)
    }
  }
  // Sweep a band of wind noise across the grip motion. A thrust stays centered.
  function swish(thrust: boolean) {
    const start = ctx.currentTime
    const peak = start + (thrust ? 0.21 : 0.12)
    const end = peak + (thrust ? 0.19 : 0.15)
    const src = ctx.createBufferSource(),
      air = ctx.createBiquadFilter(),
      env = ctx.createGain()
    src.buffer = noise
    air.type = 'bandpass'
    air.Q.value = 0.65
    air.frequency.setValueAtTime(320, start)
    air.frequency.exponentialRampToValueAtTime(thrust ? 950 : 2600, peak)
    air.frequency.exponentialRampToValueAtTime(340, end)
    env.gain.setValueAtTime(0.001, start)
    env.gain.exponentialRampToValueAtTime(thrust ? 0.54 : 0.38, peak)
    env.gain.exponentialRampToValueAtTime(0.001, end)
    pan.pan.setValueAtTime(thrust ? 0.13 : 0.41, start)
    pan.pan.linearRampToValueAtTime(thrust ? 0 : -0.48, end)
    src.connect(air).connect(env).connect(pan)
    release(src, env, air)
    src.start(start, Math.random() * 0.3, end - start)
    if (thrust) {
      layer(430, 0.12, 0.25, 0.23)
      layer(1550, 0.075, 0.1, 0.24)
    } else layer(6400, 0.11, 0.058, 0.117, false, true)
  }
  if(event==='blast'){
    layer(125,.54,.85,0,true)
    layer(6300,.22,.52)
    layer(520,.84,.82,.025)
    return
  }
  if(event==='hiss'){layer(2200,.82,.16,0,false,true);return}
  if(event==='stun'){layer(5900,.18,.43);layer(2450,.49,.038,.04,true);return}
  if (event === 'impact') {
    if (surface === 'metal') {
      layer(3420, 0.16, 0.12, 0.008, true)
      layer(6700, 0.08, 0.18)
    } else if (surface === 'wood') {
      layer(620, 0.09, 0.16)
      layer(280, 0.1, 0.12, 0.01, true)
    } else layer(2200, 0.1, 0.15)
    return
  }
  // Only committed game events start voices. Never queue future rounds on mouse-down.
  if (!a.id && (event === 'switch' || event === 'reload' || event === 'down')) stopReload()
  const sampleKey =
    event === 'reload' && weapon === 'rif_m4a1'
      ? 'm4reload'
      : event === 'switch' && slot === 2
        ? 'draw'
        : event === 'fire' && slot !== 2
          ? weapon
          : ''
  const clips = bank.get(sampleKey)
  if (clips) {
    const index = rotations.get(sampleKey) ?? 0
    rotations.set(sampleKey, (index + 1) % clips.length)
    const source = ctx.createBufferSource(),
      gain = ctx.createGain()
    source.buffer = clips[index]
    source.playbackRate.value = 1 + (Math.random() - 0.5) * 0.018
    gain.gain.value = amp * (a.id ? 0.78 : 1.24)
    source.connect(gain).connect(pan)
    release(source, gain)
    if (sampleKey === 'm4reload') {
      reloadVoice = { source, gain }
      source.playbackRate.value = 1
      const ended = source.onended
      source.onended = (e) => {
        if (reloadVoice?.source === source) reloadVoice = undefined
        ended?.call(source, e)
      }
    }
    source.start()
    if (indoor && event === 'fire' && sampleKey !== 'draw') layer(1240, 0.155, 0.048, 0.036)
    return
  }
  if (event === 'fire') {
    if (!a.id && slot === 2) {
      swish(heavy)
      return
    }
    const voice = shotVoices[weapon]
    if (voice) {
      const [crack, bass, tail, action, gain] = voice
      const shotgun=weapon.startsWith('shot_')
      layer(crack, tail*.45, .46*gain)
      layer(bass*7, tail, .51*gain,.004)
      layer(bass, tail*.82, .37*gain,.003,true)
      layer(action,.051,.11*gain,tail*.34,false,true)
      if(shotgun)layer(crack*.58,.12,.24,.016)
      if(indoor)layer(action*.5,tail,.14*gain,.045)
      return
    }
    const soft = !a.id && slot === 1
    if (soft && a.side) {
      layer(7650, 0.082, 0.47)
      layer(1720, 0.14, 0.6, 0.005)
      layer(166, 0.136, 0.3, 0.005, true)
      layer(910, 0.24, 0.15, 0.06)
      return
    }
    if (indoor && !soft) layer(1330, 0.22, 0.11, 0.046)
    if (!soft && primary >= 2) {
      const cool = primary === 3
      // A short crack, heavy bass tail and a two-part cycling sound.
      layer(cool ? 9700 : 7800, 0.165, 0.49)
      layer(cool ? 1600 : 1250, 0.32, 0.69, 0.008)
      layer(cool ? 146 : 113, 0.31, 0.45, 0.006, true)
      layer(445, 0.53, 0.52, 0.036)
      layer(cool ? 1350 : 910, 0.45, 0.24, 0.135)
      layer(730, 0.41, 0.16, 0.245)
      for (const time of [0.325, 0.393, 0.555]) {
        layer(4250, 0.13, 0.18, time)
        layer(cool ? 2800 : 1800, 0.047, 0.064, time + 0.013, true)
      }
      return
    }
    if (!soft && primary === 1) {
      layer(3350, 0.075, 0.38)
      layer(1340, 0.15, 0.52, 0.004)
      layer(175, 0.155, 0.39, 0.003, true)
      layer(980, 0.275, 0.23, 0.052)
      layer(4600, 0.072, 0.13, 0.078, true)
      return
    }
    layer(soft ? 1300 : 8200, 0.105, 0.49)
    layer(soft ? 520 : 950, 0.33, 0.73)
    layer(soft ? 212 : 136, 0.17, 0.38, 0, true)
    layer(900, 0.36, 0.19, 0.071)
    layer(3700, 0.055, 0.18, 0.09, true)
  } else if (event === 'step' || event === 'land') {
    const force = event === 'land' ? 1.28 : a.foot ? 0.94 : 1
    layer(surface === 'wood' ? 250 : 380, 0.17, 0.38 * force)
    layer(surface === 'metal' ? 4300 : 1900, 0.11, 0.115 * force, 0.027)
    if (surface === 'metal') layer(780, 0.17, 0.085, 0.018, true)
    if (indoor) layer(600, 0.13, 0.075, 0.061)
  } else if (event === 'head') {
    layer(5900, 0.047, 0.26, 0, false, true)
    layer(2260, 0.125, 0.18, 0.008, true)
    layer(3540, 0.22, 0.085, 0.017, true)
    layer(240, 0.1, 0.22, 0.003, true)
  } else if (event === 'streak') {
    layer(125, 0.33, 0.27, 0, true)
    layer(2800, 0.16, 0.095, 0.05, true)
    layer(5120, 0.09, 0.1, 0.05, false, true)
  } else if (event === 'hit' || event === 'down') {
    layer(4700, 0.075, 0.15)
    layer(event === 'hit' ? 560 : 930, 0.15, 0.22, 0.015, true)
  } else if (event === 'hurt') {
    layer(240, 0.32, 0.66)
    layer(86, 0.14, 0.25, 0, true)
  } else {
    for (const t of event === 'reload' ? [0, 0.23, 0.87, 1.15] : [0, 0.105]) {
      layer(3100, 0.09, 0.18, t)
      layer(1250, 0.067, 0.05, t + 0.02, true)
    }
  }
}

import type { Match } from './sim'

let reloadVoice: { source: AudioBufferSourceNode; gain: GainNode } | undefined
export function stopReload() {
  if (!reloadVoice) return
  const { gain, source } = reloadVoice
  reloadVoice = undefined
  gain.gain.setTargetAtTime(0, ctx.currentTime, 0.006)
  source.stop(ctx.currentTime + 0.035)
}
const called = new WeakMap<Match, number>()
const planted = new WeakMap<Match, number>()
let activeCall: AudioBufferSourceNode | undefined
export function announce(m: Match, anime = false) {
  if (m.hop || m.horde || m.mode === 2 || called.get(m) === m.round) return
  const side = m.banner.startsWith('NOVA wins')
    ? 0
    : m.banner.startsWith('ROGUE wins')
      ? 1
      : m.over && m.mode === 3 && !m.objective && m.total(0) !== m.total(1)
        ? Number(m.total(1) > m.total(0))
        : -1
  const plant = side < 0 && m.objective?.planted && !m.wait && !m.over
  if (plant) {
    if (planted.get(m) === m.round) return
    planted.set(m, m.round)
  } else {
    if (side < 0) return
    called.set(m, m.round)
  }
  if (!ctx || ctx.state !== 'running' || !bus.gain.value) return
  const defused = m.objective?.reason === 'C4 defused'
  const key = plant ? 'plant' : defused ? 'defuse' : side ? 'rogue' : 'nova'
  if (activeCall) activeCall.stop?.()
  const voice = (activeCall = play(key, 0.075, anime))
  if (defused) activeCall = play('nova', voice.buffer!.duration + 0.12, anime)
}

function play(line: string, delay: number, anime: boolean) {
  const voice = ctx.createBufferSource(),
    gain = ctx.createGain()
  voice.buffer = bank.get((anime ? 'anime' : '') + line)![0]
  gain.gain.value = 1.5
  voice.connect(gain).connect(bus)
  voice.onended = () => {
    voice.disconnect()
    gain.disconnect()
    if (activeCall === voice) activeCall = undefined
  }
  voice.start(ctx.currentTime + delay)
  return voice
}

export function previewVoice(anime: boolean) {
  if (!ctx || !bus.gain.value) return
  activeCall?.stop?.()
  activeCall = play('nova', 0.02, anime)
}
