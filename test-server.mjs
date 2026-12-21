import assert from 'node:assert/strict'
import worker from './dist/server/index.js'
import {generate,models,defaultModel,endpoint} from './public/cloud.mjs'
import {Orchestrator,fixtures} from './public/agents.mjs'
import {requestBody,prompts} from './public/prompts.mjs'
const base='https://example.org'
const key='gsk_'+'x'.repeat(32),env={GROQ_API_KEY:key}
const headers={'Content-Type':'application/json','X-StudyPilot':'1',Origin:base}
const request=(p,init={},secrets=env)=>worker.fetch(new Request(new URL(p,base),init),secrets)
const post=(data,h=headers,cfg=env)=>request('/api/groq',{method:'POST',headers:h,body:JSON.stringify(data)},cfg)
const ping={task:'check',payload:{},model:defaultModel}
const home=await request('/'),html=await home.text()
assert.ok(html.includes('studypilot-groq')&&!html.includes(key))
assert.equal(home.headers.get('Content-Security-Policy').includes('https://api.groq.com'),false)
assert.ok(!(await (await request('/',{},{})).text()).includes('studypilot-groq'))
for(const p of ['/.env','/worker/index.mjs','/.openai/hosting.json'])assert.equal((await request(p)).status,404)
assert.equal((await request('/vendor/pdf.worker.min.mjs')).headers.get('Content-Type'),'text/javascript')
assert.equal((await request('/api/groq')).status,405)
assert.equal((await post(ping,headers,{})).status,404)
assert.equal((await post(ping,{...headers,Origin:'https://other.example'})).status,403)
assert.equal((await post(ping,{'Content-Type':'application/json'})).status,403)
assert.equal((await post({...ping,model:'unknown'})).status,400)
assert.equal((await post({...ping,task:'constructor'})).status,400)
assert.equal((await post({...ping,payload:{data:'x'.repeat(122000)}})).status,413)
for(const task of Object.keys(prompts)){
 const body=requestBody(task,{},defaultModel)
 assert.equal(body.response_format.json_schema.strict,true)
 assert.equal(body.include_reasoning,false)
 assert.equal(body.response_format.json_schema.schema.additionalProperties,false)
 assert.ok(!body.provider)
}
const orig=global.fetch
let calls=0
const hosted={hosted:true,model:defaultModel}
const state={docs:[{name:'Test',id:'test',pages:[fixtures[0].a]}],subjects:[],attempts:[]}
const ask=()=>new Orchestrator().ask(state,fixtures[0].q,'',hosted,'Beginner')
const viaServer=async(target,init)=>{
 assert.equal(init.headers.Authorization,undefined)
 assert.ok(!init.body.includes(key))
 assert.equal(init.credentials,'same-origin')
 return request(target,init)
}
try{
 global.fetch=async(target,init)=>{
  if(target==='./api/groq')return viaServer(target,init)
  calls++
  assert.equal(target,'https://api.groq.com/openai/v1/chat/completions')
  assert.equal(init.headers.Authorization,'Bearer '+key)
  const b=JSON.parse(init.body)
  assert.ok(Object.hasOwn(models,b.model)&&!init.body.includes(key))
  assert.equal(init.redirect,'manual')
  assert.equal(init.credentials,'omit')
  const output=b.response_format.json_schema.name==='check'?{ok:true}:{unsupported:false,answer:'Compares predictions with labels [1].'}
  return Response.json({choices:[{message:{content:JSON.stringify(output)}}]})
 }
 await assert.rejects(generate({key,model:'unknown'},'check',{}),/supported Groq/)
 await assert.rejects(generate({key:'wrong'},'check',{}),/Groq API key/)
 assert.equal(calls,0)
 assert.equal(defaultModel,'openai/gpt-oss-120b')
 for(const model of Object.keys(models)){
  assert.equal((await generate({key,model},'check',{})).ok,true)
  assert.equal((await generate({hosted:true,model},'check',{})).ok,true)
 }
 assert.equal((await ask()).mode,'Groq · retrieved sources')
 global.fetch=async()=>new Response(key,{status:401})
 const denied=await post(ping)
 assert.equal(denied.status,401)
 assert.ok(!(await denied.text()).includes(key))
 global.fetch=async()=>Response.json({choices:[{message:{content:'invalid JSON'}}]})
 assert.equal((await post(ping)).status,502)
 calls=0
 global.fetch=async(target,init)=>{
  if(target==='./api/groq')return viaServer(target,init)
  calls++
  return new Response(key,{status:429,headers:{'Retry-After':'30'}})
 }
 const fallback=await ask()
 assert.match(fallback.mode,/rate limit/)
 assert.ok(!JSON.stringify(fallback).includes(key))
 assert.match((await ask()).mode,/rate limit/)
 assert.equal(calls,1)
}finally{global.fetch=orig}
console.log('PASS Groq server routing, model selection, response schemas, key isolation, citations, quota handling and fallback. Mock cloud responses only.')
