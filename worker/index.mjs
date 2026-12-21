import {generate,models} from '../public/cloud.mjs'
import {prompts} from '../public/prompts.mjs'
// Requires the host's private access gate. This route never accepts a destination or API key.
const recent=[]
const json=(status,data={},headers={})=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff',...headers}})
async function groqRoute(req,env){
 if(!env.GROQ_API_KEY)return json(404)
 if(req.method!=='POST')return json(405)
 const origin=req.headers.get('origin')
 if((origin&&origin!==new URL(req.url).origin)||req.headers.get('x-studypilot')!=='1')return json(403)
 if(req.headers.get('content-type')?.split(';')[0]!=='application/json')return json(415)
 const limit=120000
 if(Number(req.headers.get('content-length'))>limit)return json(413)
 let input
 try{
  const reader=req.body.getReader(),decoder=new TextDecoder()
  let raw='',total=0
  for(;;){
   const {done,value}=await reader.read()
   if(done)break
   total+=value.byteLength
   if(total>limit){await reader.cancel();return json(413)}
   raw+=decoder.decode(value,{stream:true})
  }
  input=JSON.parse(raw+decoder.decode())
 }catch{return json(400)}
 const {model,task,payload}=input||{}
 if(typeof model!=='string'||!Object.hasOwn(models,model)||typeof task!=='string'||!Object.hasOwn(prompts,task)||!payload||typeof payload!=='object')return json(400)
 const now=Date.now()
 while(recent.length&&now-recent[0]>=60000)recent.shift()
 if(recent.length>=10)return json(429,{}, {'Retry-After':String(Math.ceil((recent[0]+60000-now)/1000))})
 recent.push(now)
 const config={model,key:env.GROQ_API_KEY}
 try{
  const data=await generate(config,task,payload)
  return json(200,{data})
 }catch(e){
  const status=[400,401,402,403,404,413,422,429,503].includes(e.status)?e.status:502
  const seconds=Math.max(1,Math.ceil(((config.retryAt||Date.now()+60000)-Date.now())/1000))
  return json(status,{},status===429?{'Retry-After':String(seconds)}:{})
 }
}
const reply=status=>new Response(null,{status})
export default {
 async fetch(request,env={}){
  const path=new URL(request.url).pathname
  if(path==='/api/groq')return groqRoute(request,env)
  if(!['GET','HEAD'].includes(request.method))return reply(405)
  const key=path==='/'?'/index.html':path
  if(!Object.hasOwn(assets,key))return reply(404)
  const [type,encoded]=assets[key]
  let body=Uint8Array.from(atob(encoded),x=>x.charCodeAt(0))
  const hosted=!!env.GROQ_API_KEY
  if(hosted&&key==='/index.html')body=new TextDecoder().decode(body).replace('</head>','<meta name="studypilot-groq" content="server"></head>')
  return new Response(request.method==='HEAD'?null:body,{headers:{
   'content-type':type,'x-content-type-options':'nosniff','referrer-policy':'no-referrer',
   'cache-control':key.startsWith('/vendor/')?'private, max-age=86400':'private, no-store',
   'content-security-policy':"default-src 'self'; script-src 'self'; worker-src 'self' blob:; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; connect-src 'self' "+(hosted?'':'https://api.groq.com')+"; base-uri 'none'; object-src 'none'; form-action 'self'"
  }})
 }
}
