// Only the selected Groq model receives the payload. Never put a key into a URL or storage.
import {requestBody} from './prompts.mjs'
export const models=Object.freeze({
 'openai/gpt-oss-120b':'GPT-OSS 120B',
 'openai/gpt-oss-20b':'GPT-OSS 20B'
})
export const defaultModel=Object.keys(models)[0]
export const enabled=config=>!!(config.hosted||config.key)
export const endpoint='https://api.groq.com/openai/v1/chat/completions'
export function validKey(key){
 if(typeof key!=='string'||!/^gsk_[A-Za-z0-9_-]{20,200}$/.test(key))throw Error('Enter a Groq API key beginning with gsk_.')
 return key
}
const problems={
 400:'Groq rejected the request. Try a shorter question.',
 401:'Groq rejected the key. Check it in Settings.',
 402:'Check your Groq plan. No other provider was contacted.',
 403:'Check your Groq project and model permissions.',
 404:'Model unavailable. Choose another in Settings.',
 413:'This input is too large for the Groq plan. Try a smaller section.',
 422:'Groq could not produce the required study format. Try again.',
 429:'Groq rate limit reached. Check your plan limits or try later.',
 503:'Groq is busy. Try again later.'
}
function waitMessage(seconds){
 return 'Groq rate limit reached. Try again in '+seconds+' seconds.'
}
export async function generate(config,task,payload){
 const model=config.model??defaultModel
 if(!Object.hasOwn(models,model))throw Error('Select a supported Groq model in Settings.')
 const remaining=Math.ceil(((config.retryAt||0)-Date.now())/1000)
 if(remaining>0)throw Error(waitMessage(remaining))
 const key=config.hosted?null:validKey(config.key)
 const body=JSON.stringify(config.hosted?{task,payload,model}:requestBody(task,payload,model))
 let response
 try{
  response=await fetch(config.hosted?'./api/groq':endpoint,{
   method:'POST',headers:{'Content-Type':'application/json',...(config.hosted?{'X-StudyPilot':'1'}:{Authorization:'Bearer '+key})},
   referrerPolicy:'no-referrer',credentials:config.hosted?'same-origin':'omit',cache:'no-store',redirect:'manual',
   signal:AbortSignal.timeout(config.hosted?65000:55000),body
  })
 }catch{throw Error('Could not reach Groq. Check your connection and try again.')}
 if(!response.ok){
  const seconds=Number(response.headers?.get('retry-after'))
  if(response.status===429&&Number.isFinite(seconds)&&seconds>0){
   config.retryAt=Date.now()+Math.ceil(seconds)*1000
   throw Object.assign(Error(waitMessage(Math.ceil(seconds))),{status:429})
  }
  throw Object.assign(Error(problems[response.status]||'Groq request failed. Try again later.'),{status:response.status})
 }
 const result=await response.json().catch(()=>null)
 if(config.hosted){
  if(!result?.data||typeof result.data!=='object'||Array.isArray(result.data))throw Error('Invalid Groq server response.')
  return result.data
 }
 const raw=result?.choices?.[0]?.message?.content
 if(result?.choices?.[0]?.finish_reason==='length')throw Error('Groq reached the response limit. Try a smaller request.')
 if(typeof raw!=='string'||!raw.trim()||raw.includes(key))throw Error('No usable Groq response.')
 try{
  const output=JSON.parse(raw)
  if(output&&typeof output==='object'&&!Array.isArray(output))return output
 }catch{}
 throw Error('Groq returned an invalid response. Try again.')
}
