import { ladders } from './ladder.ts'
import { maps } from './field.ts'
import type { Match } from './sim'
import { smoothRemote, type Room } from './transport.ts'

const nickname = /^[a-zA-Z0-9_]{1,18}$/
export function dedicated(s: HTMLElement, deploy: (room: Room) => void) {
  const d = document.createElement('details')
  d.innerHTML =
    '<summary>Dedicated 1v1 · LAN</summary><p>Both players must open the same self-hosted game server. Use a nickname, no login required.</p><div class="roomCols"><label>Nickname<input maxlength="18" placeholder="Player"></label><label>Map<select>' +
    maps.map((map, i) => `<option value="${i}">${map}</option>`).join('') +
    '</select></label></div><button>Host dedicated duel</button><div class="roomCols"><label>Room code<input maxlength="8" placeholder="8 characters"></label><button>Join dedicated duel</button></div><p role="status"></p>'
  s.append(d)
  const [name, key] = d.querySelectorAll('input')
  const [host, join] = d.querySelectorAll('button')
  const out = d.querySelector('[role=status]')!
  const dialog = s.closest('dialog')
  let ws: WebSocket | undefined
  dialog?.addEventListener('close', () => ws?.close(), { once: true })
  function connect(create: boolean) {
    const id = name.value.trim() || 'Player',
      code = key.value.trim().toUpperCase()
    if (!nickname.test(id)) {
      out.textContent = 'Use letters, digits or underscores.'
      return
    }
    if (!create && !/^[A-F0-9]{8}$/.test(code)) {
      out.textContent = 'Enter the eight-character room code.'
      return
    }
    host.disabled = join.disabled = true
    const socket = (ws = new WebSocket(
      (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/duel',
    ))
    out.textContent = 'Connecting…'
    let error = ''
    const timeout = setTimeout(() => socket.close(), 10000)
    socket.onopen = () =>
      socket.send(
        JSON.stringify({
          type: create ? 'host' : 'join',
          code,
          name: id,
          map: Number(d.querySelector('select')!.value),
        }),
      )
    socket.onmessage = (e) => {
      let data
      try {
        data = JSON.parse(e.data)
      } catch {
        return socket.close()
      }
      if (!data) return socket.close()
      if (data.type === 'error') {
        error = String(data.message)
        socket.close()
        return
      }
      if (data.type === 'room') {
        clearTimeout(timeout)
        key.value = String(data.code)
        out.textContent = 'Share code ' + key.value + ' · Waiting for opponent'
      } else if (
        data.type === 'start' &&
        [0, 1].includes(data.side) &&
        Number.isInteger(data.map) &&
        !!maps[data.map] &&
        Array.isArray(data.names) &&
        data.names.length === 2 &&
        data.names.every((n: unknown) => typeof n === 'string' && nickname.test(n))
      ) {
        if (!d.isConnected || !dialog?.open) return socket.close()
        ws = undefined
        const { map, side, names } = data
        localNames.set(socket, names[side])
        deploy({ map, side, rival: names[1 - side], dedicated: socket })
      }
    }
    socket.onclose = () => {
      clearTimeout(timeout)
      host.disabled = join.disabled = false
      out.textContent = error || 'Server unavailable or room closed. Open the LAN host’s game URL.'
    }
  }
  host.onclick = () => connect(true)
  join.onclick = () => connect(false)
}
const localNames = new WeakMap<WebSocket, string>()
export function linkDedicated(m: Match, r: Room, quit: () => void) {
  const ws = r.dedicated!,
    side = r.side
  const a = m.player,
    b = m.actors[1]
  a.alias = localNames.get(ws)
  b.alias = r.rival
  m.online = true
  m.netReady = false
  m.netHit = () => {}
  m.netRound = () => {}
  let seq = 0,
    closed = false,
    last = performance.now()
  const pending = { tap: false, altTap: false, reload: false }
  let reloadSeq = 0
  m.netPress = pending
  function send() {
    if (!m.netReady || m.over || ws.readyState !== 1 || ws.bufferedAmount > 8192) return
    ws.send(
      JSON.stringify({
        type: 'input',
        seq: ++seq,
        round: m.round,
        keys: [...m.keys].slice(0, 16),
        jump: a.hp && !m.wait ? m.netJump : undefined,
        yaw: a.yaw,
        pitch: a.pitch,
        slot: m.slot,
        weapon: m.loadout[m.slot]?.id,
        // A request is distinct from the progress of the reload animation.
        reload: pending.reload,
        primary: m.primary,
        secondary: m.secondary,
        tap: pending.tap,
        altTap: pending.altTap,
      }),
    )
    if (pending.reload) reloadSeq = seq
    pending.tap = pending.altTap = pending.reload = false
    m.netJump = undefined
  }
  const timer = setInterval(() => {
    if (performance.now() - last > (m.netReady ? 20000 : 90000)) {
      lost()
      return
    }
    send()
  }, 20)
  function close() {
    if (closed) return
    closed = true
    clearInterval(timer)
    m.netPress = undefined
    m.netTick = undefined
    ws.close()
  }
  function lost() {
    if (closed) return
    close()
    if (!m.over) quit()
  }
  ws.onclose = lost
  const update = smoothRemote(m)
  let tick = -1
  ws.onmessage = (e) => {
    let d
    try {
      d = JSON.parse(e.data)
    } catch {
      return lost()
    }
    if (!d) return lost()
    if (closed || m.over) return
    last = performance.now()
    if (
      d.type === 'hit' &&
      d.round === m.round &&
      [0, 1].includes(d.side) &&
      [0, 1, 2].includes(d.slot) &&
      Number.isFinite(d.amount) &&
      d.amount > 0 &&
      d.amount <= 500
    ) {
      m.applyHit(Number(d.side !== side), !!d.head, d.amount, d.slot)
      return
    }
    if (
      d.type !== 'state' ||
      !Number.isSafeInteger(d.tick) ||
      d.tick <= tick ||
      !Array.isArray(d.players) ||
      d.players.length !== 2
    )
      return
    const fresh = tick === -1 || m.round !== d.round
    tick = d.tick
    if (fresh) {
      reloadSeq = 0
      m.round = d.round
      m.reset()
    }
    const own = d.players[side],
      other = d.players[1 - side]
    for (const [actor, p] of [
      [a, own],
      [b, other],
    ] as const) {
      if (
        !p ||
        typeof p.ground !== 'boolean' ||
        ![
          p.x,
          p.z,
          p.y,
          p.yaw,
          p.pitch,
          p.vx,
          p.vy,
          p.vz,
          p.eye,
          p.flash,
          p.dead,
          p.shield,
          p.hp,
          p.kills,
          p.deaths,
        ].every(Number.isFinite)
      )
        return lost()
      const gap = Math.hypot(actor.x - p.x, actor.z - p.z)
      const snap = fresh || gap > 1.25
      const remote = actor === b
      if (remote) update(p)
      else if((snap||gap>.45||Math.abs(actor.y-p.y)>.5) && Number.isInteger(p.ladder)){
        actor.ladder=ladders[p.ladder]?.map===m.map?p.ladder:-1
        actor.ladderSign=p.ladderSign===-1?-1:1
      }
      if (snap || (!remote && gap > 0.2)) {
        const factor = snap ? 1 : 0.35
        actor.lastX = actor.x += factor * (p.x - actor.x)
        actor.lastZ = actor.z += factor * (p.z - actor.z)
      }
      // Preserve immediate jump input during a normal network round trip.
      // A denied jump or stale landing still reconciles with no X/Z drift.
      const heightError = Math.abs(actor.y - p.y)
      const correctHeight =
        !remote &&
        heightError > 0.23 &&
        (p.ground ? actor.vy <= 0 : !actor.ground && Math.sign(actor.vy) === Math.sign(p.vy))
      if (snap || correctHeight) {
        actor.lastY = actor.y = p.y
        actor.vy = p.vy
        actor.ground = p.ground
      }
      // Correct local position immediately, but never replay an old look
      // direction over fresh mouse input during the same life.
      if (fresh || (remote && snap)) {
        actor.yaw = p.yaw
        actor.pitch = p.pitch
      }
      if (snap) {
        actor.eye = p.eye
        actor.vx = p.vx
        actor.vy = p.vy
        actor.vz = p.vz
        actor.ground = p.ground
      }
      actor.hp = p.hp
      actor.kills = p.kills
      actor.deaths = p.deaths
      actor.shield = p.shield
      actor.flash = p.flash
      actor.dead = p.dead
    }
    m.clock = d.clock
    m.wait = d.wait
    m.elapsed = d.elapsed
    m.banner = String(d.banner)
    m.ping = own.ping
    m.rivalPing = other.ping
    m.shots = own.shots
    m.hits = own.hits
    m.headKills = own.headKills
    m.bestStreak = own.bestStreak
    if (Number.isSafeInteger(own.rifleKills)) m.rifleKills = own.rifleKills
    if (own.slot === m.slot && Array.isArray(own.ammo) && Array.isArray(own.reserve)) {
      m.ammo = own.ammo
      m.reserve = own.reserve
      // Zero is authoritative too, once the server has consumed our request.
      if (!pending.reload && own.seq >= reloadSeq) m.reload = own.reload
    }
    m.netReady = true
    if (d.over) {
      m.finish()
      close()
    } else if (fresh) send()
  }
  ws.send('{"type":"ready"}')
  return close
}
