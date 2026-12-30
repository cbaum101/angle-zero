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
// Remember preferences set on the title screen, before the first user gesture.
let level = 0.55
let menuBound = false
let hoverAfter = 0
let clickAfter = 0
let menuVoices = 0

// A soft key travel sound on focus and a firmer mechanical latch on select.
// No looping sources, hover-triggered context creation or per-button listeners.
export function bindMenuAudio() {
  if (menuBound || typeof document === 'undefined') return
  menuBound = true
  function cue(e: Event) {
    if (!level || document.hidden || document.pointerLockElement || !(e.target instanceof Element)) return
    const target = e.target.closest('button, [role="tab"], [role="button"]')
    if (!target || target.matches(':disabled,[aria-disabled="true"],#sound')) return
    const press = e.type === 'click'
    if (!press) {
      if (e instanceof MouseEvent && e.relatedTarget instanceof Node && target.contains(e.relatedTarget)) return
      if (e.type === 'focusin' && !target.matches(':focus-visible')) return
    } else if (e.isTrusted && ctx?.state !== 'running') unlock()
    if (ctx?.state !== 'running' || menuVoices >= 3) return
    const now = ctx.currentTime
    if (now < (press ? clickAfter : hoverAfter)) return
    hoverAfter = now + (press ? 0.125 : 0.086)
    if (press) clickAfter = now + 0.045
    const src = ctx.createBufferSource(), air = ctx.createBiquadFilter(), gain = ctx.createGain()
    src.buffer = noise
    air.type = 'bandpass'
    air.Q.value = press ? 1.3 : 2.8
    air.frequency.setValueAtTime(press ? 3200 : 4350, now)
    air.frequency.exponentialRampToValueAtTime(press ? 530 : 2200, now + (press ? 0.046 : 0.024))
    gain.gain.setValueAtTime(0, now)
    gain.gain.linearRampToValueAtTime(press ? 0.26 : 0.095, now + 0.0015)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.022)
    if (press) {
      gain.gain.linearRampToValueAtTime(0.20, now + 0.026)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.078)
    }
    src.connect(air).connect(gain).connect(bus)
    menuVoices++
    src.onended = () => {
      src.disconnect()
      air.disconnect()
      gain.disconnect()
      menuVoices--
    }
    src.start(now, Math.random() * 0.6, press ? 0.08 : 0.025)
  }
  for (const name of ['pointerover', 'focusin', 'click']) document.addEventListener(name, cue, true)
}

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
      output.gain.value = level
      master(next, output)
      bus = output
      noise = buffer
      ctx = next
      hoverAfter = clickAfter = 0
      pending = undefined
    }
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
  } catch {
    if (pending) void pending.close().catch(() => {})
    // Continue silently. The next explicit resume will retry initialization.
  }
}
export function volume(n: number) {
  level = Number.isFinite(n) ? Math.min(1, Math.max(0, n)) * 0.55 : 0
  if (ctx) bus.gain.value = level
}
// Each row adds a short transient and a decaying tail to the original report.
// Hz in/out, seconds, peak, waveform, second sweep in/out and its start delay.
const signatures = [
  [2760, 330, 0.116, 0.15, 'sine', 1180, 198, 0.028],
  [288, 48, 0.159, 0.23, 'triangle', 810, 99, 0.008],
  [419, 1700, 0.084, 0.13, 'sine', 1360, 410, 0.037],
  [1570, 293, 0.065, 0.14, 'triangle', 1950, 720, 0.046],
] as const
export function sound(
  event: EventKind | 'gate' | 'finish',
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
  finish = -1,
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
  // Listener right and rear in the same negative-Z forward frame as movement.
  // Leave a little opposite-ear signal for hard lateral sources on headphones.
  const cos = Math.cos(p.yaw), sin = Math.sin(p.yaw)
  const right = (cos * x - sin * z) / Math.max(1, d)
  const behind = Math.max(0, (sin * x + cos * z) / Math.max(1, d))
  const hit = event === 'hurt'
  const remote = !hit && d > 1
  const pan = ctx.createStereoPanner()
  pan.pan.value = !a.id && event === 'step' ? (a.foot ? 0.085 : -0.085) : (hit ? 0.67 : 0.9) * right
  // Remote fronts retain transients. Distance and rear sources soften highs
  // independently of the stronger occlusion applied behind solid cover.
  const low = blocked || (remote && (behind > 0.15 || d > 9)) ? ctx.createBiquadFilter() : null
  if (low) {
    low.type = 'lowpass'
    low.frequency.value = blocked ? 1180 : Math.max(3150, 16500 / (1 + 2.3 * behind + 0.038 * d))
    low.Q.value = 0.45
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
  const amp = hit ? 1 : (blocked ? 0.48 : 1) / (1 + 0.078 * d)
  // Never delay local feedback. Cap travel delay to preserve the order of
  // nearby rapid fire even during a frame that drains several network events.
  const onset = ctx.currentTime + (remote && event === 'fire' ? Math.min(0.043, d / 343) : 0)
  function layer(f: number, length: number, v: number, delay = 0, tone = false, high = false) {
    const t = onset + delay,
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
      s.start(t, Math.random() * Math.min(0.33, 1 - length), length)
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
  if (event === 'gate' || event === 'finish') {
    // Pneumatic gate release. The final platform adds a longer decaying thud.
    layer(4500, 0.084, 0.14, 0, false, true)
    layer(970, 0.16, 0.16, 0.014, true)
    layer(2350, 0.17, 0.16, 0.046)
    if (event === 'finish') {
      layer(148, 0.45, 0.3, 0.065, true)
      layer(850, 0.49, 0.32, 0.098)
    }
    return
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
  const voiceprint = !a.id && slot !== 2 && (event === 'fire' || event === 'switch')
    ? signatures[finish - 24] : undefined
  if (voiceprint) {
    const [start, end, duration, level, wave, echo, tail, delay] = voiceprint
    const draw = event === 'switch'
    for (let i = 0; i < 2; i++) {
      const source = ctx.createOscillator(), gain = ctx.createGain()
      const time = onset + (i ? delay : 0)
      const length = duration * (draw ? 1.55 : 1) * (i ? 0.82 : 1)
      const from = i ? echo : start, to = i ? tail : end
      source.type = wave
      source.frequency.setValueAtTime(draw ? to : from, time)
      source.frequency.exponentialRampToValueAtTime(draw ? from : to, time + length)
      gain.gain.setValueAtTime(0, time)
      gain.gain.linearRampToValueAtTime(amp * level * (draw ? 0.43 : 1) * (i ? 0.66 : 1), time + 0.003)
      gain.gain.exponentialRampToValueAtTime(0.0001, time + length)
      source.connect(gain).connect(pan)
      release(source, gain)
      source.start(time)
      source.stop(time + length)
    }
  }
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
    gain.gain.value = amp * (a.id ? 0.78 : voiceprint ? 1.17 : 1.24)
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
    source.start(onset)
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
    const landing = event === 'land'
    const force = landing ? 1.28 : (a.foot ? 0.94 : 1) * (a.eye < 1.2 ? 0.65 : 1)
    const timber = surface === 'wood', steel = surface === 'metal'
    const pitch = (a.foot ? 0.96 : 1.04) * (0.975 + Math.random() * 0.05)
    layer((timber ? 290 : 385) * pitch, 0.17, 0.38 * force)
    layer((steel ? 4300 : timber ? 1230 : 2000) * pitch, 0.11, 0.115 * force, 0.027)
    if (steel) layer(850 * pitch, 0.17, 0.085 * force, 0.018, true)
    else if (timber) layer(195 * pitch, 0.135, 0.08 * force, 0.009, true)
    if (landing) {
      layer(126, 0.18, 0.14, 0.008, true)
      layer(3400, 0.115, 0.055, 0.062, false, true)
    }
    if (indoor) layer(600, 0.13, 0.075 * force, 0.061)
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
    if (event === 'down') {
      // Delay the closing impact slightly so a lethal headshot reads as both.
      layer(146, 0.17, 0.23, 0.038, true)
      layer(2800, 0.069, 0.12, 0.059)
    }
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
  if (m.hop) {
    if (m.hop.level && called.get(m) !== m.hop.level) {
      called.set(m, m.hop.level)
      sound(m.hop.finished ? 'finish' : 'gate', m.player, m.player, 2)
    }
    return
  }
  if (m.horde || m.mode === 2 || called.get(m) === m.round) return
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
