import {maps} from './field'
import {survivalSites} from './depot'
const arenas=maps.map((name,i)=>`<option value="${i}">${name}</option>`).join('')
import { dedicated, linkDedicated } from './dedicated'
import { validPicture } from './avatar'
import { api, verify, playerName } from './account'
import { connectMatch, Relay, type Room } from './transport'
import type { Match } from './sim'
export type { Room }
export function linkMatch(m: Match, room: Room, quit: () => void) {
  if (room.dedicated) return linkDedicated(m, room, quit)
  return connectMatch(m, room, playerName(), quit)
}
function direct() {
  try {
    return new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }] })
  } catch {
    return undefined
  }
}

const rooms = document.createElement('dialog')
rooms.id = 'rooms'
document.body.append(rooms)
const by = (id: string) => document.getElementById(id) as HTMLButtonElement
let attempt = 0
let pc: RTCPeerConnection | undefined,
  code = '',
  timer = 0
function stop() {
  ++attempt
  clearTimeout(timer)
  if (code) void api('close', { code }).catch(() => {})
  code = ''
  pc?.close()
  pc = undefined
}
rooms.onclose = stop
type MatchInfo = Pick<Room, 'rival' | 'side' | 'coop' | 'map' | 'rule'>
let previous: MatchInfo | undefined
let show: (coop: boolean, again?: MatchInfo) => void
export function openCoop(site = 0) {
  show(true)
  if (document.getElementById('duelMap')) by('duelMap').value = String(site)
}
export function rematch(map?: number, rule?: number) {
  if (previous && !previous.coop && map !== undefined) return show(false, { ...previous, map, rule })
  show(!!previous?.coop, previous)
}
const valid = (name: string) => /^[a-z0-9_]{3,18}$/.test(name) && name !== playerName()
export function lobby(deploy: (r: Room) => void) {
  by('duel').hidden = location.protocol === 'file:'
  by('duel').onclick = () => show(false)
  show = (coop, again) => {
    rooms.innerHTML =
      '<small>PRIVATE ROOM　 /　 2 PLAYERS</small><h2>Play with a friend</h2><p>Players share profile photos. Direct connections share network addresses, so only play with people you trust. A relay takes over if needed.</p><section></section><output></output><button id="cancelRoom">Back</button>'
    rooms.showModal()
    const s = rooms.querySelector('section')!,
      out = rooms.querySelector('output')!
    by('cancelRoom').onclick = () => rooms.close()
    const attachServer = () =>
      dedicated(s, (room) => {
        previous = undefined
        rooms.close()
        deploy(room)
      })
    if (!playerName()) {
      s.innerHTML =
        '<p>Log in or register to create or join a room.</p><button id="loginRoom">Log in</button><button id="regRoom">Register</button>'
      attachServer()
      by('loginRoom').onclick = () => {
        rooms.close()
        by('account').click()
      }
      by('regRoom').onclick = () => {
        rooms.close()
        by('newProfile').click()
      }
      return
    }
    s.innerHTML = `<div id="roomInvites"></div>
      <div class="roomCols"><label>Mode<select id="duelMode"><option value="duel">1v1 · First to 13</option><option value="awp">1v1 · AWP only</option><option value="deagle">1v1 · Deagle only</option><option value="coop">Zombies · Co-op</option></select></label>
      <label>Map<select id="duelMap"><option value="0">Crossline</option><option value="1">Relay Yard</option></select></label></div>
      <button id="hostRoom">Create room</button>
      <details id="friends"><summary>Friends &amp; invites</summary>
      <p>Saved on this device. Your friend can accept an invite here in Multiplayer.</p>
      <div class="roomCols"><input aria-label="Friend username" id="newFriend" maxlength="18" placeholder="Username"><button id="addFriend">Add friend</button></div>
      <div id="friendRows"></div></details>
      <div class="roomCols"><label>Join by code<input id="roomKey" maxlength="8" placeholder="8 characters"></label><button id="joinRoom">Join room</button></div>`
    attachServer()
    by('duelMode').value = coop ? 'coop' : ['duel','awp','deagle'][again?.rule??0]
    const updateMap = () => {
      const selected = by('duelMode').value === 'coop'
      by('duelMap').innerHTML = selected
        ? survivalSites.map((name,i)=>`<option value="${i}">${name}</option>`).join('')
        : arenas
      by('duelMap').disabled = false
    }
    by('duelMode').onchange = updateMap
    updateMap()
    if (again) by('duelMap').value = String(again.map)
    const keyName = 'az-friends-' + playerName()
    let friends: string[] = []
    try {
      friends = JSON.parse(localStorage.getItem(keyName) || '[]')
        .filter((x: unknown) => typeof x === 'string' && valid(x))
        .slice(0, 32)
    } catch {}
    function friendRows() {
      const rows = by('friendRows')
      rows.replaceChildren()
      for (const name of friends) {
        const row = document.createElement('div')
        const invite = document.createElement('button'),
          remove = document.createElement('button')
        invite.textContent = 'Invite'
        remove.textContent = 'Remove'
        row.append(name, invite, remove)
        invite.onclick = () => void connect(true, name)
        remove.onclick = () => {
          friends = friends.filter((f) => f !== name)
          save()
        }
        rows.append(row)
      }
    }
    function save() {
      try {
        localStorage.setItem(keyName, JSON.stringify(friends))
      } catch {
        out.textContent = 'Device storage unavailable.'
      }
      friendRows()
    }
    by('addFriend').onclick = () => {
      const input = by('newFriend'),
        name = input.value.trim().toLowerCase()
      if (!valid(name)) {
        out.textContent = 'Enter another player’s username.'
        return
      }
      if (!friends.includes(name) && friends.length >= 32) {
        out.textContent = 'Remove a friend before adding another.'
        return
      }
      friends = [name, ...friends.filter((f) => f !== name)]
      input.value = ''
      out.textContent = ''
      save()
    }
    friendRows()
    const list = by('roomInvites')
    const expiry = Date.now() + 180000
    async function inbox() {
      if (!list.isConnected || !rooms.open) return
      try {
        const { invites } = await api('inbox')
        if (!list.isConnected || !rooms.open) return
        list.replaceChildren()
        for (const info of invites) {
          if (!valid(info.host) || !/^[A-F0-9]{8}$/.test(info.code)) continue
          if (
            again &&
            again.side &&
            info.host === again.rival &&
            info.coop === !!again.coop &&
            info.map === again.map &&
            (info.rule ?? 0) === (again.rule ?? 0)
          ) {
            by('roomKey').value = info.code
            return void connect(false)
          }
          const accept = document.createElement('button')
          accept.textContent =
            'Join ' +
            info.host +
            ' · ' +
            (info.coop ? 'Zombies' : ['1v1', 'AWP only', 'Deagle only'][info.rule ?? 0]) +
            ' · ' +
            (info.coop ? survivalSites[info.map] : maps[info.map])
          accept.onclick = () => {
            by('roomKey').value = info.code
            void connect(false)
          }
          list.append(accept)
        }
      } catch {}
      if (list.isConnected && rooms.open) {
        if (Date.now() < expiry) timer = window.setTimeout(inbox, again ? 1300 : 4000)
        else out.textContent = 'Invite check expired. Reopen Multiplayer to refresh.'
      }
    }
    async function connect(host: boolean, invite = '') {
      coop = by('duelMode').value === 'coop'
      let portrait = ''
      const key = by('roomKey').value.trim().toUpperCase()
      if (!host && !/^[A-F0-9]{8}$/.test(key)) {
        out.textContent = 'Enter the eight characters from your friend.'
        return
      }
      let rule = Math.max(0,['duel','awp','deagle'].indexOf(by('duelMode').value)), region='', map = Number(by('duelMap').value),
        rival = ''
      clearTimeout(timer)
      function start(room: Room) {
        previous = { rival, side: room.side, map, coop, rule }
        deploy({ ...room, coop, portrait, rule, region })
      }
      const current = ++attempt
      const conn = (pc = direct())
      let motion: RTCDataChannel | undefined
      function setupMotion() {
        // Both ends create the same out-of-band channel. No ondatachannel race.
        motion = conn?.createDataChannel('motion', {
          negotiated: true,
          id: 20,
          ordered: false,
          maxRetransmits: 0,
        })
      }
      const active = () => current === attempt && rooms.open
      const fail = (e: Error) => {
        if (active()) {
          stop()
          s.innerHTML = ''
          out.textContent = e.message + ' Close and try again.'
        }
      }
      s.innerHTML = ''
      out.textContent = 'Connecting…'
      const opened = (ch: RTCDataChannel) => {
        const deployDirect = () => {
          if (!active()) return
          if (!/^[a-z0-9_]{3,18}$/.test(rival)) return fail(Error('Invalid opponent.'))
          pc = undefined
          clearTimeout(timer)
          rooms.close()
          const backup = new Relay(host ? code : key, host, api)
          code = ''
          start({ backup, pc: conn, motion, channel: ch, map, side: host ? 0 : 1, rival })
        }
        if (ch.readyState === 'open') deployDirect()
        else ch.onopen = deployDirect
      }
      const send = async (desc: RTCSessionDescriptionInit) => {
        if (!conn) return 'relay'
        await conn.setLocalDescription(desc)
        if (conn.iceGatheringState !== 'complete')
          await new Promise<void>((resolve) => {
            conn.onicegatheringstatechange = () => {
              if (conn.iceGatheringState === 'complete') resolve()
            }
            setTimeout(resolve, 1800)
          })
        if (!active()) throw Error('Cancelled.')
        return conn.localDescription!.sdp
      }
      function relay() {
        if (!active()) return
        pc = undefined
        clearTimeout(timer)
        conn?.close()
        const id = host ? code : key
        code = ''
        rooms.close()
        const channel = new Relay(id, host, api)
        start({ channel, map, side: host ? 0 : 1, rival })
        channel.poll()
      }
      function deadline() {
        clearTimeout(timer)
        timer = window.setTimeout(() => relay(), host ? 5200 : 8500)
      }
      try {
        await verify()
        if (!active()) return
        if (host) {
          let offer = 'relay'
          if (conn) {
            try {
              setupMotion()
              opened(conn.createDataChannel('duel'))
              offer = await send(await conn.createOffer())
            } catch {
              if (!active()) return
              conn.close()
            }
          }
          const answer = await api('host', { map, coop, rule, invite, sdp: offer })
          if (!active()) return
          region=answer.region||''
          code = answer.code
          s.innerHTML =
            '<p>Share this code with one friend. Valid for 3 minutes.</p><strong>' +
            code +
            '</strong><button id="copyRoom">Copy code</button>'
          by('copyRoom').onclick = () =>
            navigator.clipboard
              .writeText(code)
              .then(() => (by('copyRoom').textContent = 'Copied'))
              .catch(() => (out.textContent = 'Select the code to copy it.'))
          if (invite)
            s.querySelector('p')!.textContent = 'Private invite for ' + invite + ' · valid for 3 minutes.'
          out.textContent = invite
            ? 'Waiting for ' + invite + ' to accept in Multiplayer…'
            : 'Waiting for your friend…'
          async function poll() {
            if (!active()) return
            try {
              const r = await api('wait', { code })
              if (!active()) return
              if (!r.answer) {
                timer = window.setTimeout(poll, 650)
                return
              }
              rival = r.guest
              portrait = validPicture(r.portrait)
              out.textContent = 'Connecting to ' + rival + '…'
              if (!conn || r.answer === 'relay' || offer === 'relay') return relay()
              deadline()
              await conn.setRemoteDescription({ type: 'answer', sdp: r.answer }).catch(relay)
            } catch (e) {
              fail(e as Error)
            }
          }
          void poll()
        } else {
          const r = await api('offer', { code: key })
          if (!active()) return
          coop = !!r.coop
          if(!Number.isInteger(r.map)||!(coop?survivalSites:maps)[r.map])return fail(Error('Update the game to join this map.'))
          rule=r.rule??0; region=r.region||''
          map = r.map
          rival = r.host
          let answer = 'relay'
          if (conn && r.offer !== 'relay') {
            try {
              setupMotion()
              conn.ondatachannel = (e) => {
                if (e.channel.label === 'duel') opened(e.channel)
              }
              await conn.setRemoteDescription({ type: 'offer', sdp: r.offer })
              answer = await send(await conn.createAnswer())
            } catch {
              if (!active()) return
              conn.close()
            }
          }
          if (!active()) return
          const joined = await api('join', { code: key, sdp: answer })
          portrait = validPicture(joined.portrait)
          if (!active()) return
          if (answer === 'relay') relay()
          else deadline()
        }
      } catch (e) {
        fail(e as Error)
      }
    }
    by('hostRoom').onclick = () => void connect(true)
    by('joinRoom').onclick = () => void connect(false)
    if (again && !again.side) void connect(true, again.rival)
    else {
      if (again) out.textContent = 'Waiting for ' + again.rival + ' to request a rematch…'
      void inbox()
    }
  }
}
