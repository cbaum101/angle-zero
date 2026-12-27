import type { Actor, EventKind } from './sim'
let ctx: AudioContext, noise: AudioBuffer, bus: GainNode
export function unlock() {
  if (!ctx) {
    ctx = new AudioContext()
    bus = ctx.createGain()
    bus.connect(ctx.destination)
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  }
  if (ctx.state === 'suspended') void ctx.resume()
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
) {
  if (!ctx || !bus.gain.value || (event === 'impact' && a.id > 0)) return
  const x = sourceX - p.x,
    z = sourceZ - p.z,
    d = Math.hypot(x, z)
  const pan = ctx.createStereoPanner()
  pan.pan.value = (Math.cos(p.yaw) * x - Math.sin(p.yaw) * z) / Math.max(1, d)
  if (blocked) {
    const low = ctx.createBiquadFilter()
    low.type = 'lowpass'
    low.frequency.value = 1180
    pan.connect(low)
    low.connect(bus)
  } else pan.connect(bus)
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
    src.start(start, Math.random() * 0.3, end - start)
    if (thrust) {
      layer(430, 0.12, 0.25, 0.23)
      layer(1550, 0.075, 0.1, 0.24)
    } else layer(6400, 0.11, 0.058, 0.117, false, true)
  }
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
  if (event === 'fire') {
    if (!a.id && slot === 2) {
      swish(heavy)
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
  } else if (event !== 'round') {
    for (const t of event === 'reload' ? [0, 0.23, 0.87, 1.15] : [0, 0.105]) {
      layer(3100, 0.09, 0.18, t)
      layer(1250, 0.067, 0.05, t + 0.02, true)
    }
  }
}
