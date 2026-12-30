import schema from './schema.sql'
function roomMap(id) {
  if(id>=40 && id<=42)return {map:id-40,coop:true}
  if(id>=50)return {map:id%10,rule:id>=60?2:1,coop:false}
  return {map:id>=4?id-2:id%2,coop:id===2||id===3}
}
const bootstrap = 'BOOTSTRAP_DIGEST'
const token = () => crypto.randomUUID() + crypto.randomUUID()
const hex = (b) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('')
const bytes = (s) => new TextEncoder().encode(s)
async function hash(s) {
  return hex(await crypto.subtle.digest('SHA-256', bytes(s)))
}
const cookie = (v, age) => '__Host-az=' + v + '; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=' + age
const json = (v, status = 200, c = '') =>
  Response.json(v, { status, headers: { 'Cache-Control': 'no-store', ...(c ? { 'Set-Cookie': c } : {}) } })
const fail = (status = 400) => json({ error: true }, status)
let ready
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
    if (len > 512000) return fail(413)
    const now = Date.now(),
      q = (s, ...args) => env.DB.prepare(s).bind(...args)
    try {
      if (!ready)
        ready = env.DB.batch(
          schema
            .trim()
            .split(';')
            .filter((s) => s.trim())
            .map((s) => env.DB.prepare(s)),
        ).catch((e) => {
          ready = null
          throw e
        })
      await ready
      const input = await req.text()
      if (input.length > 512000) return fail(413)
      const data = JSON.parse(input),
        name = String(data.name || '').toLowerCase(),
        sid = await hash(req.headers.get('Cookie')?.match(/(?:^|; *)__Host-az=([^;]+)/)?.[1] || '')
      const save = () => {
        if (typeof data.profile?.points !== 'number' || !data.profile.wallet) throw Error()
        return JSON.stringify(data.profile)
      }
      if (path === 'logout') {
        await q('DELETE FROM az_sessions WHERE token=?', sid).run()
        return json({}, 200, cookie('', 0))
      }
      if (['register', 'login', 'reset'].includes(path)) {
        const ip = await hash(req.headers.get('CF-Connecting-IP') || 'local')
        const rate = await q(
          'INSERT INTO az_limits VALUES(?,1,?) ON CONFLICT(ip) DO UPDATE SET n=CASE WHEN expires<? THEN 1 ELSE n+1 END, expires=CASE WHEN expires<? THEN excluded.expires ELSE expires END RETURNING n',
          ip,
          now + 60000,
          now,
          now,
        ).first()
        if (rate.n > 12) return fail(429)
        if (!/^[a-z0-9_]{3,18}$/.test(name)) return fail()
        if (Math.random() < 0.1)
          await env.DB.batch(
            ['az_limits', 'az_sessions', 'az_invites'].map((t) =>
              q('DELETE FROM ' + t + ' WHERE expires<?', now),
            ),
          )
        if (path === 'reset') {
          const admin = await q(
            "SELECT name FROM az_sessions WHERE token=? AND expires>? AND name='dev'",
            sid,
            now,
          ).first()
          if (!admin || name === 'dev' || !/^[a-f0-9]{64}$/.test(data.digest)) return fail(403)
          const [r] = await env.DB.batch([
            q('UPDATE az_users SET temporary=1,salt=?,verifier=? WHERE name=?', '', data.digest, name),
            q('DELETE FROM az_sessions WHERE name=?', name),
          ])
          return r.meta.changes ? json({}) : fail(404)
        }
        if (!/^[a-f0-9]{64}$/.test(data.proof)) return fail()
        const salt = token(),
          v = await hash(salt + data.proof)
        if (path === 'register') {
          if (name === 'dev') return fail(409)
          const r = await q(
            'INSERT OR IGNORE INTO az_users(name,salt,verifier,profile) VALUES(?,?,?,?)',
            name,
            salt,
            v,
            save(),
          ).run()
          if (!r.meta.changes) return fail(409)
        } else {
          const old = await q('SELECT salt,verifier,temporary FROM az_users WHERE name=?', name).first()
          const temp = old?.temporary || (!old && name === 'dev')
          if (temp) {
            if (!data.temp) return json({ challenge: true })
            if (!/^[a-f0-9]{64}$/.test(data.temp) || (await hash(data.temp)) !== (old?.verifier || bootstrap))
              return fail(401)
            if (!data.replace) return json({ replace: true })
            if (old) {
              const r = await q(
                'UPDATE az_users SET temporary=0,salt=?,verifier=? WHERE name=? AND temporary=1 AND verifier=?',
                salt,
                v,
                name,
                old.verifier,
              ).run()
              if (!r.meta.changes) return fail(401)
            } else
              await q(
                'INSERT INTO az_users(name,salt,verifier,profile) VALUES(?,?,?,?)',
                name,
                salt,
                v,
                save(),
              ).run()
          } else if (!old || (await hash(old.salt + data.proof)) !== old.verifier) return fail(401)
        }
        const key = token()
        const [, , p] = await env.DB.batch([
          q('DELETE FROM az_sessions WHERE token=?', sid),
          q(
            'INSERT INTO az_sessions SELECT ?,name,? FROM az_users WHERE name=? AND temporary=0',
            await hash(key),
            now + 86400000,
            name,
          ),
          q('SELECT name,profile,rev FROM az_users WHERE name=? AND temporary=0', name),
        ])
        if (!p.results.length) return fail(401)
        return json(p.results[0], 200, cookie(key, 86400))
      }
      // One atomic D1 call per relay exchange. The session must own the
      // requested seat in this live room, regardless of which side is claimed.
      if (path === 'pipe') {
        if (
          !/^[A-F0-9]{8}$/.test(data.code) ||
          typeof data.host !== 'boolean' ||
          typeof data.payload !== 'string' ||
          data.payload.length > 65536
        )
          return fail()
        const seat = data.host ? 'host' : 'guest'
        const [own, peer] = data.host ? ['a', 'b'] : ['b', 'a']
        const result = await q(
          `UPDATE az_pipe SET ${own}=? WHERE code=? AND EXISTS (
            SELECT 1 FROM az_rooms r JOIN az_sessions s ON s.name=r.${seat}
            WHERE r.code=az_pipe.code AND r.guest IS NOT NULL AND s.token=? AND s.expires>? AND r.expires>?
          ) RETURNING ${peer} AS msg`,
          data.payload,
          data.code,
          sid,
          now,
          now,
        ).first()
        return result ? json(result) : fail(404)
      }
      const user = await q('SELECT name FROM az_sessions WHERE token=? AND expires>?', sid, now).first()
      if (!user) return fail(401)
      if (path === 'me') return json(user)
      if (path === 'ops') {
        if(user.name!=='dev')return fail(403)
        return json(await q('SELECT (SELECT COUNT(*) FROM az_users) accounts,(SELECT COUNT(DISTINCT name) FROM az_sessions WHERE expires>?) sessions,(SELECT COUNT(*) FROM az_rooms WHERE expires>?) rooms',now,now).first())
      }
      if ((path === 'highline' || path === 'neon' || path === 'range') && data.account !== undefined && data.account !== user.name)
        return fail(401)
      const drills = ['bullseye', 'tiles', 'sweep', 'micro','signal','pulse']
      if (path === 'range') {
        const { drill, shots, hits, centers } = data
        if (!drills.includes(drill) || ![shots,hits,centers].every(Number.isSafeInteger) ||
          shots > 300 || shots < hits || hits < 1 || centers < 0 || centers > hits ||
          (drill !== 'bullseye' && centers !== 0)) return fail()
        const points = 100 * hits + 50 * centers - 25 * (shots - hits)
        if (points < 1) return fail()
        const result = await q(`INSERT INTO az_range(drill,name,points)
          SELECT ?,name,? FROM az_users WHERE name=? AND temporary=0
          ON CONFLICT(drill,name) DO UPDATE SET points=excluded.points
          WHERE excluded.points>az_range.points RETURNING points`,drill,points,user.name).first()
        return json({ improved: !!result })
      }
      if (path === 'highline' || path === 'neon') {
        const times=path==='neon'?'az_neon':'az_highline2'
        const {ms,splits}=data
        if(!Number.isSafeInteger(ms) || ms<30000 ||
          !Array.isArray(splits) || splits.length!==10 || splits[9]!==ms ||
          !splits.every((v,i)=>Number.isSafeInteger(v)&&v-(splits[i-1]??0)>=2000)) return fail()
        // Compare and update in one write so concurrent finishes cannot both beat the same time.
        const result=await q(`INSERT INTO ${times}(name,ms,record)
          SELECT name,?,COALESCE(? < (SELECT min(ms) FROM ${times} JOIN az_users USING(name) WHERE temporary=0),0)
          FROM az_users WHERE name=? AND temporary=0
          ON CONFLICT(name) DO UPDATE SET ms=excluded.ms,record=excluded.record
          WHERE excluded.ms<${times}.ms RETURNING record`,ms,ms,user.name).first()
        return json({record:!!result?.record, improved:!!result})
      }
      if (path === 'boards') {
        if (data.metric === 'highline' || data.metric === 'neon' || drills.includes(data.metric)) {
          // Only explicit submissions tied to active accounts. Equal results
          // use a deterministic tiebreak and never expand the table past ten.
          const highline = data.metric === 'highline' || data.metric === 'neon'
          const source = data.metric==='neon'?'az_neon':highline ? 'az_highline2' : 'az_range'
          const order = highline ? 'ms ASC' : 'points DESC'
          const {results} = await q(`SELECT name,${highline ? 'ms/1000.0' : 'points'} score,
            row_number() OVER(ORDER BY ${order},name) rank
            FROM ${source} JOIN az_users USING(name) WHERE temporary=0
            ${highline ? '' : 'AND drill=?'} ORDER BY ${order},name LIMIT 10`,
            ...(highline ? [] : [data.metric])).all()
          return json({rows:results})
        }
        // Use a closed list of expressions. Neither the sort nor the JSON
        // paths may come directly from a request. Only public fields leave D1.
        const metric = data.metric ?? (data.hop ? 'hop' : 'credits')
        const stat = key => `json_extract(profile,'$.wallet.stats.${key}')`
        const columns = {
          credits: "json_extract(profile,'$.wallet.credits')",
          hop: "json_extract(profile,'$.bestRun')",
          opened: "json_extract(profile,'$.wallet.opened')",
          kd: `1.0 * ${stat('kills')} / max(1,${stat('deaths')})`,
          winRate: `100.0 * ${stat('wins')} / nullif(${stat('matches')},0)`,
          ...Object.fromEntries(['bestStreak','assists','headshots','bestKills','bestRifle','rifleKills','highestLevel','kills','wins','matches','deaths'].map(k=>[k,stat(k)])),
        }
        if (typeof metric !== 'string' || !Object.hasOwn(columns,metric)) return fail()
        const hop = metric==='hop'
        const requiresPlay = !['credits','hop','opened','highestLevel'].includes(metric)
        const max = metric==='highestLevel'||metric==='winRate' ? 100 : Number.MAX_SAFE_INTEGER
        const { results } = await q(`WITH scores AS (
          SELECT name,${columns[metric]} score,CAST(${columns.opened} AS INTEGER) opened
          FROM az_users WHERE name!='dev' AND temporary=0 AND json_valid(profile)
          ${requiresPlay ? 'AND '+stat('matches')+' > 0' : ''}
        ), ranked AS (
          SELECT *, ROW_NUMBER() OVER(ORDER BY score ${hop?'ASC':'DESC'},name) rank FROM scores
          WHERE typeof(score) IN ('integer','real') AND score ${hop||metric==='highestLevel'?'>':'>='} 0 AND score<=?
        ) SELECT * FROM ranked WHERE rank<=20 OR name=? ORDER BY rank`,max,user.name).all()
        return json({ rows: results })
      }
      if (path === 'save') {
        if (name !== user.name) return fail(401)
        const r = await q(
          'UPDATE az_users SET profile=?,rev=rev+1 WHERE name=? AND rev=? RETURNING rev',
          save(),
          name,
          data.rev,
        ).first()
        return r ? json(r) : fail(409)
      }
      const code = data.code,
        who = user.name
      if (path === 'report') {
        const { opponent, reason } = data
        if (typeof code !== 'string' || !/^[A-F0-9]{8}$/.test(code) ||
            typeof opponent !== 'string' || !/^[a-z0-9_]{3,18}$/.test(opponent) || opponent === who ||
            !['cheating','abuse','disruption','profile'].includes(reason)) return fail()
        // The session determines the reporter. Only the other authenticated
        // seat in this unexpired, non-co-op room may be reported.
        const result = await q(`INSERT INTO az_reports(code,reporter,opponent,reason,arena,created)
          SELECT r.code,?,u.name,?,r.map,? FROM az_rooms r
          JOIN az_users u ON u.name=? AND u.temporary=0
          WHERE r.code=? AND r.expires>? AND r.map NOT IN (2,3,40,41,42)
          AND ((r.host=? AND r.guest=u.name) OR (r.guest=? AND r.host=u.name))
          ON CONFLICT(code,reporter) DO NOTHING RETURNING id`,
          who,reason,now,opponent,code,now,who,who).first()
        if (result) return json({submitted:true})
        const previous = await q('SELECT id FROM az_reports WHERE code=? AND reporter=? AND opponent=?',
          code,who,opponent).first()
        return previous ? json({submitted:false}) : fail(404)
      }
      if (path === 'reports' || path === 'review') {
        if (who !== 'dev') return fail(403)
        if (path === 'review') {
          if (!Number.isSafeInteger(data.id) || data.id < 1) return fail()
          await q('UPDATE az_reports SET reviewed=? WHERE id=? AND reviewed IS NULL',now,data.id).run()
          return json({reviewed:true})
        }
        const {results} = await q(`SELECT id,reporter,opponent,reason,arena,created FROM az_reports
          WHERE reviewed IS NULL ORDER BY created DESC,id DESC LIMIT 25`).all()
        return json({rows:results.map(({arena,...row})=>({...row,map:roomMap(arena).map}))})
      }
      if (path === 'inbox') {
        const rows = await q(
          'SELECT r.host,r.map,r.code FROM az_invites i JOIN az_rooms r ON r.code=i.code WHERE i.recipient=? AND i.expires>? AND r.guest IS NULL ORDER BY i.expires DESC LIMIT 12',
          who,
          now,
        ).all()
        return json({
          invites: rows.results.map(({ host, map, code }) => ({ host, ...roomMap(map), code })),
        })
      }
      if (path === 'host') {
        const invite = data.invite || ''
        if (invite && (!/^[a-z0-9_]{3,18}$/.test(invite) || invite === who)) return fail()
        if (invite && !(await q('SELECT name FROM az_users WHERE name=?', invite).first())) return fail(404)
        if (![0,1,2,3,4,5,6,7,8].includes(data.map) || (data.coop===true && data.map>2) || typeof data.sdp !== 'string' || data.sdp.length > 18000)
          return fail()
        const id = crypto.randomUUID().slice(0, 8).toUpperCase()
        await env.DB.batch([
          q(
            'DELETE FROM az_pipe WHERE code IN (SELECT code FROM az_rooms WHERE host=? OR expires<?)',
            who,
            now,
          ),
          q('DELETE FROM az_invites WHERE expires<? OR code IN (SELECT code FROM az_rooms WHERE host=?)',now,who),
          q('DELETE FROM az_rooms WHERE host=? OR expires<?', who, now),
          q('DELETE FROM az_ballots WHERE expires<?', now),
          q('INSERT INTO az_pipe(code) VALUES(?)', id),
          q(
            'INSERT INTO az_rooms(code,host,map,offer,expires) VALUES(?,?,?,?,?)',
            id,
            who,
            data.coop === true ? 40 + data.map : data.rule===1?50+data.map:data.rule===2?60+data.map:data.map + (data.map>=2 ? 2 : 0),
            data.sdp,
            now + 180000,
          ),
          ...(invite ? [q('INSERT INTO az_invites VALUES(?,?,?)', id, invite, now + 180000)] : []),
        ])
        return json({ code: id,region:req.cf?.colo })
      }
      if (!/^[A-F0-9]{8}$/.test(code)) return fail()
      if (path === 'ballot') {
        // Vote for one map + rule pairing. The server breaks ties once at room
        // creation, so re-polling and changing the order of votes cannot reroll it.
        const { map, rule } = data
        if (map !== undefined || rule !== undefined) {
          if (!Number.isInteger(map) || map < 0 || map > 8 || ![0,1,2].includes(rule)) return fail()
          const choice=rule*10+map
          await q(`UPDATE az_ballots SET
            a=CASE WHEN host=? THEN COALESCE(a,?) ELSE a END,
            b=CASE WHEN guest=? THEN COALESCE(b,?) ELSE b END
            WHERE code=? AND expires>? AND (host=? OR guest=?)`,
            who,choice,who,choice,code,now,who,who).run()
        }
        const row=await q(`SELECT host,a,b,tiebreak FROM az_ballots
          WHERE code=? AND expires>? AND (host=? OR guest=?)`,code,now,who,who).first()
        if (!row) return fail(404)
        const mine=row.host===who?row.a:row.b
        if (row.a===null || row.b===null) return json({mine})
        return json({mine,other:row.host===who?row.b:row.a,winner:row.tiebreak?row.a:row.b})
      }
      if (path === 'offer') {
        const r = await q(
          'SELECT host,map,offer FROM az_rooms WHERE code=? AND host<>? AND guest IS NULL AND expires>? AND NOT EXISTS (SELECT 1 FROM az_invites i WHERE i.code=az_rooms.code AND i.recipient<>?)',
          code,
          who,
          now,
          who,
        ).first()
        return r ? json({ ...r, ...roomMap(r.map),region:req.cf?.colo }) : fail(404)
      }
      if (path === 'join' && typeof data.sdp === 'string' && data.sdp.length < 18000) {
        const r = await q(
          'UPDATE az_rooms SET answer=?,guest=?,expires=expires+3600000 WHERE code=? AND host<>? AND guest IS NULL AND expires>? AND NOT EXISTS (SELECT 1 FROM az_invites i WHERE i.code=az_rooms.code AND i.recipient<>?)',
          data.sdp,
          who,
          code,
          who,
          now,
          who,
        ).run()
        if (!r.meta.changes) return fail(409)
        // The relay disconnects after four seconds. Keep a short-lived ballot
        // available to the two original duel participants after disconnect.
        await q(`INSERT OR REPLACE INTO az_ballots(code,host,guest,tiebreak,expires)
          SELECT code,host,guest,random() & 1,expires FROM az_rooms
          WHERE code=? AND guest=? AND map NOT IN (2,3,40,41,42)`,code,who).run()
        const player = await q(
          "SELECT json_extract(u.profile,'$.avatar') AS portrait FROM az_users u JOIN az_rooms r ON u.name=r.host WHERE r.code=?",
          code,
        ).first()
        return json(player || {})
      }
      if (path === 'wait') {
        const r = await q(
          "SELECT guest,answer,json_extract(u.profile,'$.avatar') AS portrait FROM az_rooms LEFT JOIN az_users u ON guest=u.name WHERE code=? AND host=? AND expires>?",
          code,
          who,
          now,
        ).first()
        return r ? json(r) : fail(404)
      }
      if (path === 'close') {
        await q(
          'DELETE FROM az_pipe WHERE code IN (SELECT code FROM az_rooms WHERE code=? AND (host=? OR guest=?))',
          code,
          who,
          who,
        ).run()
        await q('UPDATE az_ballots SET expires=min(expires,?) WHERE code=? AND (host=? OR guest=?)',
          now+180000,code,who,who).run()
        await q('DELETE FROM az_rooms WHERE code=? AND (host=? OR guest=?)', code, who, who).run()
        return json({})
      }
      return fail(404)
    } catch {
      return fail(503)
    }
  },
}
