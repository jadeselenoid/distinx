import worker from './cloudflare/worker.mjs'
import assert from 'node:assert/strict'
const m=new Map()
const env={SITE_ORIGIN:'https://demo.github.io',ARBITER_KEY:crypto.randomUUID(),BUCKET:{
 list:async()=>({objects:[...m.values()].sort((a,b)=>a.key.localeCompare(b.key))}),get:key=>m.get(key),
 delete:key=>m.delete(key),put:(key,s,v)=>m.set(key,{key,...v,json:()=>JSON.parse(s)})}}
let device=()=>crypto.randomUUID()+crypto.randomUUID(),a=device(),b=device()
const request=async(user,method='GET',id='',name='OC',key='',origin=env.SITE_ORIGIN)=>{
const r=await worker.fetch(new Request('https://test.invalid/entries/'+id,{method,headers:{'X-Device':user,'X-Arbiter':key,Origin:origin,'Content-Type':'application/json'},body:['PUT','POST'].includes(method)?JSON.stringify({name,row:3,photo:'',message:'Hello'}):undefined}),env)
if(origin===env.SITE_ORIGIN)assert.equal(r.headers.get('access-control-allow-origin'),origin)
return r.status===200?r.json():r.status}
assert.equal(await request(a,'OPTIONS'),204)
assert.equal(await request(a,'GET','','','', 'https://other.invalid'),403)
assert.equal(await request(a,'POST','','A'),true)
let first=await request(b);assert.equal(first.length,1)
const id=first[0].id
assert.equal(await request(b,'POST','','B'),true)
assert.equal((await request(a)).length,2)
assert.deepEqual(await request(a),await request(b))
assert.deepEqual(Object.keys(first[0]),['id','row'])
for(const op of ['PUT','GET','DELETE'])assert.equal(await request(b,op,id),403)
assert.equal((await request(b,'GET',id,'',env.ARBITER_KEY)).name,'A')
assert.equal(await request(a,'PUT',id,'A2'),true)
assert.equal((await request(a,'GET',id)).name,'A2')
await Promise.all(Array.from({length:48},()=>request(device(),'POST')))
assert.equal((await request(a)).length,50)
assert.equal((await request(b)).length,50)
assert.equal(await request(a,'DELETE',id),true)
assert.equal((await request(b)).length,49)
console.log('PASS – simulated R2, 2 clients, 50 distinct sprites, permissions, updates and deletion')
