import {
  generateRegistrationOptions,
  generateAuthenticationOptions,
  verifyRegistrationResponse,
  verifyAuthenticationResponse,
} from '@simplewebauthn/server'
import { isoBase64URL } from '@simplewebauthn/server/helpers'
const cookie = (k, v, s) =>
  '__Host-' +
  k +
  '=' +
  v +
  '; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=' +
  s
const json = (v, status = 200, c = '') =>
  Response.json(v, {
    status,
    headers: { 'Cache-Control': 'no-store', ...(c ? { 'Set-Cookie': c } : {}) },
  })
const fail = (status = 400) => json({ error: true }, status)
const token = () => crypto.randomUUID() + crypto.randomUUID()
function profile(data) {
  if (
    !data ||
    typeof data.points !== 'number' ||
    !data.wallet ||
    typeof data.wallet !== 'object'
  )
    throw Error()
  return JSON.stringify(data)
}
export default {
  async fetch(req, env) {
    const url = new URL(req.url),
      path = url.pathname.slice(5)
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req)
    if (
      req.method !== 'POST' ||
      req.headers.get('Origin') !== url.origin ||
      req.headers.get('Content-Type') !== 'application/json'
    )
      return fail(403)
    const len = Number(req.headers.get('Content-Length'))
    if (!len || len > 512000) return fail(413)
    const now = Date.now(),
      query = (q, ...args) => env.DB.prepare(q).bind(...args)
    const get = (k) =>
      req.headers
        .get('Cookie')
        ?.split(/; */)
        .find((x) => x.startsWith('__Host-' + k + '='))
        ?.split('=')[1] || ''
    const sid = get('az'),
      rpID = url.hostname
    try {
      const data = await req.json()
      if (path === 'begin') {
        if (
          env.AUTH_LIMIT &&
          !(
            await env.AUTH_LIMIT.limit({
              key: req.headers.get('CF-Connecting-IP') || 'local',
            })
          ).success
        )
          return fail(429)
        const register = data.action === 'register'
        const options = register
          ? await generateRegistrationOptions({
              rpName: 'ANGLE ZERO',
              rpID,
              userName: 'Operator-' + crypto.randomUUID().slice(0, 8),
              authenticatorSelection: {
                residentKey: 'required',
                userVerification: 'required',
              },
            })
          : await generateAuthenticationOptions({
              rpID,
              userVerification: 'required',
            })
        const nonce = token()
        await env.DB.batch([
          query('DELETE FROM challenges WHERE expires<=?', now),
          query('DELETE FROM sessions WHERE expires<=?', now),
          query(
            'INSERT INTO challenges VALUES(?,?,?,?)',
            nonce,
            options.challenge,
            register ? 'register' : 'login',
            now + 180000,
          ),
        ])
        return json(options, 200, cookie('flow', nonce, 180))
      }
      if (path === 'login' || path === 'register') {
        const flow = await query(
          'DELETE FROM challenges WHERE nonce=? AND expires>? AND action=? RETURNING challenge',
          get('flow'),
          now,
          path,
        ).first()
        if (!flow) return fail(401)
        const params = {
          expectedChallenge: flow.challenge,
          expectedOrigin: url.origin,
          expectedRPID: rpID,
          response: data.response,
          requireUserVerification: true,
        }
        let id
        if (path === 'register') {
          const result = await verifyRegistrationResponse(params)
          if (!result.verified) return fail(401)
          const c = result.registrationInfo.credential
          id = c.id
          await query(
            'INSERT INTO players(id,name,pub,counter,profile) VALUES(?,?,?,?,?)',
            id,
            'AZ-' + crypto.randomUUID().slice(0, 8),
            isoBase64URL.fromBuffer(c.publicKey),
            c.counter,
            profile(data.profile),
          ).run()
        } else {
          id = data.response.id
          const p = await query(
            'SELECT pub,counter FROM players WHERE id=?',
            id,
          ).first()
          if (!p) return fail(401)
          const result = await verifyAuthenticationResponse({
            ...params,
            credential: {
              id,
              publicKey: isoBase64URL.toBuffer(p.pub),
              counter: p.counter,
            },
          })
          if (!result.verified) return fail(401)
          await query(
            'UPDATE players SET counter=max(counter,?) WHERE id=?',
            result.authenticationInfo.newCounter,
            id,
          ).run()
        }
        const key = token(),
          p = await query(
            'SELECT name,rev,profile FROM players WHERE id=?',
            id,
          ).first()
        await env.DB.batch([
          query('DELETE FROM sessions WHERE token=?', sid),
          query('INSERT INTO sessions VALUES(?,?,?)', key, id, now + 86400000),
        ])
        return json(p, 200, cookie('az', key, 86400))
      }
      if (path === 'logout') {
        await query('DELETE FROM sessions WHERE token=?', sid).run()
        return json({}, 200, cookie('az', '', 0))
      }
      if (path === 'save') {
        const p = await query(
          'SELECT players.id FROM sessions JOIN players ON player=players.id WHERE token=? AND expires>? AND name=?',
          sid,
          now,
          data.name,
        ).first()
        if (!p) return fail(401)
        const row = await query(
          'UPDATE players SET profile=?,rev=rev+1 WHERE id=? AND rev=? RETURNING rev',
          profile(data.profile),
          p.id,
          data.rev,
        ).first()
        return row ? json(row) : fail(409)
      }
      return fail(404)
    } catch {
      return fail()
    }
  },
}
