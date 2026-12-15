const digest=async text=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))),v=>v.toString(16).padStart(2,'0')).join('')
const reply=(v,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'no-store'}})
async function handle(req,env){
let url=new URL(req.url),method=req.method,db=env.BUCKET

let m=url.pathname.match(/^\/entries\/([a-z0-9-]*)$/)
if(!m)return reply(null,404)
const device=req.headers.get('X-Device')||''
const uid=(/^[a-f0-9-]{72}$/.test(device)?'guest:'+device:null)
if(!uid)return reply(null,401)
const owner=await digest(uid),guest=await digest('guest:'+device),arb=await digest(req.headers.get('X-Arbiter')||'')===(env.ARBITER_KEY?.length>=32?await digest(env.ARBITER_KEY):null)
const id=m[1],key='oc/'+id
if(method==='GET'&&!id){
let list=[],cursor
do{const group=await db.list({prefix:'oc/',include:['customMetadata'],cursor})
for(const o of group.objects)list.push({id:o.key.slice(3),row:Number(o.customMetadata.row)})
cursor=group.truncated?group.cursor:undefined}while(cursor)
return reply(list)
}
if(method!=='GET'&&(req.headers.get('Origin')!==env.SITE_ORIGIN||!req.headers.has('X-Arbiter')))return reply(null,403)
let mine=false
if(id){
let item=await db.get(key);if(!item)return reply(null,404)
mine=item.customMetadata.owner===owner||(device.length===72&&item.customMetadata.owner===guest)
if(!mine&&(!arb||method!=='GET'))return reply(null,403)
if(method==='GET')return reply({...await item.json(),id,mine})
if(method==='DELETE'){await db.delete(key);return reply(true)}
}
if(method!==(id?'PUT':'POST'))return reply(null,405)
if(Number(req.headers.get('Content-Length'))>350000)return reply(null,413)
const raw=await req.text();if(raw.length>350000)return reply(null,413)
let data;try{data=JSON.parse(raw)}catch{return reply(null,400)}
let {name,message,row,photo}=data||{}
if(typeof name!=='string'||!name.trim()||name.length>60||typeof message!=='string'||!message.trim()||message.length>2000||!Number.isInteger(row)||row<0||row>9||typeof photo!=='string'||(photo&&!/^data:image\/jpeg;base64,[a-z0-9+/]+=*$/i.test(photo)))return reply(null,400)
let target=id?key:'oc/'+Date.now()+'-'+crypto.randomUUID()
await db.put(target,JSON.stringify({name,message,row,photo}),{customMetadata:{owner,row:String(row)}})
return reply(true)
}
export default {async fetch(req,env){
 const allowed=env.SITE_ORIGIN
 if(!allowed||req.headers.get('Origin')!==allowed)return reply(null,403)
 const headers={'Access-Control-Allow-Origin':allowed,'Vary':'Origin','Access-Control-Allow-Methods':'GET, POST, PUT, DELETE, OPTIONS','Access-Control-Allow-Headers':'Content-Type, X-Device, X-Arbiter','Access-Control-Max-Age':'86400','Cache-Control':'no-store'}
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers})
 if(req.method!=='GET'&&!req.headers.get('content-type')?.startsWith('application/json'))return reply(null,415)
 try{
 const res=await handle(req,env)
 return new Response(res.body,{status:res.status,headers:{...headers,'Content-Type':'application/json'}})
 }catch{return new Response('null',{status:500,headers})}
}}
