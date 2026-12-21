// Domain logic shared by the web app and the reproducible benchmark.
export const iso = date => date.toISOString().slice(0,10)
export const add = (day,n) => iso(new Date(Date.parse(day+'T12:00:00Z') + n*86400000))
export const days = (a,b) => Math.round((Date.parse(b)-Date.parse(a))/86400000)
export const today = () => {const t=new Date();return iso(new Date(t.getTime()-t.getTimezoneOffset()*60000))}
export const allTopics = s => s.subjects.flatMap(sub=>sub.topics.map(t=>({...t,sub})))
export const normalize = x => x.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}+#]+/gu,' ').trim()
const ignore = new Set('the an a to in on by of is do does this what are for how explain discuss write with can give show name short why list me please from that into and it about describe you which where will as or using define one two with notes example examples use between these i my'.split(' '))
export const terms = text => [...new Set(normalize(text).split(' ').filter(w=>w.length>1&&!ignore.has(w)).map(w=>w.length>4?w.replace(/s$/,''):w))]
export function mastery(state,t){
 const scores=state.attempts.filter(a=>a.id===t.id).slice(-5)
 if(!scores.length)return null
 return Math.round(scores.reduce((v,a,i)=>v+(i+1)*a.score,0)/(scores.length*(scores.length+1)/2))
}
export const weak = (s,t) => (mastery(s,t)??100)<60
export function readiness(state,sub){
 let done=0,measured=0,evidence=0
 for(const t of sub.topics){
  if(state.tasks.some(x=>x.id===t.id&&x.done))done++
  const m=mastery(state,t)
  if(m!=null){measured++;evidence+=m}
 }
 const n=sub.topics.length||1
 return {done,measured,score:Math.round((done*35+evidence*.65)/n),coverage:Math.round(done*100/n)}
}
export function path(topics){
 const result=[],marks=new Set(),visited=new Set()
 function visit(t){
  if(visited.has(t.id))return
  if(marks.has(t.id))throw Error('Circular prerequisite. Choose a different connection.')
  marks.add(t.id)
  if(t.requires){const prev=topics.find(x=>x.id===t.requires);if(!prev)throw Error('Prerequisite missing.');visit(prev)}
  marks.delete(t.id);visited.add(t.id);result.push(t)
 }
 topics.forEach(visit);return result
}
export function analyzePapers(state){
 const docs=state.docs.filter(d=>d.type==='paper').map(d=>({...d,lines:d.pages.flatMap((page,i)=>
  page.split(/\n|(?<=\?)\s+/).map(s=>s.trim()).filter(Boolean).map(line=>({line,words:new Set(terms(line)),page:i+1}))
 )}))
 const rows=allTopics(state).map(t=>{
  const q=terms(t.name),examples=[]
  for(const doc of docs.filter(d=>!d.sub||d.sub===t.sub.id)){
   for(const {line,words,page} of doc.lines){
    if(q.length&&q.every(k=>words.has(k))){
     const m=line.match(/(?:\[(\d{1,2})\]|\b(\d{1,2})\s*(?:marks?|pts?)\b)/i)
     examples.push({doc:doc.name,page,line,marks:m?Number(m[1]||m[2]):null,file:doc.id})
    }
   }
  }
  return {topic:t,examples,count:examples.length,files:new Set(examples.map(e=>e.file)).size,marks:examples.reduce((a,e)=>a+(e.marks||0),0)}
 })
 return rows.sort((a,b)=>b.files-a.files||b.count-a.count)
}
export function priorities(s,base,papers){
 const list=allTopics(s)
 const topics=list.map(t=>{
  const m=mastery(s,t),low=m!=null&&m<60
  const count=papers.find(p=>p.topic.id===t.id)?.files||0
  const remain=days(base,t.sub.exam),prereq=list.some(x=>x.requires===t.id)
  const reasons=[remain>0?'Exam in '+remain+' day'+(remain===1?'':'s'):'Exam date reached']
  if(low)reasons.push('Practice score '+m+'% is below 60%')
  if(count)reasons.push('Appears in '+count+' past paper'+(count>1?'s':''))
  if(prereq)reasons.push('Unlocks a dependent topic')
  return {...t,low,m,count,reasons,weight:(low?32:0)+Math.min(4,count)*8+(prereq?10:0)+({Hard:6,Medium:3,Easy:0}[t.sub.difficulty]||0)}
 })
 return topics.sort((a,b)=>a.sub.exam.localeCompare(b.sub.exam)||b.weight-a.weight)
}
export function schedule(s,now=today(),ordered=null){
 const base=s.start>now?s.start:now
 const cap=Math.round(Number(s.hours)*60)
 if(!Number.isFinite(cap)||cap<30||cap>720||!Number.isFinite(Date.parse(base)))throw Error('Use a valid start date and 0.5 to 12 hours per day.')
 for(const sub of s.subjects){
  if(!sub.name.trim()||!sub.topics.length||!Number.isFinite(days(base,sub.exam))||days(base,sub.exam)>365)throw Error('Check the subject, topics and exam date within one year.')
  path(sub.topics)
 }
 const ranked=ordered||priorities(s,base,analyzePapers(s))
 const current=new Set(ranked.map(t=>t.id))
 const done=s.tasks.filter(x=>x.done&&current.has(x.tid)).map(t=>({...t}))
 const tasks=[...done],unscheduled=[],planned=new Map(done.map(x=>[x.id,x.date]))
 const last=s.subjects.map(x=>x.exam).sort().at(-1)||base
 const queue=[]
 for(const t of ranked){
  const minutes=Math.min(cap,({Hard:60,Medium:45,Easy:30})[t.sub.difficulty]||45)
  const intervals=t.low?[1,2,4]:[1,3,7]
  let previous=t.requires||null
  for(let n=0;n<=intervals.length;n++){
   const id=n?t.id+'~'+n:t.id
   if(!planned.has(id))queue.push({id,tid:t.id,subject:t.sub.id,topic:t.name,exam:t.sub.exam,kind:n?'Review':'Study',minutes:n?15:minutes,stage:n,previous,delay:n?intervals[n-1]:0,weight:t.weight,low:t.low,reasons:[...t.reasons,...(n?['Recall '+intervals[n-1]+' day(s) after the preceding session']:[])]})
   previous=id
  }
 }
 for(let date=base;date<last&&queue.length;date=add(date,1)){
  let used=done.filter(t=>t.date===date).reduce((a,t)=>a+t.minutes,0)
  while(used<cap){
   let best=null,top=-Infinity
   for(const t of queue){
    if(t.exam<=date||t.minutes+used>cap)continue
    if(t.previous&&(!planned.has(t.previous)||add(planned.get(t.previous),t.delay)>date))continue
    const urgent=days(date,t.exam)
    const score=(t.stage?0:1000)+500/urgent+t.weight+(t.stage?days(planned.get(t.previous),date)*4:0)
    if(score>top){top=score;best=t}
   }
   if(!best)break
   queue.splice(queue.indexOf(best),1)
   tasks.push({...best,date,offset:used,done:false});planned.set(best.id,date);used+=best.minutes
  }
 }
 for(const t of queue)if(!t.stage)unscheduled.push(t)
 tasks.sort((a,b)=>a.date.localeCompare(b.date)||a.offset-b.offset)
 const offsets={}
 for(const t of tasks){t.offset=offsets[t.date]||0;offsets[t.date]=t.offset+t.minutes}
 return {tasks,unscheduled,skippedReviews:queue.filter(t=>t.stage).length}
}
export function syllabus(pages){
 let lines=pages.flatMap(p=>p.split(/\n|[•●▪]/)).map(x=>x.trim()).filter(Boolean)
 const seen=new Set(),result=[]
 for(let x of lines){
  if(/^(?:course outcomes?|learning objectives?|references?|textbooks?|prescribed books?)\s*:?\s*$/i.test(x)&&result.length)break
  if(/^(?:page\s*\d+|\d+|table of contents|syllabus|course code\b.*|credits?\s*:.*|hours?\s*:.*|semester\b.*|marks?\s*:.*|(?:unit|module|chapter)\s*[\dIVX]+\s*[:.-]?)$/i.test(x))continue
  x=x.replace(/^(?:unit|module|chapter|lesson|section)\s*[\dIVX]+[\s.:\-–]*/i,'').replace(/^(?:\d+(?:\.\d+)*[.)\s]+|[-*]\s+)/,'').replace(/\(?\d+\s*(hours?|hrs?)\)?$/i,'').trim()
  for(let item of x.split(/\s*;\s*|\s*,\s*|\s+–\s+/)){
   item=item.trim().replace(/[.:]$/,'')
   const k=normalize(item)
   if(k.length<2||item.length>125||seen.has(k)||/^\d+$/.test(k))continue
   seen.add(k);result.push(item)
  }
 }
 return result.slice(0,100)
}
export function chunks(docs,subject=''){
 const out=[]
 for(const d of docs){
  if(subject&&d.sub&&subject!==d.sub)continue
  d.pages.forEach((page,i)=>{
   const lines=page.match(/[\s\S]{1,650}(?:\s|$)|[\s\S]{1,650}/g)||[]
   for(const text of lines)if(text.trim())out.push({name:d.name,file:d.id,page:i+1,text:text.trim()})
  })
 }
 return out
}
export function retrieve(docs,question,sub='',limit=4){
 const q=terms(question).slice(0,32),corpus=chunks(docs,sub).map(c=>({...c,words:normalize(c.text).split(' ').map(w=>w.length>4?w.replace(/s$/,''):w)}))
 const idf=q.map(k=>Math.log(1+(corpus.length+.5)/(corpus.filter(c=>c.words.includes(k)).length+.5)))
 return corpus.map(({words,...c})=>{
  let score=0,hits=0
  q.forEach((k,i)=>{const f=words.filter(w=>w===k).length;if(f)hits++;score+=idf[i]*f*2.2/(f+1.2*(.25+.75*words.length/85))})
  return {...c,score,hits}
 }).filter(c=>c.hits>0).sort((a,b)=>b.score-a.score).slice(0,limit)
}
export function extractAnswer(refs,question){
 if(!refs.length)return 'I could not find that in the selected sources. Try a specific topic or add a document.'
 const q=terms(question)
 return refs.slice(0,3).map((ref,i)=>{
  const lines=ref.text.split(/\n|(?<=[.!?])\s+/).filter(x=>x.trim())
  const relevance=line=>terms(line).filter(x=>q.includes(x)).length
  return lines.sort((a,b)=>relevance(b)-relevance(a))[0]+' ['+(i+1)+']'
 }).join('\n\n')
}
export function validCitations(answer,refs){
 const ids=[...answer.matchAll(/\[(\d+)\]/g)].map(x=>Number(x[1]))
 return ids.length>0&&ids.every(i=>i>=1&&i<=refs.length)
}
export function localPaper(s,selected,n){
 const forms=['Explain the main idea of TOPIC with a worked example.','Describe a practical application of TOPIC and one limitation.','How would you check your understanding of TOPIC? Solve a small example.']
 return Array.from({length:n},(_,i)=>{
  const t=selected[i%selected.length],refs=retrieve(s.docs.filter(d=>d.type==='notes'),t.name,t.sub.id,1)
  const reference=refs.length?extractAnswer(refs,t.name).replace(/ \[1\]$/,''):''
  return {tid:t.id,topic:t.name,question:forms[Math.floor(i/selected.length)%3].replace('TOPIC',t.name),reference,refs,marks:5}
 })
}
export function localGrade(item,answer){
 const keys=terms(item.reference).filter(k=>!terms(item.topic).includes(k)),given=new Set(terms(answer))
 if(keys.length<3)return {score:null,feedback:'No detailed reference available. Add course notes or self-assess this answer.'}
 const missing=keys.filter(k=>!given.has(k))
 return {score:Math.round((keys.length-missing.length)*100/keys.length),feedback:'Reference keyword overlap only. '+(missing.length?'Check these terms: '+missing.slice(0,6).join(', ')+'.':'You mentioned all key terms. Verify the reasoning yourself.')}
}
export function eventTimes(task,time){
 const [h,m]=time.split(':').map(Number),start=h*60+m+task.offset
 const format=minutes=>add(task.date,Math.floor(minutes/1440)).replaceAll('-','')+'T'+[Math.floor(minutes/60)%24,minutes%60,0].map(x=>String(x).padStart(2,'0')).join('')
 return [format(start),format(start+task.minutes)]
}
export function calendar(tasks,time){
 const escape=v=>String(v).replaceAll('\\','\\\\').replaceAll(',','\\,').replaceAll(';','\\;').replace(/\r?\n/g,'\\n')
 const stamp=new Date().toISOString().replace(/[-:]/g,'').slice(0,15)+'Z'
 return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//StudyPilot//Plan 2//EN',...tasks.flatMap(t=>{
  const [a,b]=eventTimes(t,time)
  return ['BEGIN:VEVENT','UID:'+escape(t.id)+'@studypilot','DTSTAMP:'+stamp,'DTSTART:'+a,'DTEND:'+b,'SUMMARY:'+escape(t.kind+' · '+t.topic),'END:VEVENT']
 }),'END:VCALENDAR',''].join('\r\n')
}
export function remaining(timer,now=Date.now()){return timer.end?Math.max(0,Math.ceil((timer.end-now)/1000)):timer.left}
