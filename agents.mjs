import {generate,enabled} from './cloud.mjs'
import {add,days,today,allTopics,mastery,weak,readiness,analyzePapers,priorities,schedule,syllabus,retrieve,extractAnswer,validCitations,localPaper,localGrade,terms} from './engine.mjs'

export async function readDocument(file){
 if(file.size>12*1024*1024)throw Error('Choose a PDF or text file under 12 MB.')
 let pages=[]
 if(/\.pdf$/i.test(file.name)){
  const pdfjs=await import('./vendor/pdf.min.mjs')
  pdfjs.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdf.worker.min.mjs',import.meta.url).href
  const doc=await pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,useSystemFonts:true}).promise
  try{
   if(doc.numPages>150)throw Error('Split this PDF into sections of 150 pages or fewer.')
   for(let i=1;i<=doc.numPages;i++){
    const page=await doc.getPage(i),content=await page.getTextContent()
    let text='',y=null
    for(const item of content.items){
     if(typeof item.str!=='string')continue
     if(y!==null&&Math.abs(item.transform[5]-y)>4&&!text.endsWith('\n'))text+='\n'
     text+=item.str+(item.hasEOL?'\n':' ');y=item.transform[5]
    }
    pages.push(text.replace(/[ \t]+/g,' ').trim());page.cleanup()
   }
  }finally{await doc.destroy()}
 }else if(/\.(txt|md)$/i.test(file.name))pages=(await file.text()).split('\f')
 else throw Error('Select a PDF, TXT or Markdown file.')
 if(!pages.join('').trim())throw Error('No selectable text found. Run OCR on scanned pages and import the searchable copy.')
 if(pages.join('').length>650000)throw Error('Please split the file into smaller chapters, up to 650,000 characters each.')
 return pages
}

const sourceData=refs=>refs.map((x,i)=>({number:i+1,text:x.text}))
const agents={
 Syllabus:({pages})=>syllabus(pages),
 'Syllabus refinement':async({pages,config})=>{
  const input=pages.join('\n').slice(0,20000),topics=new Set()
  for(let start=0;start<input.length;){
   let end=Math.min(start+10000,input.length)
   if(end<input.length)end=Math.max(start+9000,input.lastIndexOf('\n',end))
   const r=await generate(config,'syllabus',{syllabus:input.slice(start,end)})
   if(!Array.isArray(r.topics))throw Error('No valid topic list returned.')
   for(const title of r.topics)if(typeof title==='string')topics.add(title.trim())
   start=end
  }
  const names=[...topics].filter(x=>typeof x==='string'&&x.trim()&&x.length<=125&&!/[\r\n;]/.test(x)).slice(0,100)
  if(!names.length)throw Error('No valid topics returned. Keep the local extraction.')
  return names
 },
 'Past papers':({state})=>analyzePapers(state),
 Mastery:({state,day,papers})=>priorities(state,day,papers),
 Scheduler:({state,day,rank})=>schedule(state,day,rank),
 'Plan verifier':({result})=>{
  const seen=new Set()
  for(const t of result.tasks){
   if(seen.has(t.id)||(!t.done&&t.exam<=t.date))throw Error('Invalid session allocation.')
   seen.add(t.id)
  }
  return result
 },
 Retrieval:({state,query,sub})=>retrieve(state.docs,query,sub),
 Tutor:async({refs,query,config,level,weakTopics,history})=>{
  if(!refs.length||!enabled(config))return {answer:extractAnswer(refs,query),mode:'Local excerpts'}
  const result=await generate(config,'tutor',{query,level,weakTopics,history,sources:sourceData(refs)})
  if(result.unsupported)return {answer:'The available passages do not establish an answer. Try adding more detailed notes.',mode:'Groq · insufficient support'}
  if(typeof result.answer!=='string')throw Error('Invalid response format.')
  return {answer:result.answer,mode:'Groq · retrieved sources'}
 },
 'Citation verifier':({draft,refs})=>{
  if(draft.mode.startsWith('Groq · retrieved')&&!validCitations(draft.answer,refs))throw Error('The answer failed citation checks.')
  return {...draft,refs}
 },
 Examiner:async({state,rank,n,config})=>{
  const fallback=localPaper(state,rank,n)
  if(!enabled(config))return {items:fallback,mode:'Local practice'}
  const data=await generate(config,'exam',fallback.map(q=>({topic:q.topic,notes:sourceData(q.refs)})))
  if(data.items?.length!==n||!data.items.every(i=>typeof i.question==='string'&&i.question.trim()&&typeof i.reference==='string'&&i.reference.trim()))throw Error('Invalid question set.')
  return {items:fallback.map((q,i)=>({...q,question:data.items[i].question,reference:data.items[i].reference})),mode:'Groq practice'}
 },
 Evaluator:async({item,answer,config})=>{
  if(!enabled(config))return {...localGrade(item,answer),mode:'Local rubric'}
  const g=await generate(config,'grade',{question:item.question,reference:item.reference,notes:sourceData(item.refs),answer})
  if(!Number.isFinite(g.score)||g.score<0||g.score>100||typeof g.feedback!=='string')throw Error('Invalid grade.')
  return {score:Math.round(g.score),feedback:g.feedback,mode:'Groq estimate'}
 },
 Coach:async({state,config,items})=>{
  const data=await generate(config,'coach',items.map(({topic,kind,minutes,low})=>({topic,kind,minutes,needsPractice:low})))
  if(!Array.isArray(data.exercises)||data.exercises.length!==items.length)throw Error('The study activity count did not match the schedule.')
  const advice={}
  items.forEach((t,i)=>{
   const value=data.exercises[i]
   if(typeof value==='string'&&value.trim())advice[t.id]=value.slice(0,220)
  })
  if(!Object.keys(advice).length)throw Error('No matching suggestions returned.')
  return advice
 }
}
// Each agent receives only the fields needed by that step. The coordinator owns routing and fallbacks.
export class Orchestrator{
 constructor(){this.events=[]}
 run(name,input){
  const start=performance.now()
  const record=(status,output)=>{
   this.events.unshift({name,status,ms:Math.round((performance.now()-start)*10)/10,time:new Date().toLocaleTimeString()})
   this.events.length=Math.min(60,this.events.length)
   if(status==='Failed')throw output
   return output
  }
  try{
   const x=agents[name](input)
   if(x instanceof Promise)return x.then(v=>record('Done',v),e=>record('Failed',e))
   return record('Done',x)
  }catch(e){return record('Failed',e)}
 }
 rank(state,day=today()){
  const papers=this.run('Past papers',{state})
  return this.run('Mastery',{state,day,papers})
 }
 plan(state,day=today()){
  const rank=this.rank(state,day)
  const result=this.run('Scheduler',{state,day,rank})
  return this.run('Plan verifier',{result})
 }
 async ask(state,query,sub,config,level,history=[]){
  const refs=this.run('Retrieval',{state,query,sub})
  const weakTopics=this.rank(state).filter(t=>t.low&&(!sub||t.sub.id===sub)).map(t=>t.name)
  try{
   const draft=await this.run('Tutor',{refs,query,config,level,weakTopics,history})
   return this.run('Citation verifier',{draft,refs})
  }catch(e){return {answer:extractAnswer(refs,query),refs,mode:'Local excerpts · '+e.message}}
 }
 async exam(state,sub,count,config,tid){
  const rank=this.rank(state).filter(t=>(!sub||t.sub.id===sub)&&(!tid||t.id===tid)).sort((a,b)=>b.weight-a.weight)
  if(!rank.length)throw Error('Create a subject first.')
  const n=Math.min(count,rank.length*3)
  try{return await this.run('Examiner',{state,rank,n,config})}
  catch(e){return {items:localPaper(state,rank,n),mode:'Local practice · '+e.message}}
 }
 async grade(item,answer,config){
  try{return await this.run('Evaluator',{item,answer,config})}
  catch(e){return {...localGrade(item,answer),mode:'Local rubric · '+e.message}}
 }
}
export const fixtures=[
 {q:'What does the confusion matrix show?',a:'A confusion matrix compares predicted classes with actual classes and counts true positives and false positives.'},
 {q:'Explain gradient descent',a:'Gradient descent updates weights by moving against the loss gradient.'},
 {q:'How does a decision tree split data?',a:'A decision tree splits examples using feature tests that reduce impurity.'},
 {q:'What is the role of a primary key?',a:'A primary key uniquely identifies a row in a database table.'},
 {q:'How do stacks work?',a:'Stacks use last in first out ordering for push and pop.'},
 {q:'What is supervised learning?',a:'Supervised learning fits a model to labeled training examples.'}
]
export async function benchmark(config={}){
 const docs=fixtures.map((x,i)=>({name:'Fixture '+i,id:String(i),pages:[x.a]})),state={docs,subjects:[],attempts:[]}
 const rows=[],flow=new Orchestrator()
 for(const [i,f] of fixtures.entries()){
  const start=performance.now(),refs=flow.run('Retrieval',{state,query:f.q}),ms=performance.now()-start
  const item={query:f.q,hit:refs[0]?.file===String(i),ms:Math.round(ms*100)/100}
  if(enabled(config)&&!(config.retryAt>Date.now())){
   const reply=await flow.ask(state,f.q,'',config,'Beginner')
   item.valid=reply.mode.startsWith('Groq · retrieved')&&validCitations(reply.answer,reply.refs)
   item.cited=item.valid&&[...reply.answer.matchAll(/\[(\d+)\]/g)].some(m=>reply.refs[Number(m[1])-1]?.file===String(i))
   item.mode=reply.mode
  }else if(enabled(config))item.mode="Skipped during Groq rate limit"
  rows.push(item)
 }
 return rows
}
