import { linkPeer, type Room } from './transport.ts'
import type { Match, Actor } from './sim.ts'
import { distance } from './field.ts'

// Both machines predict their own controls. Only the host advances the horde,
// adjudicates shared damage, starts waves and resolves generator repairs.
export function connectHorde(m: Match, r: Room, name: string, quit: () => void) {
  const h = m.horde!,
    p = m.player,
    b = m.actors[1],
    host = !r.side
  p.alias = name
  b.alias = r.rival
  const targets = new Map<Actor, number[]>()
  let sampleAge = 0
  const round = (x: number) => Math.round(x * 1000) / 1000
  const pose = (a: Actor) => [a.x, a.y, a.z, a.yaw, a.pitch, a.eye, a.vx, a.vz, a.flash].map(round)
  const state = () => [
    h.wave,
    h.power,
    round(h.rest),
    round(h.underAttack),
    h.boss,
    b.hp,
    b.kills,
    b.deaths,
    p.hp,
    p.kills,
    p.deaths,
    m.actors.slice(2).map((a) => [...pose(a), a.hp, round(a.cool), a.kills, a.deaths]),
    h.reserves,
    round(h.windup),
    round(h.rescue),
    h.barricade,
    round(h.rebuild),
  ]
  const valid = (a: unknown, n: number): a is number[] =>
    Array.isArray(a) && a.length === n && a.every((v) => Number.isFinite(v) && Math.abs(v) < 1e5)
  const update = (a: Actor, hp: number, k: number, d: number) => {
    if (a.hp && !hp) a.dead = 0.001
    if (!a.hp && hp) a.dead = 0
    if (a === p && hp < a.hp) {
      m.hurt = 0.55
      m.emit('hurt', p)
    }
    a.hp = hp
    a.kills = k
    a.deaths = d
  }
  function apply(s: any[]) {
    if (
      !Array.isArray(s) ||
      !valid(s.slice(0, 11), 11) ||
      !Number.isInteger(s[0]) ||
      ![0, 2].includes(s[4]) ||
      s[0] < h.wave ||
      (!h.endless && s[0] > 5) ||
      !Array.isArray(s[11]) ||
      s[11].length !== 8 ||
      !s[11].every((a: any) => valid(a, 13))
    )
      return
    const changed = s[0] !== h.wave
    if (changed) {
      h.refill()
      if (!p.hp && s[5]) {
        p.spawn({ x: 2, z: 3 })
        p.yaw = 0
        m.fresh()
      }
    }
    ;[h.wave, h.power, h.rest, h.underAttack, h.boss] = s
    h.reserves = Number.isInteger(s[12]) && s[12] >= 0 && s[12] <= 30 ? s[12] : 0
    h.windup = Number.isFinite(s[13]) && s[13] >= 0 && s[13] <= 1.2 ? s[13] : 0
    if (valid(s.slice(14, 17), 3)) {
      h.rescue = Math.max(0, Math.min(1, s[14]))
      h.barricade = Math.max(0, Math.min(3, s[15] | 0))
      h.rebuild = Math.max(0, Math.min(1, s[16]))
    }
    update(p, s[5], s[6], s[7])
    update(b, s[8], s[9], s[10])
    for (const a of m.actors.slice(2)) {
      const v = s[11][a.id - 2]
      if (changed || !targets.has(a) || (!a.hp && v[9])) {
        a.x = a.lastX = v[0]
        a.y = a.lastY = v[1]
        a.z = a.lastZ = v[2]
      }
      a.alias = h.kind(a.id)
      update(a, v[9], v[11], v[12])
      a.cool = v[10]
      targets.set(a, v)
    }
  }
  let repair = false
  const link = linkPeer(
    m,
    r,
    quit,
    (d) => {
      if (d[0] === 'pos') {
        if (!valid(d[1], 9) || Math.abs(d[1][0]) > 18 || Math.abs(d[1][2]) > 22 || Math.abs(d[1][1]) > 4)
          return
        sampleAge = 0
        targets.set(b, d[1])
        if (!host) apply(d[2])
        else if (valid(d[2], 4)) {
          const [jug, revive, assist, speed] = d[2]
          // Local perk purchases, like wall buys, belong to each client.
          // The host alone changes health, rescue timers and boards.
          if (jug === 1 && !h.partnerJug && b.hp) {
            h.partnerJug = true
            b.hp += 150
          }
          h.partnerRevive = revive === 1
          h.peerAssist = assist === 1
          h.peerSpeed = speed === 1
        }
      } else if (host && d[0] === 'strike' && d[1] === h.wave) {
        const [, , id, head, amount, slot] = d
        if (m.partnerHit(id, !!head, amount, slot))
          link.send(['reward', !!head, !m.actors[id].hp, id === h.boss])
      } else if (!host && d[0] === 'reward') {
        h.reward(d[1], d[2], d[3])
        m.hits++
        if (d[1]) {
          m.heads++
          if (d[2]) m.headKills++
        }
      } else if (host && d[0] === 'repair') {
        const ok = !!b.hp && distance(b, h.station) < 3.4 && h.power < 100
        if (ok) h.power = Math.min(100, h.power + 30)
        link.send(['fixed', ok])
      } else if (!host && d[0] === 'fixed' && repair) {
        repair = false
        if (d[1]) h.say('Generator repaired')
        else {
          h.cash += 250
          h.say('No repair · refunded')
        }
      } else if (!host && d[0] === 'end') {
        apply(d[1])
        m.finish()
        m.victory = d[2] === true
      }
    },
    () =>
      host
        ? ['pos', pose(p), state()]
        : [
            'pos',
            pose(p),
            [+h.perks.has('jug'), +h.perks.has('revive'), +h.assisting, +h.perks.has('speed')],
          ],
  )
  if (host) h.final = () => link.send(['end', state(), m.victory])
  else {
    h.remoteShot = (id, head, amount, slot) => {
      m.marker = head ? 0.23 : 0.13
      m.emit(head ? 'head' : 'hit', p)
      link.send(['strike', h.wave, id, head, amount, slot])
    }
    h.repairRequest = () => {
      if (!repair) {
        repair = true
        h.cash -= 250
        link.send(['repair'])
      }
    }
  }
  m.netTick = (dt) => {
    sampleAge += dt
    const lead = Math.min(sampleAge, m.relay ? 0.09 : 0.045)
    for (const [a, v] of targets) {
      a.lastX = a.x
      a.lastY = a.y
      a.lastZ = a.z
      const t = distance(a, { x: v[0], z: v[2] }) > 3 ? 1 : 1 - Math.exp(-dt * (m.relay ? 24 : 50))
      const x = v[0] + v[6] * lead,
        z = v[2] + v[7] * lead
      const safe = m.field.free(x, z, v[1])
      a.x += ((safe ? x : v[0]) - a.x) * t
      a.y += (v[1] - a.y) * t
      a.z += ((safe ? z : v[2]) - a.z) * t
      const turn = v[3] - a.yaw
      a.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * t
      a.pitch = v[4]
      a.eye = v[5]
      a.vx = v[6]
      a.vz = v[7]
      a.flash = v[8]
    }
  }
  return link.close
}
