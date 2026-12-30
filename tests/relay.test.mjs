import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { createHash } from 'node:crypto'
import { build } from 'esbuild'

test('relay only updates the signed-in player’s seat in a live room', async (t) => {
  const built = await build({
    entryPoints: ['cloud/worker.mjs'],
    bundle: true,
    write: false,
    format: 'esm',
    loader: { '.sql': 'text' },
  })
  const { default: worker } = await import(
    'data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].contents).toString('base64')
  )
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  const env = {
    DB: {
      prepare(sql) {
        return {
          sql,
          bind(...args) {
            return {
              run() {
                return { meta: db.prepare(sql).run(...args) }
              },
              all() {
                return { results: db.prepare(sql).all(...args) }
              },
              first() {
                return db.prepare(sql).get(...args)
              },
            }
          },
        }
      },
      async batch(statements) {
        for (const stmt of statements)
          if (stmt.sql) db.exec(stmt.sql)
          else stmt.run()
      },
    },
  }
  const origin = 'https://localhost'
  function pipe(session, host, payload) {
    return worker.fetch(
      new Request(origin + '/api/pipe', {
        method: 'POST',
        headers: { Origin: origin, 'Content-Type': 'application/json', Cookie: '__Host-az=' + session },
        body: JSON.stringify({ code: 'AABBCCDD', host, payload }),
      }),
      env,
    )
  }
  assert.equal((await pipe('missing', false, 'x')).status, 404)
  const future = Date.now() + 60000
  for (const name of ['alice', 'bob', 'carol']) {
    const sid = createHash('sha256').update(name).digest('hex')
    db.prepare('INSERT INTO az_sessions VALUES(?,?,?)').run(sid, name, future)
  }
  db.prepare("INSERT INTO az_rooms(code,host,guest,expires) VALUES('AABBCCDD','alice','bob',?)").run(future)
  db.exec("INSERT INTO az_pipe(code) VALUES('AABBCCDD')")
  assert.deepEqual(await (await pipe('alice', true, 'one')).json(), { msg: null })
  assert.equal((await pipe('bob', true, 'overwrite')).status, 404)
  assert.equal((await pipe('carol', false, 'overwrite')).status, 404)
  assert.deepEqual(await (await pipe('bob', false, 'two')).json(), { msg: 'one' })
  assert.deepEqual(await (await pipe('alice', true, 'three')).json(), { msg: 'two' })
  for (const name of ['alice', 'bob', 'carol'])
    db.prepare("INSERT INTO az_users(name,profile,salt,verifier) VALUES(?,?,'sample','sample')").run(
      name,
      JSON.stringify({ avatar: name + '-photo' }),
    )
  function call(session, path, data = {}) {
    return worker.fetch(
      new Request(origin + '/api/' + path, {
        method: 'POST',
        headers: { Origin: origin, 'Content-Type': 'application/json', Cookie: '__Host-az=' + session },
        body: JSON.stringify(data),
      }),
      env,
    )
  }
  db.prepare("UPDATE az_users SET profile=? WHERE name='alice'").run(
    JSON.stringify({ avatar: 'alice-photo', bestRun: 123, wallet: { credits: 500, opened: 17 } }),
  )
  const run=(ms)=>({ms,splits:Array.from({length:10},(_,i)=>ms*(i+1)/10)})
  assert.equal((await call('missing','highline',run(80000))).status,401)
  assert.equal((await call('alice','highline',run(10000))).status,400)
  for(const [user,ms,record,improved] of [
    ['alice',80000,false,true],['bob',79000,true,true],['bob',79000,false,false],
    ['alice',79000,false,true],['alice',78000,true,true],['alice',81000,false,false]
  ])assert.deepEqual(await (await call(user,'highline',run(ms))).json(),{record,improved})
  assert.deepEqual((await (await call('bob','boards',{metric:'highline'})).json()).rows,
    [{name:'alice',score:78,rank:1},{name:'bob',score:79,rank:2}])
  assert.equal((await call('alice', 'ops')).status, 403)
  assert.equal((await call('missing', 'boards')).status, 401)
  db.prepare('INSERT INTO az_sessions VALUES(?,?,?)').run(
    createHash('sha256').update('dev').digest('hex'),
    'dev',
    future,
  )
  assert.equal((await (await call('dev', 'ops')).json()).accounts, 3)
  const room = db.prepare("INSERT INTO az_rooms(code,host,guest,map,expires) VALUES(?,'alice','bob',?,?)")
  room.run('FEEDFACE', 50, future)
  room.run('12341234', 40, future)
  room.run('12344321', 1, Date.now()-1000)
  const report = { code:'FEEDFACE', opponent:'bob', reason:'cheating' }
  assert.equal((await call('missing','report',report)).status,401)
  assert.equal((await call('bob','report',report)).status,400)
  assert.equal((await call('alice','report',{...report,reason:'other'})).status,400)
  for(const code of ['12341234','12344321','99999999'])
    assert.equal((await call('alice','report',{...report,code})).status,404)
  assert.equal((await call('carol','report',report)).status,404)
  assert.equal((await call('alice','report',{...report,opponent:'carol'})).status,404)
  assert.deepEqual(await (await call('alice','report',{...report,name:'carol'})).json(),{submitted:true})
  assert.deepEqual(await (await call('alice','report',report)).json(),{submitted:false})
  assert.equal((await call('bob','reports')).status,403)
  const reports = async () => (await (await call('dev','reports')).json()).rows
  const queue = await reports()
  assert.equal(queue.length,1)
  const {id,created,...info}=queue[0]
  assert.ok(created < future)
  assert.deepEqual(info,{reporter:'alice',opponent:'bob',reason:'cheating',map:0})
  assert.equal((await call('bob','review',{id})).status,403)
  assert.equal((await call('dev','review',{id})).status,200)
  assert.deepEqual(await reports(),[])
  assert.deepEqual(await (await call('alice','report',report)).json(),{submitted:false})
  assert.deepEqual(await (await call('bob','report',{...report,opponent:'alice'})).json(),{submitted:true})
  for (const hop of [true, false])
    assert.deepEqual((await (await call('bob', 'boards', { hop })).json()).rows, [
      { name: 'alice', score: hop ? 123 : 500, opened: 17, rank: 1 },
    ])
  const metrics = {
    matches: 4,
    wins: 3,
    kills: 5,
    deaths: 2,
    headshots: 1,
    assists: 2,
    bestStreak: 4,
    bestKills: 5,
    bestRifle: 3,
    rifleKills: 4,
    highestLevel: 10,
  }
  db.prepare("UPDATE az_users SET profile=json_set(profile,'$.wallet.stats',json(?)) WHERE name='alice'").run(
    JSON.stringify(metrics),
  )
  for (const [metric, score] of Object.entries({
    ...metrics,
    kd: 2.5,
    winRate: 75,
    opened: 17,
    credits: 500,
    hop: 123,
  })) {
    const res = await call('bob', 'boards', { metric })
    assert.equal(res.status, 200, metric)
    assert.deepEqual((await res.json()).rows, [{ name: 'alice', score, opened: 17, rank: 1 }], metric)
  }
  for (const metric of ['unknown', '__proto__', 'constructor', {}])
    assert.equal((await call('alice', 'boards', { metric })).status, 400)
  db.prepare("UPDATE az_users SET profile=json_set(profile,'$.wallet.stats',json(?)) WHERE name='bob'").run(
    JSON.stringify({ ...metrics, deaths: 0 }),
  )
  const top = await (await call('alice', 'boards', { metric: 'kd' })).json()
  assert.equal(top.rows[0].name, 'bob')
  assert.equal(top.rows[0].score, 5)
  assert.equal(top.rows[1].rank, 2)
  for(let map=2;map<=7;map++){
    const host=await (await call('bob','host',{map,sdp:'relay',invite:'alice'})).json()
    assert.ok(host.code)
    const offer=await (await call('alice','offer',{code:host.code})).json()
    assert.equal(offer.map,map);assert.equal(offer.coop,false)
    assert.deepEqual((await (await call('alice','inbox')).json()).invites,[{map,coop:false,host:'bob',code:host.code}])
  }
  const { code } = await (
    await call('bob', 'host', { map: 0, sdp: 'relay', coop: true, invite: 'alice' })
  ).json()
  assert.ok(code)
  assert.deepEqual(await (await call('alice', 'inbox')).json(), {
    invites: [{ host: 'bob', code, map: 0, coop: true }],
  })
  assert.deepEqual(await (await call('carol', 'inbox')).json(), { invites: [] })
  assert.equal((await call('carol', 'offer', { code })).status, 404)
  assert.equal((await call('carol', 'join', { code, sdp: 'relay' })).status, 409)
  assert.equal((await (await call('alice', 'offer', { code })).json()).coop, true)
  assert.deepEqual(await (await call('alice', 'join', { code, sdp: 'relay' })).json(), {
    portrait: 'bob-photo',
  })
  assert.deepEqual(await (await call('bob', 'wait', { code })).json(), {
    guest: 'alice',
    answer: 'relay',
    portrait: 'alice-photo',
  })
  assert.deepEqual(await (await call('alice', 'inbox')).json(), { invites: [] })
  assert.equal((await call('alice','ballot',{code})).status,404) // no co-op ballots
  for (const other of [0,28]) {
    const next=await (await call('bob','host',{map:8,rule:2,sdp:'relay',invite:'alice'})).json()
    assert.equal((await call('alice','join',{code:next.code,sdp:'relay'})).status,200)
    assert.equal((await call('alice','close',next)).status,200)
    const ballot=(user,choice={})=>call(user,'ballot',{code:next.code,...choice})
    assert.equal((await ballot('missing')).status,401)
    assert.equal((await ballot('carol',{map:2,rule:1})).status,404)
    for(const bad of [{map:9,rule:1},{map:5,rule:3},{map:0,rule:true},{rule:1},{map:0}])
      assert.equal((await ballot('alice',bad)).status,400)
    assert.deepEqual(await (await ballot('alice')).json(),{mine:null})
    assert.deepEqual(await (await ballot('alice',{map:0,rule:0})).json(),{mine:0})
    assert.deepEqual(await (await ballot('alice',{map:8,rule:1})).json(),{mine:0})
    assert.deepEqual(await (await ballot('bob')).json(),{mine:null})
    const result=await (await ballot('bob',{map:other%10,rule:Math.floor(other/10)})).json()
    assert.ok([0,other].includes(result.winner))
    assert.deepEqual(result,{mine:other,other:0,winner:result.winner})
    assert.deepEqual(await (await ballot('alice')).json(),{mine:0,other,winner:result.winner})
    db.prepare('UPDATE az_ballots SET expires=0 WHERE code=?').run(next.code)
    assert.equal((await ballot('alice')).status,404)
  }
  // Only the live cookie may assign a score, including a normal run on dev.
  db.prepare("INSERT INTO az_users(name,profile,salt,verifier) VALUES('dev','{}','sample','sample')").run()
  assert.equal((await call('bob','highline',{...run(70000),account:'dev'})).status,401)
  assert.deepEqual(await (await call('dev','highline',{...run(70000),account:'dev'})).json(),
    {record:true,improved:true})
  assert.deepEqual(await (await call('dev','highline',run(72000))).json(),{record:false,improved:false})
  assert.deepEqual((await (await call('dev','boards',{metric:'neon'})).json()).rows,[])
  assert.equal((await call('dev','neon',{...run(60000),account:'bob'})).status,401)
  for(const ms of [61000,60000,63000])assert.equal((await call('dev','neon',run(ms))).status,200)
  assert.deepEqual((await (await call('dev','boards',{metric:'neon'})).json()).rows,[{name:'dev',score:60,rank:1}])
  db.exec("INSERT INTO az_highline2 VALUES('orphan',31000,1)")
  for(let i=0;i<13;i++){
    const player='player'+i
    db.prepare("INSERT INTO az_users(name,profile,salt,verifier) VALUES(?,'{}','sample','sample')").run(player)
    db.prepare('INSERT INTO az_highline2 VALUES(?,?,0)').run(player,80000+Math.floor(i/2)*1000)
  }
  const board=await (await call('dev','boards',{metric:'highline'})).json()
  assert.deepEqual(board.rows.map(r=>r.rank),[1,2,3,4,5,6,7,8,9,10])
  assert.deepEqual(board.rows[0],{name:'dev',score:70,rank:1})
  assert.equal(board.rows.filter(r=>r.name==='dev').length,1)
  assert.equal(board.rows.some(r=>r.name==='orphan'),false)
  assert.deepEqual(await (await call('dev','highline',run(68000))).json(),{record:true,improved:true})
  for(const drill of ['bullseye','tiles','sweep','micro','signal','pulse']){
    const shot={drill,account:'dev',hits:3,shots:4,centers:0}
    assert.equal((await call('missing','range',shot)).status,401)
    assert.equal((await call('bob','range',shot)).status,401)
    assert.deepEqual(await (await call('dev','range',shot)).json(),{improved:true})
    assert.deepEqual(await (await call('dev','range',{...shot,hits:2})).json(),{improved:false})
    const centers=Number(drill==='bullseye')
    assert.deepEqual(await (await call('dev','range',{...shot,hits:4,centers})).json(),{improved:true})
    assert.deepEqual((await (await call('alice','boards',{metric:drill})).json()).rows,
      [{name:'dev',rank:1,score:400+50*centers}])
    for(const partial of [{drill:'__proto__'},{hits:5},{shots:310},{centers:-1},{centers:4},{hits:0}])
      assert.equal((await call('dev','range',{...shot,...partial})).status,400)
  }
  db.exec("UPDATE az_sessions SET expires=0 WHERE name='alice'")
  assert.equal((await pipe('alice', true, 'four')).status, 404)
  db.exec('UPDATE az_rooms SET expires=0')
  assert.equal((await pipe('bob', false, 'five')).status, 404)
})
