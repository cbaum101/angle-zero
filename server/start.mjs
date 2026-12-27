import { maps } from '../src/field.ts'
import http from 'node:http'
import { readFile } from 'node:fs/promises'
import { randomBytes } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { WebSocketServer } from 'ws'
import { Duel } from './duel.mjs'

export function start(port = 8788, host = '127.0.0.1') {
  const website = http.createServer(async (req, res) => {
    // Only serve the built game. Never serve the source tree or user data.
    const route = req.url.split('?')[0]
    const file = route === '/' ? 'index.html' : route.slice(1)
    if (!/^(index\.html|version\.json|assets\/[\w.-]+\.[\w]+)$/.test(file)) return res.writeHead(404).end()
    try {
      const bytes = await readFile(new URL('../online/' + file, import.meta.url))
      const mime = {
        html: 'text/html',
        js: 'text/javascript',
        css: 'text/css',
        json: 'application/json',
        webp: 'image/webp',
        mp3: 'audio/mpeg',
        woff2: 'font/woff2',
      }
      res
        .writeHead(200, { 'Content-Type': mime[file.split('.').pop()] || 'application/octet-stream' })
        .end(bytes)
    } catch {
      res.writeHead(404).end()
    }
  })
  const rooms = new Map()
  const wss = new WebSocketServer({
    server: website,
    path: '/duel',
    maxPayload: 2048,
    perMessageDeflate: false,
    verifyClient: ({ origin, req }) =>
      !origin || origin === 'http://' + req.headers.host || origin === 'https://' + req.headers.host,
  })
  const send = (ws, d) => {
    if (ws.readyState === 1) ws.send(JSON.stringify(d))
  }
  function stop(room) {
    if (!rooms.delete(room.code)) return
    for (const ws of room.clients) ws.close()
  }
  wss.on('connection', (ws) => {
    if (wss.clients.size > 32) return ws.close()
    let room
    const error = (message) => {
      send(ws, { type: 'error', message })
      ws.close()
    }
    ws.last = Date.now()
    ws.period = ws.last
    ws.count = 0
    ws.on('error', () => ws.terminate())
    ws.on('close', () => {
      if (room) stop(room)
    })
    ws.on('pong', (data) => {
      if (room?.game && String(data) === ws.challenge)
        room.game.ping[ws.side] = Math.max(1, Date.now() - Number(ws.challenge))
    })
    ws.on('message', (data, binary) => {
      if (binary || ws.readyState !== 1) return ws.close()
      const now = Date.now()
      if (now - ws.period >= 1000) {
        ws.period = now
        ws.count = 0
      }
      if (++ws.count > 160) return error('Message rate exceeded')
      let d
      try {
        d = JSON.parse(data)
      } catch {
        return error('Invalid message')
      }
      if (!d || typeof d !== 'object') return error('Invalid packet')
      ws.last = now
      if (!room) {
        if (typeof d.name !== 'string' || !/^[A-Za-z0-9_]{1,18}$/.test(d.name))
          return error('Invalid nickname')
        if (d.type === 'host' && Number.isInteger(d.map) && maps[d.map]) {
          const code = randomBytes(4).toString('hex').toUpperCase()
          room = { code, map: d.map, clients: [], expires: now + 180000 }
          rooms.set(code, room)
        } else if (d.type === 'join') {
          const other = rooms.get(d.code)
          if (!other || other.clients.length !== 1) return error('Room not available')
          room = other
        } else return error('Choose host or join')
        ws.side = room.clients.length
        ws.name = d.name
        room.clients.push(ws)
        send(ws, { type: 'room', side: ws.side, map: room.map, code: room.code })
        if (room.clients.length === 2) {
          room.broadcast = (packet) => room.clients.forEach((c) => send(c, packet))
          for (const c of room.clients)
            send(c, { type: 'start', map: room.map, names: room.clients.map((p) => p.name), side: c.side })
          room.expires = now + 90000
        }
        return
      }
      if (d.type === 'ping' && Number.isFinite(d.stamp)) return send(ws, { type: 'pong', stamp: d.stamp })
      if (d.type === 'ready' && !room.game && room.clients.length === 2) {
        ws.ready = true
        if (room.clients.every((c) => c.ready)) {
          room.game = new Duel(room.map, room.broadcast)
          room.broadcast(room.game.state())
        }
      } else if (d.type === 'input' && room.game) room.game.input(ws.side, d)
    })
  })
  let last = performance.now(),
    lag = 0,
    next = 0
  const timer = setInterval(() => {
    const now = performance.now(),
      time = Date.now()
    lag += Math.min(now - last, 100)
    last = now
    const steps = Math.floor((lag * 120) / 1000)
    lag -= (steps * 1000) / 120
    for (const c of wss.clients) {
      if (!c.name && time - c.last > 10000) c.terminate()
      if (time >= next && c.readyState === 1) {
        c.challenge = String(time)
        c.ping(c.challenge)
      }
    }
    if (time >= next) next = time + 1000
    for (const r of rooms.values()) {
      const game = r.game
      if (!game) {
        if (time > r.expires) stop(r)
        continue
      }
      if (r.clients.some((c) => time - c.last > 20000 || c.bufferedAmount > 262144)) {
        stop(r)
        continue
      }
      const before = game.tick
      for (let i = 0; i < steps; i++) game.advance()
      const finished = game.games[0].over
      if (
        finished ||
        (Math.floor(before / 4) !== Math.floor(game.tick / 4) &&
          r.clients.every((c) => c.bufferedAmount < 8192))
      )
        r.broadcast(game.state())
      if (finished) stop(r)
    }
  }, 8)
  website.listen(port, host)
  return {
    website,
    rooms,
    close() {
      clearInterval(timer)
      for (const c of wss.clients) c.terminate()
      wss.close()
      website.close()
    },
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const host = process.env.HOST || '127.0.0.1',
    port = Number(process.env.PORT || 8788)
  start(port, host).website.on('listening', () =>
    console.log('ANGLE ZERO duel server http://' + host + ':' + port),
  )
}
