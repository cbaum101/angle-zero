import { duelSpawn } from './duelSpawn.ts'
import {uniforms,trims,dyeIndex} from './uniforms.ts'
import { gravity } from './locomotion.ts'
import type { Match } from './sim'
export type Room = {
  rule?:number
  region?:string
  uniform?:number; trim?:number; style?:number; swat?: boolean
  coop?: boolean
  portrait?: string
  backup?: Relay
  side: number
  map: number
  rival: string
  dedicated?: WebSocket
  channel?: RTCDataChannel | Relay
  motion?: RTCDataChannel
  pc?: RTCPeerConnection
}

export const peers = new WeakMap<
  Match,
  { uniform?:number; trim?:number; style?:number; swat?: boolean; portrait: string; loss: number; reconnecting: boolean; region?:string; duelCode?:string; rival?:string }
>()

// Use one transport for both game modes. Keep control messages ordered through
// a direct-to-relay handover. Each position is a self-contained, disposable frame.
export function linkPeer(
  m: Match,
  r: Room,
  quit: () => void,
  receive: (packet: any[]) => void,
  snapshot: () => unknown[] | undefined,
  ready?: (vertical: boolean, lanes: boolean) => void,
) {
  const hello = JSON.stringify(['ready', r.swat === true, 1,r.style??0,[r.uniform??0,r.trim??0],1,1])
  const region = r.region && /^[A-Z0-9]{3,5}$/.test(r.region) ? r.region : ''
  const duelCode = r.coop ? undefined : (r.backup ?? (r.channel instanceof Relay ? r.channel : undefined))?.id
  const state = { region,duelCode,rival:r.rival,uniform:0,trim:0,style:0,swat: false, portrait: r.portrait || '', loss: 0, reconnecting: false }
  peers.set(m, state)
  let ch = r.channel!,
    closed = false,
    started = false,
    last = performance.now(),
    ping = -Infinity,
    seq = 0,
    received = 0,
    observed = 0,
    gaps = 0,
    next = 0,
    applied = 0
  const probes = new Set<number>(),
    backlog = new Map<number, string>()
  m.online = true
  m.relay = ch instanceof Relay
  m.netReady = false
  function close() {
    if (closed) return
    closed = true
    clearInterval(loop)
    if (ch instanceof Relay) ch.close()
    else {
      if (ch.readyState === 'open')
        try {
          ch.send('["leave"]')
        } catch {}
      ch.close()
      r.backup?.close()
    }
    r.pc?.close()
    m.netTick = undefined
    if (started && state.reconnecting) m.netReady = true
    peers.delete(m)
    if (typeof document !== 'undefined') document.getElementById('netWarning')?.remove()
  }
  function lost() {
    if (closed) return
    close()
    if (!m.over) quit()
  }
  function recover() {
    if (closed || m.over) return
    if (m.relay || !r.backup) return lost()
    if (!(ch instanceof Relay)) {
      ch.onclose = null
      ch.onmessage = null
    }
    ch = r.backup
    m.relay = true
    r.pc?.close()
    ch.onmessage = onControl
    ch.onclose = lost
    ch.send(hello)
    for (const data of backlog.values()) ch.send(data)
    void ch.poll()
  }
  function write(data: string) {
    if (closed) return
    try {
      if (ch.readyState === 'open') ch.send(data)
      else recover()
    } catch {
      recover()
    }
  }
  function send(packet: unknown[]) {
    if (closed) return
    if (!r.backup) return write(JSON.stringify(packet))
    const data = JSON.stringify(['event', ++next, packet])
    backlog.set(next, data)
    if (backlog.size > 512) return lost()
    write(data)
  }
  function read(e: { data: unknown }, movement: boolean) {
    if (closed || typeof e.data !== 'string' || e.data.length > 20000) return
    let d
    try {
      d = JSON.parse(e.data)
    } catch {
      return
    }
    if (!Array.isArray(d) || (movement && d[0] !== 'pos')) return
    last = performance.now()
    if (state.reconnecting && started && !r.coop) {
      // Process the first reliable event after reconnect with input released.
      m.clear()
      m.netReady = true
      state.reconnecting = false
    }
    if (d[0] === 'leave') return lost()
    if (d[0] === 'ping' && Number.isFinite(d[1])) return write(JSON.stringify(['pong', d[1]]))
    if (d[0] === 'pong' && probes.delete(d[1])) {
      m.ping = Math.max(1, Math.round(last - d[1]))
      return
    }
    if (d[0] === 'ready') {
      if (!started) {
        m.utility.peer=d[5]===1 && !r.coop
        state.swat = d[1] === true
        state.style = [1,2,3].includes(d[3])?d[3]:Number(state.swat)
        state.uniform=dyeIndex(d[4]?.[0],uniforms)
        state.trim=dyeIndex(d[4]?.[1],trims)
        started = m.netReady = true
        ready?.(d[2] === 1, d[6] === 1)
        write(hello)
      }
      return
    }
    if (!started) return
    if (d[0] === 'ack') {
      if (Number.isSafeInteger(d[1]) && d[1] <= next)
        for (const id of backlog.keys()) if (id <= d[1]) backlog.delete(id)
      return
    }
    if (d[0] === 'event') {
      if (!Number.isSafeInteger(d[1]) || !Array.isArray(d[2])) return
      if (d[1] === applied + 1) {
        applied++
        if (!m.over) receive(d[2])
      }
      write(JSON.stringify(['ack', applied]))
      return
    }
    if (m.over) return
    if (d[0] === 'pos') {
      const ms = d.pop(),
        id = d.pop()
      if (!Number.isSafeInteger(id) || id <= received) return
      if (!m.relay && received) {
        const delta = Math.min(100, id - received)
        observed += delta
        gaps += delta - 1
        if (observed >= 50) {
          state.loss = Math.round((100 * gaps) / observed)
          observed = gaps = 0
        }
      }
      received = id
      if (Number.isInteger(ms) && ms > 0 && ms <= 18000) m.rivalPing = ms
    }
    receive(d)
  }
  function onControl(e: { data: unknown }) {
    read(e, false)
  }
  ch.onmessage = onControl
  ch.onclose = recover
  if (r.motion)
    r.motion.onmessage = (e) => {
      if (!m.relay) read(e, true)
    }
  let notice = ''
  const loop = setInterval(
    () => {
      const now = performance.now(),
        silence = now - last
      if (silence > 18000) return lost()
      if (!m.relay && r.backup && silence > 3200) recover()
      state.reconnecting = silence > 1750
      if (state.reconnecting && started && !r.coop && m.netReady) {
        // Keep the transport running while the simulation is stopped. This
        // prevents hits on a frozen peer and racing the clock during recovery.
        m.netReady = false
        m.clear()
      }
      const text = state.reconnecting
        ? 'Reconnecting…'
        : !m.relay && state.loss >= 6
          ? state.loss + '% movement loss'
          : ''
      if (text !== notice && typeof document !== 'undefined') {
        notice = text
        const warning = document.getElementById('netWarning') || document.createElement('div')
        warning.id = 'netWarning'
        warning.textContent = text
        if (text) document.getElementById('hud')?.append(warning)
        else warning.remove()
      }
      if (ch.readyState !== 'open' || ch.bufferedAmount > 24000) return
      if (!started) write(hello)
      else {
        const motion = !m.relay && r.motion?.readyState === 'open' ? r.motion : ch
        // Keep at most a few old poses queued. Reliable events are independent
        // and the next tick samples the newest position once the channel drains.
        if (motion.bufferedAmount < (r.coop ? 1536 : 256)) {
          const frame = snapshot()
          if (frame)
            try {
              motion.send(JSON.stringify([...frame, ++seq, m.ping]))
            } catch {}
        }
      }
      if (now - ping > 1000) {
        ping = now
        for (const stamp of probes) if (now - stamp > 18000) probes.delete(stamp)
        probes.add(now)
        write(JSON.stringify(['ping', now]))
      }
    },
    m.relay ? 32 : 20,
  )
  write(hello)
  return { send, close }
}

// Only quantize the remote render pose. Keep the authoritative clock,
// local aim and hit calculations at full precision.
const millimetres = (v: number) => Math.round(v * 1000) / 1000
const radians = (v: number) => Math.round(v * 100000) / 100000

// Sample movement at the simulation tick rate between network frames. LAN,
// direct and relayed duels use the same prediction limits and collision tests.
type Pose = Pick<Match['player'], 'x' | 'y' | 'z' | 'yaw' | 'pitch' | 'eye' | 'vx' | 'vy' | 'vz' | 'ground'> & { climbing?:boolean }
export function smoothRemote(m: Match) {
  const b = m.actors[1]
  let target: Pose | undefined,
    age = 0
  m.netTick = (dt) => {
    b.lastX = b.x
    b.lastY = b.y
    b.lastZ = b.z
    const p = target
    if (!p || !b.hp) return
    age += dt
    // Extrapolate by a bounded fraction of RTT. Never predict through cover.
    const transit = Math.min(.05, Math.max(0,m.ping || 0)*.0005)
    const lead = Math.min(age + transit, m.relay ? 0.1 : 0.06)
    const tx = p.x + p.vx * lead,
      tz = p.z + p.vz * lead
    const field = m.field
    // The floor probe must start at the received height. A bridge can have
    // two valid walking surfaces at identical horizontal coordinates.
    const floor = field.floor(tx, tz, p.y + (p.ground ? field.stepHeight : 0.001))
    const height = p.climbing ? p.y : p.ground ? floor : Math.max(floor, p.y + p.vy * lead - 0.5 * gravity * lead * lead)
    const clear =
      (!p.ground || Math.abs(floor - p.y) <= field.stepHeight + 0.001) &&
      field.free(tx, tz, height, 0.33, p.eye + 0.17)
    const y = clear ? height : p.y
    const turn = p.yaw - b.yaw
    const t = 1 - Math.exp(-dt * (m.relay ? 30 : 65))
    b.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * t
    b.pitch += (p.pitch - b.pitch) * t
    b.eye += (p.eye - b.eye) * t
    b.x += ((clear ? tx : p.x) - b.x) * t
    b.z += ((clear ? tz : p.z) - b.z) * t
    b.y += (y - b.y) * t
    if (Math.abs(y - b.y) < 0.001) b.y = y
  }
  return (pose?: Pose) => {
    target = pose
    age = 0
    if (pose) {
      b.vx = pose.vx
      b.vy = pose.vy
      b.vz = pose.vz
      b.ground = pose.ground
    }
  }
}
export function connectMatch(m: Match, r: Room, name: string, quit: () => void) {
  const host = !r.side,
    a = m.player,
    b = m.actors[1]
  a.alias = name
  b.alias = r.rival
  const update = smoothRemote(m)
  let vertical = false, lanes = false
  function reset() {
    update()

    m.reset()
    // Older peers use the original round index. Both players must agree.
    const pair = lanes ? duelSpawn(m.field, m.round) : m.field.pairs[(m.round - 1) % m.field.pairs.length]
    const sign = host ? 1 : -1
    const x = sign * pair.x,
      z = sign * pair.z
    a.spawn({ x, z, y: m.field.floor(x, z) })
    b.spawn({ x: -x, z: -z, y: m.field.floor(-x, -z) })
  }
  function hit(id: number, head: boolean, amount: number, slot: number, rifle?: boolean) {
    if (!a.hp || !b.hp || m.wait || m.over || !m.netReady) return
    if (!Number.isFinite(amount) || amount <= 0 || amount > 500 || ![0, 1, 2].includes(slot)) return
    if(m.duelRule && slot!==m.duelRule-1)return
    // An acknowledgment can arrive after a weapon switch. Echo the shot-time category.
    m.applyHit(id, head, amount, slot, rifle)
    if (host) link.send(['hit', m.round, 1 - id, head, amount, slot, rifle])
  }
  m.netHit = (head, n, slot) => {
    if (host) hit(0, head, n, slot)
    else link.send(['shot', m.round, head, n, slot, slot === 0 && m.loadout[0]?.category === 'Rifles'])
  }
  m.utility.send=packet=>link.send(['utility',m.round,...packet])
  if(host)m.utility.blast=(id,n)=>{
    m.applyHit(id,false,n,4,false)
    link.send(['blast',m.round,1-id,n])
  }
  let lastCut=-Infinity
  m.netRound = () => {
    if (host) {
      link.send(['round', ++m.round])
      reset()
    }
  }

  const link = linkPeer(
    m,
    r,
    quit,
    (d) => {
      if (!host && d[0] === 'round' && d[1] === m.round + 1) {
        m.round++
        reset()
        return
      }
      if (d[1] !== m.round) return
      if(m.utility.peer && !m.duelRule && !m.wait && b.hp && a.hp) {
        if(d[0]==='utility'){
          if(d[2]!==3)m.utility.throw(m,d[2],d.slice(3))
          else if(m.utility.clouds.length && d.length===6 && d.slice(3).every(Number.isFinite) &&
                  Math.abs(Math.hypot(d[3],d[4],d[5])-1)<.001 && m.elapsed-lastCut>=.035){
            lastCut=m.elapsed
            m.utility.perforate(m,b,d[3],d[4],d[5],m.field.cover(b.x,b.view,b.z,d[3],d[4],d[5]),false)
          }
        }
        if(!host && d[0]==='blast' && (d[2]===0||d[2]===1)&&Number.isInteger(d[3])&&d[3]>0&&d[3]<=95){
          m.applyHit(d[2],false,d[3],4,false)
        }
      }
      if (d[0] === 'shot' && host) hit(1, !!d[2], d[3], d[4], typeof d[5] === 'boolean' ? d[5] : undefined)
      if (d[0] === 'hit' && !host && (d[2] === 0 || d[2] === 1))
        hit(d[2], !!d[3], d[4], d[5], typeof d[6] === 'boolean' ? d[6] : undefined)
      if (
        d[0] === 'pos' &&
        (d.length === 14 ||
          (d.length === 16 &&
            Number.isFinite(d[14]) &&
            Math.abs(d[14]) < 100 &&
            (d[15] === 1 || d[15] === 0 || d[15] === 2))) &&
        d.slice(2, 14).every((v) => Number.isFinite(v) && Math.abs(v) < 100000)
      ) {
        if (b.hp) {
          const [, , x, y, z, yaw, pitch, eye, vx, vz, walk, flash, shield, , vy = 0, ground = 1] = d
          update({ x, y, z, yaw, pitch, eye, vx, vy, vz, ground: ground === 1, climbing:ground===2 })
          b.walk = walk
          b.flash = flash
          b.shield = shield
        }
        if (!host && !m.wait) {
          m.clock = d[13]
          if (m.clock <= 0) m.endRound('Time expired')
        }
      }
    },
    () => [
      'pos',
      m.round,
      millimetres(a.x),
      millimetres(a.y),
      millimetres(a.z),
      radians(a.yaw),
      radians(a.pitch),
      millimetres(a.eye),
      millimetres(a.vx),
      millimetres(a.vz),
      millimetres(a.walk),
      millimetres(a.flash),
      a.shield,
      host ? m.clock : 0,
      // Older clients accept only the base pose. Negotiate the extension.
      ...(vertical ? [millimetres(a.vy), a.ladder>=0?2:Number(a.ground)] : []),
    ],
    (enabled, rotate) => {
      vertical = enabled
      lanes = rotate
      reset()
    },
  )
  return link.close
}
// Fallback for networks where direct WebRTC cannot connect. Acknowledge
// ordered events and replace obsolete position samples before each update.
export class Relay {
  timer?: ReturnType<typeof setTimeout>
  failures = 0
  urgent = false
  readyState = 'open'
  bufferedAmount = 0
  onmessage?: (ev: { data: string }) => void
  onclose?: () => void
  pending: [number, string][] = []
  seq = 0
  ack = 0
  lastPos = ''
  pos = ''
  constructor(
    public id: string,
    public host: boolean,
    private api: (path: string, data: unknown) => Promise<{ msg?: string }>,
  ) {}
  send(s: string) {
    const kind = JSON.parse(s)[0]
    if (kind === 'pos') {
      this.pos = s
      return
    }
    if (kind === 'ready' && this.pending.some(([, v]) => v === s)) return
    this.pending.push([++this.seq, s])
    if (kind === 'ready' || kind === 'ping') return
    this.urgent = true
    if (this.timer !== undefined) {
      clearTimeout(this.timer)
      this.timer = setTimeout(() => this.poll(), 0)
    }
  }
  close() {
    if (this.readyState === 'closed') return
    this.readyState = 'closed'
    clearTimeout(this.timer)
    void this.api('close', { code: this.id }).catch(() => {})
  }
  async poll() {
    if (this.readyState !== 'open') return
    this.timer = undefined
    this.urgent = false
    const start = performance.now()
    try {
      const result = await this.api('pipe', {
        code: this.id,
        host: this.host,
        payload: JSON.stringify([this.ack, this.pending.slice(0, 32), this.pos]),
      })
      if (this.readyState !== 'open') return
      this.failures = 0
      if (result.msg) {
        const [ack, batch, pos] = JSON.parse(result.msg)
        this.pending = this.pending.filter(([i]) => i > ack)
        for (const [i, data] of batch)
          if (this.readyState === 'open' && i === this.ack + 1) {
            this.ack = i
            this.onmessage?.({ data })
          }
        if (pos && pos !== this.lastPos) {
          this.lastPos = pos
          this.onmessage?.({ data: pos })
        }
      }
    } catch {
      // Keep retrying for the same grace period as the peer watchdog.
      if (++this.failures >= 20) {
        this.onclose?.()
        return
      }
    }
    if (this.readyState !== 'open') return
    const delay = this.failures
      ? Math.min(1200, 80 * 2 ** this.failures)
      : this.urgent
        ? 0
        : Math.max(5, 90 - (performance.now() - start))
    this.timer = setTimeout(() => this.poll(), delay)
  }
}
