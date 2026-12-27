import assert from 'node:assert/strict'
import {randomUUID,createHash} from 'node:crypto'
const hash=x=>createHash('sha256').update(x).digest('hex')
let sid=''
const origin='http://localhost:8802'
async function post(path,data,status=200){
 const r=await fetch(origin+'/api/'+path,{method:'POST',headers:{'Content-Type':'application/json',Origin:origin,Cookie:sid},body:JSON.stringify(data)})
 assert.equal(r.status,status,path)
 if(r.headers.has('set-cookie'))sid=r.headers.get('set-cookie').split(';')[0]
 return r.json()
}
const me={name:'alpha',proof:hash('first'),profile:{points:3,wallet:{}}}
await post('register',me)
await post('save',{...me,rev:1,profile:{points:511,wallet:{}}})
await post('save',{...me,rev:1},409)
await post('reset',{name:'alpha',digest:hash('fake')},403)
const old=sid
await post('logout',{})
await post('login',{...me,proof:hash('wrong')},401)
assert.equal(JSON.parse((await post('login',me)).profile).points,511)
const user=sid
const dev={...me,name:'dev'}
await post('register',dev,409)
await post('login',{...dev,replace:true,temp:hash('testdev')})
const temp=hash(randomUUID())
await post('reset',{name:'alpha',digest:hash(temp)})
sid=user
await post('me',{},401)
await post('login',{...me,replace:true,temp,proof:hash('second')})
await post('login',me,401)
assert.equal(JSON.parse((await post('login',{...me,proof:hash('second')})).profile).points,511)
console.log('PASS registration, cloud saves, conflict rejection, session revocation, reset and login')
