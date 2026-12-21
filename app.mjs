import icons from './icons.mjs'
import {add,days,today,allTopics,mastery,weak,readiness,path,normalize,analyzePapers,eventTimes,calendar,remaining} from './engine.mjs'
import {generate,models,defaultModel,enabled,validKey} from './cloud.mjs'
import {Orchestrator,readDocument,benchmark,fixtures} from './agents.mjs'
const $=id=>document.getElementById(id),uid=()=>crypto.randomUUID()
const flow=new Orchestrator()
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const icon=(name,size=18)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]||icons.BookOpen}</svg>`
const btn=(action,label,ic='',cls='secondary',value='',title='')=>`<button type="button" class="${cls}" data-a="${action}" data-v="${esc(value)}" ${title?'title="'+esc(title)+'" aria-label="'+esc(title)+'"':''}>${ic?icon(ic):''}${esc(label)}</button>`
const ib=(action,ic,title,value='',cls='')=>btn(action,'',ic,'icon '+cls,value,title)
const opt=(val,label,current)=>`<option value="${esc(val)}" ${val===current?'selected':''}>${esc(label)}</option>`
const date=(d,fmt={month:'short',day:'numeric'})=>new Date(d+'T12:00:00').toLocaleDateString('en-US',fmt)
const duration=m=>(m>=60?Math.floor(m/60)+'h ':'')+(m%60?m%60+'m':m?'':'0m')
const sum=xs=>xs.reduce((n,x)=>n+x.minutes,0)
const palette=[['#126751','#e1f3ea','BookOpen'],['#6d55ae','#f0ebfc','BrainCircuit'],['#a95e23','#fdf0dd','Database'],['#316cb1','#e6f0ff','Network'],['#ad4e75','#fce7f0','FlaskConical']]
const tint=i=>`--color:${palette[i%5][0]};--tint:${palette[i%5][1]}`
const tile=(i,ic)=>`<span class="tile" style="${tint(i)}">${icon(ic||palette[i%5][2],19)}</span>`
const track=(v,i=0)=>`<div class="track" style="${tint(i)}"><i style="width:${Math.max(0,Math.min(v,100))}%"></i></div>`
const empty=(ic,title,txt,cta='')=>`<div class="empty">${icon(ic,33)}<h3>${esc(title)}</h3><p>${esc(txt)}</p>${cta}</div>`
const serverGroq=!!document.querySelector('meta[name="studypilot-groq"]')
const config={key:'',model:defaultModel,hosted:serverGroq}
const blank=()=>({subjects:[],docs:[],tasks:[],attempts:[],focus:[],start:today(),hours:3,time:'17:00',durations:[25,5,15],unscheduled:[],advice:{},timer:null,planned:today()})
function sample(){
 const s=blank();s.demo=true
 const subjects=[['Machine Learning',6,'Hard',['Confusion matrix','Decision trees','K-means clustering','Supervised learning']],['Optimization',10,'Medium',['Gradient descent','Momentum','Projected gradient']],['Database Systems',14,'Medium',['Primary key','Normalization','SQL joins']]]
 s.subjects=subjects.map(([name,d,difficulty,names],i)=>({id:'s'+i,name,exam:add(today(),d),difficulty,topics:names.map((x,j)=>({id:'t'+i+j,name:x,requires:j===2?'t'+i+'0':''}))}))
 s.docs=[{id:'notes',type:'notes',name:'Data science study notes',pages:[fixtures[0].a+' Precision measures the proportion of predicted positives that are correct. Recall measures the share of actual positives found by the classifier.\n'+fixtures[2].a+'\n'+fixtures[5].a+'\nK-means clustering assigns samples to their nearest centroid and updates each centroid to the mean of its cluster.',fixtures[1].a+' A learning rate controls the size of each update.\nMomentum smooths gradient updates using a weighted history of past directions.\nProjected gradient projects each updated point back into the feasible set.',fixtures[3].a+'\nNormalization reduces data redundancy by separating related records into well-structured tables.\nSQL joins combine rows from two tables based on a matching condition.']},{id:'past',name:'Sample exam 2025',type:'paper',pages:['1. Explain the confusion matrix with an example. [5]\n2. Discuss gradient descent. [10]\n3. Define a primary key. [5]']},{id:'past2',name:'Sample exam 2024',type:'paper',pages:['Explain decision trees. [5]\nConstruct a confusion matrix. [10]']}]
 s.attempts=[{id:'t00',score:45,date:today()},{id:'t10',score:80,date:today()},{id:'t11',score:50,date:today()}]
 Object.assign(s,flow.plan(s))
 return s
}
function legacy(){
 try{
 const x=JSON.parse(localStorage.getItem('studypilot-v1'))
 if(!x?.subjects?.some(s=>s.name&&s.topics?.length))return null
 const s=blank();s.start=x.start;s.hours=x.hours;if(x.hours>7)s.time='08:00'
 s.subjects=x.subjects.filter(a=>a.name&&a.topics?.length&&a.exam).map(a=>({...a,topics:a.topics.map((name,i)=>({id:a.id+'-'+i,name,requires:''}))}))
 s.tasks=x.tasks.filter(t=>t.done).map(t=>({...t,tid:t.id,stage:0,kind:'Study',offset:0,subject:s.subjects.find(q=>q.name===t.subject)?.id}))
 Object.assign(s,flow.plan(s));return s
 }catch{return null}
}
let database
async function initDB(){
 database=await new Promise((resolve,reject)=>{const r=indexedDB.open('studypilot-academy',1);r.onupgradeneeded=()=>r.result.createObjectStore('workspaces');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})
 return await new Promise((resolve,reject)=>{const r=database.transaction('workspaces').objectStore('workspaces').get('current');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})
}
let state,dbFail=false
try{state=await initDB()}catch{dbFail=true}
state=state||legacy()||sample()
let page=location.hash==='#cloud'?'settings':'home',selected=today(),tab='day',subject='',paper=null,chat=[],bench=null,focus=false,sourceDraft=null,level='Beginner',taskFilter='all',msgTime,paperScope=''
const subs=()=>state.subjects
const topics=()=>allTopics(state)
const sub=id=>subs().find(s=>s.id===id)
const index=id=>Math.max(0,subs().findIndex(s=>s.id===id))
const topic=id=>topics().find(t=>t.id===id)
const task=id=>state.tasks.find(t=>t.id===id)
const pending=()=>state.tasks.filter(t=>!t.done)
const optSubs=(v,all='All subjects')=>opt('',all,v)+subs().map(s=>opt(s.id,s.name,v)).join('')
const pickSub=(id,v,all)=>`<select id="${id}" class="inline" aria-label="Select subject">${optSubs(v,all)}</select>`
function save(){
 if(!database)return
 try{const tx=database.transaction('workspaces','readwrite');tx.objectStore('workspaces').put(state,'current');tx.onabort=()=>{dbFail=true;toast('Device storage full. Your changes are temporary.')}}catch{dbFail=true}
}
function plan(){
 const result=flow.plan(state);Object.assign(state,result);state.planned=today();save()
}
if(state.planned!==today())plan()
save()
const main=$('main'),modal=$('modal')
function toast(txt){
 const el=modal.open?$('warning'):$('toast');el.textContent=txt;clearTimeout(msgTime);msgTime=setTimeout(()=>el.textContent='',6500)
}
function openDialog(title,body){
 modal.innerHTML=`<div class="stack"><div class="between"><h2>${esc(title)}</h2>${ib('close','X','Close')}</div>${body}<div id="warning" class="danger sm" role="alert"></div></div>`
 if(!modal.open)modal.showModal();modal.scrollTop=0
}
const actions={}
const pages={home:['Overview','LayoutDashboard'],schedule:['Study plan','CalendarDays'],library:['Library','BookOpen'],tutor:['AI tutor','MessagesSquare'],practice:['Practice','NotebookPen'],path:['Learning path','Network'],analytics:['Analytics','ChartColumn'],agents:['Agent lab','FlaskConical'],settings:['Settings','Settings2']}
function nav(){
 const group=keys=>'<div class="nav">'+keys.map(k=>btn('go',pages[k][0],pages[k][1],page===k?'on':'',k)).join('')+'</div>'
 $('side').innerHTML=`<div class="brand"><span class="logo">${icon('BookOpen',23)}</span>StudyPilot <b>AI</b><span class="mobilebrand">${ib('focus','Timer','Open focus mode')}</span></div>
 <div class="navwrap"><div class="navlabel">Workspace</div>${group(['home','schedule','library'])}<div class="navlabel">Learn</div>${group(['tutor','practice','path','analytics'])}<div class="bottom">${group(['agents','settings'])}<div class="profile"><div class="avatar">${icon('GraduationCap',21)}</div><div><strong>${state.demo?'Sample workspace':'My workspace'}</strong><span class="tiny">${enabled(config)?models[config.model]:'Cloud AI off'}</span></div></div></div></div>`
}
function header(title,subtitle,buttons=''){return `<header class="pagehead"><div><h1>${title}</h1><p>${subtitle}</p></div><div class="wrap">${buttons}</div></header>`}
const addSub=()=>btn('subject','Add subject','Plus','primary')
const upload=()=>btn('import','Import PDF','Upload')
const demo=()=>state.demo?`<div class="demo">${icon('Info',17)}<span>You’re exploring a sample plan.</span>${btn('fresh','Start my plan','','ghost')}</div>`:''
const card=(body,cls='')=>`<section class="card ${cls}">${body}</section>`
const title=(t,more='')=>`<div class="between"><h2>${t}</h2>${more}</div>`
const metric=(label,value,caption,i,ic)=>card(`<div class="row">${tile(i,ic)}<span class="sm">${label}</span></div><div><b>${value}</b><div class="sm" style="font-weight:400">${caption}</div></div>`,'metric')
function metrics(){
 const xs=state.tasks.filter(t=>t.date===today()),done=xs.filter(t=>t.done),low=topics().filter(t=>weak(state,t))
 const mins=sum(state.focus.filter(x=>x.date===today())),subjects=subs().filter(s=>s.exam>today())
 return `<div class="metrics">${metric('Today’s tasks',done.length+' / '+xs.length,duration(sum(xs)-sum(done))+' remaining',0,'ListChecks')}${metric('Focus time',duration(mins),'Completed today',1,'Timer')}${metric('Weak topics',low.length,low.length?'Ready for practice':'Below 60% score',2,'Target')}${metric('Upcoming exams',subjects.length,subjects.length?'Next in '+Math.min(...subjects.map(s=>days(today(),s.exam)))+' days':'No active deadlines',3,'CalendarDays')}</div>`
}
function week(){
 const first=add(selected,-((new Date(selected+'T12:00:00').getDay()+6)%7))
 return `<div class="week"><div class="between"><h2>${date(selected,{month:'long',year:'numeric'})}</h2><div class="row compact">${btn('date','Today','','ghost',today())}${ib('step','ChevronLeft','Previous week','-7')}${ib('step','ChevronRight','Next week','7')}</div></div><div class="cal">${Array.from({length:7},(_,i)=>{
  const d=add(first,i)
  return `<button class="${d===selected?'selected':d===today()?'today':''}" data-a="date" data-v="${d}" aria-label="${date(d)}" aria-pressed="${d===selected}">${date(d,{weekday:'short'})}<strong>${+d.slice(-2)}</strong><i style="opacity:${state.tasks.some(t=>t.date===d)?.95:0}"></i></button>`
 }).join('')}</div></div>`
}
function taskRow(x){
 const s=sub(x.subject),i=index(x.subject)
 const [start]=eventTimes(x,state.time)
 return `<div class="taskwrap"><div class="task ${x.done?'done':''}"><input type="checkbox" data-check="${esc(x.id)}" aria-label="Complete ${esc(x.topic)}" ${x.done?'checked':''}>${tile(i)}<div class="grow"><button class="topic" data-a="details" data-v="${esc(x.id)}"><h3>${esc(x.topic)}</h3><div class="sm">${esc(s?.name)} · ${x.kind} · ${start.slice(9,11)}:${start.slice(11,13)}</div></button></div><span class="tasktime">${icon('Clock3',14)}${x.minutes} min</span>${x.done?icon('CircleCheck',22):ib('startTask','Play','Focus on '+x.topic,x.id,'play')}${ib('details','Ellipsis','Session details for '+x.topic,x.id)}</div></div>`
}
function daily(){
 const xs=state.tasks.filter(t=>t.date===selected),next=pending().find(t=>t.date>selected),done=xs.filter(t=>t.done).length
 return card(week()+`<div class="between dayhead"><h3>${selected===today()?'Today’s sessions':date(selected,{weekday:'long',month:'short',day:'numeric'})}</h3><span class="sm">${done} of ${xs.length} done</span></div>${xs.length?xs.map(taskRow).join(''):empty('CalendarDays','No sessions scheduled',subs().length?'Select another day or adjust your plan.':'Start with an exam date and a few topics.',next?btn('date','Next session · '+date(next.date),'CalendarDays','secondary',next.date):addSub())}`)
}
function examCard(){
 const exams=[...subs()].sort((a,b)=>a.exam.localeCompare(b.exam))
 return card(title('Exam readiness',ib('go','ChartNoAxesCombined','Open analytics','analytics'))+exams.map(s=>{
  const r=readiness(state,s),d=days(today(),s.exam)
  return `<div class="line stack compact"><div class="between"><strong>${esc(s.name)}</strong><b>${r.score}%</b></div>${track(r.score,index(s.id))}<div class="between sm"><span>${date(s.exam)} · ${d<0?'Past':d===0?'Today':d+' days left'}</span><span>${r.measured}/${s.topics.length} tested</span></div></div>`
 }).join('')+(!exams.length?'<p class="sm">Your exams will appear here.</p>':'')+'<div class="sm" style="margin-top:15px">Estimate based on coverage and practice scores.</div>')
}
function recommendations(){
 const rank=flow.rank(state).filter(t=>t.sub.exam>today()&&(t.low||state.unscheduled.some(u=>u.tid===t.id)||!state.tasks.some(x=>x.id===t.id&&x.done))).sort((a,b)=>Number(b.low)-Number(a.low))
 return card(title('What to study next',icon('Sparkles',21))+(rank.slice(0,3).map(t=>`<div class="line row">${tile(index(t.sub.id),'Lightbulb')}<div class="grow"><h4>${esc(t.name)}</h4><p class="sm">${t.reasons.map(esc).join(' · ')}</p></div>${btn('quizTopic','Practice','','ghost',t.id)}</div>`).join('')||'<p class="sm">No pending recommendations.</p>'))
}
function alerts(){
 return state.unscheduled.length?`<details class="notice"><summary>${state.unscheduled.length} topics could not fit before the exam</summary><p>${state.unscheduled.map(t=>esc(t.topic)).join(', ')}</p>${btn('availability','Adjust study hours','Clock3','ghost')}</details>`:''
}
function home(){return header('Study overview',date(today(),{weekday:'long',month:'long',day:'numeric',year:'numeric'}),upload()+addSub())+`<div class="stack">${demo()}${metrics()}${alerts()}<div class="layout"><div class="stack">${daily()}${recommendations()}</div><div class="stack">${timerCard()}${examCard()}</div></div></div>`}
const tabs=(name,obj,value)=>`<div class="tabset">${Object.entries(obj).map(([k,v])=>btn(name,v,'',k===value?'active':'',k)).join('')}</div>`
function schedulePage(){
 const items=state.tasks.filter(t=>(!subject||subject===t.subject)&&(taskFilter==='all'||(taskFilter==='done'?t.done:!t.done)))
 return header('Study plan','Adjust your time, review sessions and export the plan.',btn('availability','Availability','Clock3')+btn('replan','Replan','RefreshCw','primary'))+`<div class="stack">${alerts()}<div class="between wrap">${tabs('tab',{day:'Day',list:'All sessions'},tab)}<div class="wrap">${btn('calendar','Calendar','CalendarPlus')}${btn('csv','CSV','Download')}${btn('coach','AI activities','Sparkles')}</div></div>${tab==='day'?daily():card(`<div class="between wrap">${pickSub('subFilter',subject)}${tabs('filter',{all:'All',todo:'To do',done:'Done'},taskFilter)}</div>`+([...new Set(items.map(t=>t.date))].map(d=>`<h3 style="margin:20px 0 10px">${date(d,{weekday:'short',month:'long',day:'numeric'})}</h3>`+items.filter(t=>t.date===d).map(taskRow).join('')).join('')||empty('CalendarDays','No matching sessions','Adjust your filters or add a subject.')))}<p class="sm">${state.hours} hours daily from ${state.time} · ${state.skippedReviews||0} optional reviews could not fit before exams. Primary sessions take priority.</p></div>`
}
function library(){
 const rows=subs().map((s,i)=>card(`<div class="between">${tile(i)}<div class="grow"><h3>${esc(s.name)}</h3><div class="sm">Exam ${date(s.exam)} · ${esc(s.difficulty)} · ${s.topics.length} topics</div></div>${ib('subject','Pencil','Edit '+s.name,s.id)}${ib('deleteSub','Trash2','Delete '+s.name,s.id,'danger')}</div><details><summary>View topics</summary>${s.topics.map(t=>`<div class="between line"><span>${esc(t.name)}</span>${btn('quizTopic','Practice','','ghost',t.id)}</div>`).join('')}</details>`,'stack'))
 const docs=state.docs.map(d=>`<div class="line row docrow">${tile(d.type==='paper'?1:0,'FileText')}<div class="grow"><h4>${esc(d.name)}</h4><p class="sm">${esc(sub(d.sub)?.name||'All subjects')} · ${d.type} · ${d.pages.length} page(s)</p></div>${ib('read','BookOpen','Read document',d.id)}${ib('deleteDoc','Trash2','Remove document',d.id,'danger')}</div>`).join('')
 return header('Study library','Organize your syllabus, class notes and past papers.',upload()+addSub())+`<div class="stack">${demo()}<div class="grid"><div class="stack">${title('Subjects','<span class="pill">'+subs().length+'</span>')}${rows.join('')||card(empty('BookOpen','Add your first subject','Enter topics or extract them from a syllabus.',addSub()))}</div><div class="stack">${title('Documents','<span class="pill">'+state.docs.length+'</span>')}${card(docs||empty('FileText','Bring your own material','Searchable PDFs, TXT and Markdown files are supported.',upload()))}<p class="sm">Documents are saved in this browser. Imported text is searchable by the tutor. Past papers also inform planning priorities.</p></div></div>${pastPapers()}</div>`
}
function pastPapers(){
 const rows=flow.run('Past papers',{state}).filter(x=>x.count)
 return card(title('Previous-year paper analysis',btn('import','Add paper','Plus','ghost','paper'))+'<p class="sm">Topic matches by distinct paper, question line and explicitly labelled marks.</p>'+ (rows.map(r=>`<details class="line"><summary>${esc(r.topic.name)} · ${r.files} paper(s) · ${r.count} matching line(s) · ${r.marks||'No recorded'} marks</summary>${r.examples.map(x=>`<p class="sm">${esc(x.doc)}, p. ${x.page} — ${esc(x.line)}</p>`).join('')}</details>`).join('')||'<p class="sm" style="margin-top:14px">No matches yet. Add a question paper that covers a topic in your plan.</p>'))
}
function sources(refs){
 return refs.map((r,i)=>`<details class="line"><summary>[${i+1}] ${esc(r.name)} · p. ${r.page}</summary><p class="source">${esc(r.text)}</p></details>`).join('')
}
const aiMode=()=>btn('go',enabled(config)?models[config.model]:'Connect Groq',enabled(config)?'Sparkles':'Settings2','secondary','settings')
function tutor(){
 const suggestions=topics().filter(t=>!subject||t.sub.id===subject).sort((a,b)=>Number(weak(state,b))-Number(weak(state,a))).slice(0,4)
 return header('AI tutor','Ask a question about your study materials.',aiMode()+upload())+card(`<div class="between wrap">${pickSub('subFilter',subject)}<select id="level" class="inline" aria-label="Explanation level">${['Beginner','Exam revision','Advanced'].map(x=>opt(x,x,level)).join('')}</select>${btn('clearChat','Clear chat','Trash2','ghost')}</div>
 <div class="stack chatlog" id="chatlog">${chat.map(x=>`<div class="stack compact"><div class="mutebox bold">${esc(x.query)}</div><div class="bubble">${esc(x.answer)}</div><div class="sm">${esc(x.mode)}</div><div>${sources(x.refs)}</div></div>`).join('')||empty('MessagesSquare',state.docs.length?'What would you like to understand?':'Add a document to begin',enabled(config)?'Groq answers using retrieved passages, your level and weak topics. Verify each citation.':'Search shows matching pages. Connect Groq in Settings for generated explanations.')}</div>
 <div class="wrap">${suggestions.map(t=>btn('suggest',t.name,'','secondary',t.name)).join('')}</div><form id="ask" class="row"><input id="query" required maxlength="1400" autocomplete="off" aria-label="Ask a question" placeholder="Ask about a topic in your notes…"><button class="primary" aria-label="Send question">${icon('Send')}</button></form><p class="sm">${state.docs.length} document${state.docs.length===1?'':'s'} in your library · ${enabled(config)?'Relevant passages and questions go to Groq.':'Local search runs on this device.'}</p>`,'stack')
}
function practice(){
 return header('Practice studio','Build an exam paper, check your answers and adjust your next review.',aiMode())+`<div class="stack">${card(`<form id="generate" class="stack"><div class="formrow"><label>Subject${pickSub('paperSubject',paperScope)}</label><label>Questions<select id="count">${[1,3,5,10].map(n=>opt(n,n+' questions',5)).join('')}</select></label></div><div class="between wrap"><small>5 marks each · Up to three questions per topic</small><button class="primary">${icon('NotebookPen')}Generate paper</button></div></form>`)}${paper?renderPaper():recommendations()}${pastPapers()}</div>`
}
function renderPaper(){
 const n=paper.items.length,graded=paper.items.filter(q=>q.saved)
 return `<div class="between wrap"><div><h2>Practice paper · ${n*5} marks</h2><p class="sm">${esc(paper.mode)} · ${graded.length}/${n} graded</p></div>${btn('print','Print paper','Printer')}</div>`+paper.items.map((q,i)=>card(`<div class="between"><span class="eyebrow">Question ${i+1}</span><span class="sm">5 marks</span></div><h3>${esc(q.question)}</h3><textarea id="answer${i}" data-answer="${i}" placeholder="Write your answer here…" aria-label="Answer ${i+1}" maxlength="6000" ${q.saved?'readonly':''}>${esc(q.answer||'')}</textarea>${q.result?`<div class="result"><strong>${esc(q.result.mode)} · ${q.result.score==null?'Self-assessment needed':q.result.score+'%'}</strong><span>${esc(q.result.feedback)}</span>${!q.saved?'<small>Choose a self-grade below to save your score and replan.</small>':''}</div>`:''}${!q.saved?`<div class="between wrap">${btn('grade','Evaluate answer','ClipboardCheck','primary',i)}<div class="wrap"><select id="rating${i}" class="inline" aria-label="Self score">${[0,1,2,3,4,5].map(n=>opt(n,n+' / 5',3)).join('')}</select>${btn('rate','Self-grade','','secondary',i)}</div></div>`:''}<details class="noprint"><summary>Reference answer & sources</summary><p>${esc(q.reference||'No source answer available. Review your course material and self-grade.')}</p>${sources(q.refs)}</details>`,'paperitem stack')).join('')
}

function graph(subj){
 const order=path(subj.topics),chains=new Map()
 for(const t of order){
  const parent=chains.get(t.requires)||[]
  chains.set(t.id,[...parent,t])
 }
 const leaves=order.filter(t=>!order.some(o=>o.requires===t.id))
 const linked=leaves.filter(t=>t.requires)
 if(!linked.length)return '<div class="mutebox sm">Choose a prerequisite below to connect topics into a learning path.</div>'
 return '<div class="graph">'+linked.map(leaf=>'<div class="chain">'+chains.get(leaf.id).map(t=>'<span class="pill '+(weak(state,t)?'amber':task(t.id)?.done?'':'subtle')+'">'+esc(t.name)+'</span>').join(icon('ArrowRight',15))+'</div>').join('')+'</div>'
}
function paths(){
 return header('Learning path','Choose prerequisites to control the order of your sessions.',addSub())+'<div class="stack">'+(subs().map((s,i)=>card(title(esc(s.name),tile(i))+graph(s)+path(s.topics).map(t=>{
 const m=mastery(state,t),done=task(t.id)?.done
 return `<div class="node stack compact" style="${tint(i)}"><div class="between wrap"><h3>${esc(t.name)}</h3><span class="pill ${weak(state,t)?'amber':''}">${done?'Studied':task(t.id)?date(task(t.id).date):'Unscheduled'} · ${m===null?'Untested':m+'%'}</span></div><div class="between wrap"><label class="grow">Requires<select data-prereq="${esc(t.id)}">${opt('','No prerequisite',t.requires)+s.topics.filter(q=>q.id!==t.id).map(q=>opt(q.id,q.name,t.requires)).join('')}</select></label>${btn('quizTopic','Practice','NotebookPen','ghost',t.id)}</div></div>`
 }).join(''),'stack')).join('')||card(empty('Network','Create a learning path','Add a subject with at least two topics to link prerequisites.',addSub())))+'</div>'
}
function analytics(){
 const ds=Array.from({length:7},(_,i)=>add(today(),i-6))
 const series=ds.map(d=>sum(state.focus.filter(f=>f.date===d)))
 const sorted=topics().map(t=>({...t,m:mastery(state,t)})).sort((a,b)=>(a.m??101)-(b.m??101))
 return header('Learning analytics','Review your practice scores, coverage and focused study time.',btn('go','New practice','NotebookPen','primary','practice'))+`<div class="stack">${metrics()}<div class="grid">${examCard()}${card(title('Focus this week','<span class="pill">'+duration(series.reduce((a,b)=>a+b,0))+'</span>')+`<div class="chart">${ds.map((d,i)=>`<div class="bar"><span class="tiny">${series[i]}m</span><i style="height:${Math.round(series[i]*100/Math.max(1,...series))}px"></i><span class="tiny">${date(d,{weekday:'short'})}</span></div>`).join('')}</div><p class="sm">Completed Pomodoro sessions in the last seven days.</p>`,'stack')}</div>${card(title('Topic mastery',btn('go','View learning path','Network','ghost','path'))+'<p class="sm">Scores under 60% trigger closer reviews. Recent attempts carry more weight.</p>'+sorted.map(t=>`<div class="line row">${tile(index(t.sub.id))}<div class="grow"><h4>${esc(t.name)}</h4><span class="sm">${esc(t.sub.name)} · ${state.attempts.filter(x=>x.id===t.id).length} attempt${state.attempts.filter(x=>x.id===t.id).length===1?'':'s'}</span></div><span class="pill ${t.m==null?'subtle':t.m<60?'amber':''}">${t.m===null?'Untested':t.m+'%'}</span>${ib('quizTopic','NotebookPen','Practice '+t.name,t.id)}</div>`).join(''))}${card('<h3>How the estimates work</h3><p>Readiness gives 35% weight to the share of topics studied and 65% to average topic mastery. Untested topics contribute zero. Mastery weights up to five attempts from oldest to newest using weights 1 through 5. These figures support planning and do not predict an exam grade.</p>','stack compact')}</div>`
}
function agents(){
 const groups=[['Planning','Past papers → Mastery → Scheduler → Plan verifier'],['Document import','PDF.js text extraction → Syllabus → Student review'],['Tutor','Retrieval → Tutor → Citation verifier'],['Practice','Mastery → Examiner → Evaluator → Scheduler'],['Study activities','Scheduler → Coach → Session ID check']]
 return header('Agent lab','Inspect the workflow and measure retrieval on fixed examples.',aiMode())+`<div class="stack">${card(title('Evaluation benchmark')+`<p>Six built-in questions with known relevant documents. Local checks measure top-result accuracy and search time. Live checks additionally verify citation IDs and whether the expected document was cited.</p><div class="wrap">${btn('benchmark','Run local checks','Play','primary')}${enabled(config)?btn('benchmark','Run 6 cloud checks','Sparkles','secondary','live'):''}</div>${bench?`<h3>${bench.filter(r=>r.hit).length}/6 correct top results · ${(bench.reduce((a,b)=>a+b.ms,0)/6).toFixed(2)} ms average search</h3>`+bench.map(r=>`<div class="line"><div class="between"><span>${esc(r.query)}</span><span class="pill ${r.hit?'':'amber'}">${r.hit?'Hit':'Miss'} · ${r.ms} ms</span></div>${r.mode?`<small>${esc(r.mode)} · Valid citation IDs: ${r.valid?'yes':'no'} · Expected source cited: ${r.cited?'yes':'no'}</small>`:''}</div>`).join('')+btn('benchExport','Download results','Download'):''}`,'stack')}<div class="grid">${card(title('Agent workflows')+groups.map(([k,v])=>`<div class="line"><h4>${k}</h4><p class="sm">${v}</p></div>`).join('')+'<p class="sm" style="margin-top:20px">A coordinator routes tasks between rule-based and model-backed agents. Tutor, Examiner, Evaluator and Coach use Groq when enabled. Citation checks validate references, not factual accuracy.</p>')}${card(title('Recent activity')+(flow.events.slice(0,12).map(e=>`<div class="between line"><div><strong>${esc(e.name)}</strong><div class="tiny">${e.time} · ${e.ms} ms</div></div><span class="pill ${e.status==='Done'?'':'red'}">${e.status}</span></div>`).join('')||'<p>Run a workflow to see activity.</p>'))}</div></div>`
}
function cloudPanel(){
 const on=enabled(config)
 return `<div class="stack"><div class="between wrap"><h2>Groq Cloud AI</h2><span class="pill">${on?(serverGroq?'Server key':'Session key'):'AI off'}</span></div>
 <label>Cloud model<select id="cloudModel">${Object.entries(models).map(([id,name])=>opt(id,name,config.model)).join('')}</select></label>
 <p class="sm">Groq runs the model in the cloud. When you use AI, Groq receives relevant study text, questions and answers. Avoid sensitive information.</p>
 ${on?`<div class="wrap">${btn('checkAI','Test connection','Sparkles','primary')}${btn('disconnect',serverGroq?'Pause AI':'Disconnect')}</div>`:serverGroq?btn('resumeAI','Enable Groq','Sparkles','primary'):
 `<form id="ai" class="stack compact"><label>Groq API key<input id="key" type="password" autocomplete="off" spellcheck="false" required placeholder="gsk_…"></label><button class="primary">Connect and test</button><small>Cleared on reload. <a href="https://console.groq.com/keys" rel="noopener noreferrer" target="_blank">Get a Groq key</a></small></form>`}
 <div id="aiStatus" role="status" class="sm">${on?(serverGroq?'Groq is enabled automatically using the private server key.':'Groq is enabled in this tab.'):'Planning, note search and self-grading remain available.'}</div>
 <small>Use a Groq Free Plan key for free access. Account limits apply. <a href="https://console.groq.com/docs/rate-limits" rel="noopener noreferrer" target="_blank">View limits</a></small></div>`
}
function settings(){
 return header('Settings','Manage your study routines and optional AI connection.')+`<div class="grid"><div class="stack">${card(`${cloudPanel()}`)}${card('<h2>Study availability</h2><p>'+state.hours+' hours per day starting '+state.time+'</p>'+btn('availability','Edit availability','Clock3'),'stack compact')}</div><div class="stack">${card(`<form id="pomSettings" class="stack"><h2>Pomodoro timer</h2>${['Focus','Short break','Long break'].map((name,i)=>`<label>${name} (minutes)<input id="duration${i}" type="number" min="1" max="120" required value="${state.durations[i]}"></label>`).join('')}<span class="sm">Saving resets the current timer. A long break follows every four completed focus sessions.</span><button class="primary">Save timer</button></form>`)}${card('<h2>Workspace</h2><p>Data is stored in this browser. Keep a private backup of your plan, scores and document text before changing devices.</p><div class="wrap">'+btn('backup','Download backup','Download')+btn('restore','Restore backup','Upload')+'</div>'+(state.demo?btn('fresh','Start my plan','Plus'):''),'stack compact')}</div></div>`
}
const views={home,schedule:schedulePage,library,tutor,practice,path:paths,analytics,agents,settings}
function render(){
 if(focus){$('focusView').innerHTML=timerCard();tick();return}
 nav();main.innerHTML=(dbFail?'<div class="notice">Browser storage unavailable. Changes may be lost on reload.</div>':'')+views[page]()
 if($('chatlog'))$('chatlog').scrollTop=$('chatlog').scrollHeight
 tick()
}
function go(p){page=p;modal.close();render();window.scrollTo(0,0)}
function newTimer(mode=0,tid='',round=0){const left=state.durations[mode]*60;return {mode,tid,round,total:left,left,end:null}}
function timer(){return state.timer||(state.timer=newTimer(0,pending()[0]?.id||''))}
function timerCard(){
 const t=timer(),m=t.mode,items=pending()
 if(!t.end&&t.left===t.total&&t.tid&&(!task(t.tid)||task(t.tid).done))t.tid=items[0]?.id||''
 if(t.tid&&task(t.tid)&&!items.some(x=>x.id===t.tid))items.unshift(task(t.tid))
 return card(`<div class="between"><h2>${focus?'Focus mode':'Pomodoro'}</h2><div class="wrap">${focus?'':ib('go','Settings2','Timer settings','settings')}${ib('focus',focus?'Minimize2':'Expand',focus?'Exit focus mode':'Enter focus mode')}</div></div><div class="dial"><svg viewBox="0 0 184 184"><circle cx="92" cy="92" r="84" stroke="${focus?'#35594d':'#d0e4d9'}"/><circle id="arc" cx="92" cy="92" r="84" stroke="${focus?'#a6eac4':'#24795d'}" stroke-dasharray="527.788" stroke-dashoffset="0"/></svg><div class="center"><div class="clock" id="clock">25:00</div><div class="sm">${['Focus','Short break','Long break'][m]}</div></div></div><select id="timerTopic" aria-label="Focus session" ${t.end||t.left!==t.total?'disabled':''}>${opt('','Free focus',t.tid)+items.map(x=>opt(x.id,x.topic+' · '+date(x.date),t.tid)).join('')}</select><div class="row compact">${btn('toggle',t.end?'Pause':t.left<t.total?'Resume':m?'Start break':'Start focus',t.end?'Pause':'Play','primary grow')}${ib('reset','RotateCcw','Reset timer','','secondary')}</div><div class="between"><span class="sm">${t.round%4} / 4 sessions</span>${btn('switch',m?'Skip break':'Take a break','Coffee','ghost')}</div>${focus&&t.tid&&task(t.tid)?`<div class="center"><h3>${esc(task(t.tid).topic)}</h3><p class="sm">${esc(state.advice[t.tid]||'Study without distractions. Press Esc to return.')}</p></div>`:''}`,'timer stack compact')
}
function tick(){
 const t=timer(),left=remaining(t)
 if(t.end&&left===0){
  if(t.mode===0){const finished=new Date(t.end);state.focus.push({date:new Date(t.end-finished.getTimezoneOffset()*60000).toISOString().slice(0,10),minutes:t.total/60,tid:t.tid});t.round++}
  state.timer=newTimer(t.mode?0:t.round%4?1:2,t.tid,t.round);save();if(focus||page==='home')render()
  toast(t.mode?'Break finished. Ready to focus.':'Focus session saved. Time for a break.');return
 }
 if($('clock')){
  $('clock').textContent=String(Math.floor(left/60)).padStart(2,'0')+':'+String(left%60).padStart(2,'0')
  $('arc').setAttribute('stroke-dashoffset',527.788*(1-left/t.total))
 }
 document.title=t.end?Math.floor(left/60)+':'+String(left%60).padStart(2,'0')+' · StudyPilot AI':'StudyPilot AI · '+pages[page][0]
}
function toggleFocus(){
 focus=!focus;document.body.classList.toggle('focus',focus)
 if(focus){const div=document.createElement('div');div.id='focusView';document.body.append(div);main.replaceChildren()}
 else $('focusView')?.remove()
 modal.close();render()
}
function subjectForm(id='',names=[],suggested=''){
 const s=sub(id)
 openDialog(s?'Edit subject':'Add subject',`<form id="subjectForm" class="stack" data-id="${esc(id)}"><label>Subject name<input id="name" required maxlength="100" value="${esc(s?.name||suggested)}" placeholder="e.g. Data Science"></label><div class="formrow"><label>Exam date<input type="date" required id="exam" min="${add(state.start>today()?state.start:today(),1)}" value="${s?.exam||add(state.start>today()?state.start:today(),14)}"></label><label>Difficulty<select id="difficulty">${['Easy','Medium','Hard'].map(x=>opt(x,x,s?.difficulty||'Medium')).join('')}</select></label></div><label>Topics, one per line<textarea id="topics" rows="7" required placeholder="Classification&#10;Clustering">${esc([...(s?.topics.map(t=>t.name)||[]),...names].join('\n'))}</textarea></label>${sourceDraft&&enabled(config)?'<div class="stack compact">'+btn('refine','Refine with Groq','Sparkles')+'<small>Sends up to 20,000 characters in one or two requests to Groq for topic extraction. Review the returned list.</small></div>':''}<p class="sm">Review topic names before saving. Removing or renaming a topic clears its previous scores and sessions.</p><button class="primary">Save and update plan</button></form>`)
}
function fileForm(type='syllabus'){
 sourceDraft=null
 openDialog('Import study material',`<form id="importForm" class="stack"><label>Document type<select id="type">${[['syllabus','Syllabus'],['notes','Study notes'],['paper','Previous exam paper']].map(([id,name])=>opt(id,name,type)).join('')}</select></label><label>Assign to${pickSub('docSubject','','New subject for syllabus / all subjects for notes')}</label><label>PDF, TXT or Markdown<input id="file" required type="file" accept=".pdf,.txt,.md"></label><p class="sm">Up to 12 MB and 150 PDF pages. Use searchable PDFs. Text is extracted on your device.</p><button class="primary">Read document</button></form>`)
}
function download(name,content,mime='text/plain'){
 const url=URL.createObjectURL(new Blob([content],{type:mime})),a=document.createElement('a')
 a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)
}
function calendarDialog(){
 const xs=pending()
 openDialog('Add to calendar',xs.length?`<p>Calendar times use your local time. The first session starts at ${state.time}. Save one event in Google Calendar, or import the complete schedule using an ICS file.</p><select id="event" aria-label="Calendar event">${xs.map(x=>opt(x.id,date(x.date)+' · '+x.topic+' · '+x.kind)).join('')}</select><div class="wrap">${btn('google','Open Google Calendar','CalendarPlus','primary')}${btn('ics','Export all (.ics)','Download')}</div><small>These are one-time exports. Changes to the plan do not update previously saved events.</small>`:'<p>No pending study sessions to export.</p>')
}
function details(id){
 const t=task(id)
 openDialog(t.topic,`<p>${esc(sub(t.subject)?.name)} · ${date(t.date)} · ${t.minutes} min · ${t.kind}</p><h3>Why this session?</h3><div class="stack compact">${(t.reasons||['Previously completed']).map(x=>'<div>'+esc(x)+'</div>').join('')}</div><div class="mutebox">${esc(state.advice[id]||(t.stage?'Recall the main ideas without notes, then check your work.':'Summarize the topic and solve a practice question.'))}</div><div class="wrap">${btn('startTask','Focus','Play','primary',id)}${btn('quizTopic','Practice','NotebookPen','secondary',t.tid)}${btn('askTopic','Ask tutor','MessagesSquare','secondary',t.tid)}</div>`)
}
function record(q,score,mode){
 if(q.saved)return
 q.saved=true;state.attempts.push({id:q.tid,score,date:today(),mode})
 plan();render();toast('Score saved. Study priorities updated.')
}
function resetTransient(){
 paper=null;subject='';paperScope='';chat=[];selected=today();sourceDraft=null;tab='day';taskFilter='all'
}
function confirmAction(title,text,act,id=''){openDialog(title,'<p>'+esc(text)+'</p><div class="wrap">'+btn(act,'Continue','','primary',id)+btn('close','Cancel')+'</div>')}
function cleanup(){
 const ids=new Set(topics().map(t=>t.id))
 state.attempts=state.attempts.filter(a=>ids.has(a.id))
 if(state.timer?.tid&&!ids.has(state.timer.tid.split('~')[0]))state.timer=null
 paper=null;chat=[];subject=paperScope=''
}

Object.assign(actions,{
 go,close:()=>modal.close(),details,calendar:calendarDialog,
 refine:async()=>{
  const form=$('subjectForm'),names=await flow.run('Syllabus refinement',{config,pages:sourceDraft.pages})
  if(form!==$('subjectForm')||!modal.open)return
  const merged=[...(sub(form.dataset.id)?.topics.map(t=>t.name)||[]),...names]
  $('topics').value=[...new Set(merged)].join('\n')
  toast('Groq suggested '+names.length+' topics. Check against the syllabus.')
 },
 date:v=>{selected=v;render()},step:v=>{selected=add(selected,+v);render()},
 tab:v=>{tab=v;render()},filter:v=>{taskFilter=v;render()},
 subject:v=>{sourceDraft=null;subjectForm(v)},import:v=>fileForm(v||'syllabus'),
 fresh:()=>confirmAction('Start your workspace','This clears the sample workspace, including any changes made to it. Download a backup from Settings if needed.','doFresh'),
 doFresh:()=>{state=blank();resetTransient();save();go('library');subjectForm()},
 deleteSub:id=>confirmAction('Delete subject','Remove this subject, its sessions and its scores? Associated documents will stay in the library.','doDelete',id),
 doDelete:id=>{state.subjects=subs().filter(x=>x.id!==id);state.docs.forEach(d=>{if(d.sub===id)d.sub=''});cleanup();plan();go('library')},
 read:id=>{const d=state.docs.find(x=>x.id===id);openDialog(d.name,`<div class="stack">${d.pages.map((p,i)=>'<div><h3>Page '+(i+1)+'</h3><p class="source">'+esc(p)+'</p></div>').join('')}</div>`)},
 deleteDoc:id=>confirmAction('Remove document','This removes the document from search and paper analysis. Topics already saved will remain.','doRemove',id),
 doRemove:id=>{state.docs=state.docs.filter(x=>x.id!==id);chat=[];paper=null;plan();go('library')},
 availability:()=>openDialog('Study availability',`<form id="availabilityForm" class="stack"><label>Plan start<input required type="date" id="start" value="${state.start}"></label><div class="formrow"><label>Daily hours<input id="hours" required type="number" min="0.5" max="12" step="0.5" value="${state.hours}"></label><label>Daily start time<input id="daytime" required type="time" value="${state.time}"></label></div><p class="sm">Replanning keeps completed work and moves missed sessions to available days before their exams.</p><button class="primary">Save and replan</button></form>`),
 replan:()=>{plan();selected=today();render();toast('Replanned unfinished work. Completed sessions are preserved.')},
 coach:async()=>{
  if(!enabled(config)){go('settings');toast('Connect Groq to generate study activities.');return}
  const items=pending().slice(0,30);if(!items.length)throw Error('No unfinished sessions.')
  const advice=await flow.run('Coach',{state,config,items})
  Object.assign(state.advice,advice);save();render();toast('Open a session to see its generated study activity.')
 },
 csv:()=>{const cell=x=>'"'+String(x).replace(/"/g,'""').replace(/^[\s]*[=+@-]/,"'$&")+'"'
 download('study-plan.csv',[['Date','Subject','Topic','Type','Minutes','Complete','Activity'],...state.tasks.map(t=>[t.date,sub(t.subject)?.name||'',t.topic,t.kind,t.minutes,t.done,state.advice[t.id]||''])].map(r=>r.map(cell).join(',')).join('\r\n'),'text/csv')},
 google:()=>{const t=task($('event').value),url=new URL('https://calendar.google.com/calendar/render')
 url.search=new URLSearchParams({action:'TEMPLATE',text:t.kind+' · '+t.topic,dates:eventTimes(t,state.time).join('/'),details:sub(t.subject).name+' · StudyPilot AI'});window.open(url.href,'_blank','noopener,noreferrer')},
 ics:()=>download('study-plan.ics',calendar(pending(),state.time),'text/calendar'),
 focus:toggleFocus,
 startTask:id=>{
  const t=timer()
  if((t.end||t.left<t.total)&&t.tid!==id){confirmAction('Switch session','Starting a different session will reset the current countdown.','replaceTimer',id);return}
  if(t.tid!==id||t.mode)state.timer=newTimer(0,id,t.round)
  const current=timer();if(!current.end)current.end=Date.now()+current.left*1000;save();toggleFocus()
 },
 replaceTimer:id=>{state.timer=newTimer(0,id,timer().round);actions.startTask(id)},
 toggle:()=>{const t=timer();if(t.end&&remaining(t)===0){tick();return}if(t.end){t.left=remaining(t);t.end=null}else t.end=Date.now()+t.left*1000;save();render()},
 reset:()=>{const t=timer();state.timer=newTimer(t.mode,t.tid,t.round);save();render()},
 switch:()=>{const t=timer();state.timer=newTimer(t.mode?0:1,t.tid,t.round);save();render()},
 clearChat:()=>{chat=[];render()},suggest:v=>{$('query').value='Explain '+v;$('query').focus()},
 askTopic:id=>{subject=topic(id).sub.id;go('tutor');actions.suggest(topic(id).name)},
 quizTopic:async id=>{const t=topic(id);paperScope=t.sub.id;paper=await flow.exam(state,paperScope,1,config,id);go('practice')},
 grade:async v=>{const q=paper.items[+v];if(!q.answer?.trim())throw Error('Write your answer before evaluating it.')
 q.result=await flow.grade(q,q.answer,config)
 if(q.result.score!=null&&q.result.mode==='Groq estimate')record(q,q.result.score,q.result.mode)
 else render()},
 rate:v=>{const q=paper.items[+v],score=Number($('rating'+v).value)*20;q.result={mode:'Self-assessment',score,feedback:'Saved to your mastery history.'};record(q,score,'self')},
 print:()=>window.print(),
 benchmark:async v=>{bench=await benchmark(v==='live'?config:{});render()},
 benchExport:()=>download('studypilot-benchmark.json',JSON.stringify(bench,null,2),'application/json'),
 checkAI:async()=>{
  const out=$('aiStatus')
  out.textContent='Checking Groq with one short request…'
  try{
   const r=await generate(config,'check',{})
   out.textContent=r.ok===true?'Connected. '+models[config.model]+' returned a valid response.':'Groq responded with an unexpected format.'
  }catch(e){out.textContent=e.message}
 },
 disconnect:()=>{config.key='';config.hosted=false;render();toast(serverGroq?'Cloud AI paused until you enable it or reload.':'Groq disconnected.')},
 resumeAI:()=>{config.hosted=serverGroq;render()},
 backup:()=>download('studypilot-backup.json',JSON.stringify({...state,timer:null}),'application/json'),
 restore:()=>openDialog('Restore a backup','<form id="restoreForm" class="stack"><p>Restoring replaces this workspace. Select your own StudyPilot backup.</p><input id="restoreFile" required type="file" accept=".json"><button class="primary">Replace workspace</button></form>')
})
const forms={
 subjectForm:f=>{
  const id=f.dataset.id||uid(),old=sub(id),name=$('name').value.trim(),exam=$('exam').value
  const raw=$('topics').value.split(/[;\n]/).map(x=>x.trim()).filter(Boolean)
  const names=[...new Map(raw.map(x=>[normalize(x),x])).values()]
  if(!name||!names.length||names.length>100)throw Error('Enter a subject name and 1–100 topics.')
  if(topics().length-(old?.topics.length||0)+names.length>300)throw Error('This workspace supports up to 300 topics.')
  const newTopics=names.map(name=>({...old?.topics.find(t=>normalize(t.name)===normalize(name)),name})).map(t=>({...t,id:t.id||uid(),requires:t.requires||''}))
  for(const t of newTopics)if(!newTopics.some(q=>q.id===t.requires))t.requires=''
  const next={id,name,exam,difficulty:$('difficulty').value,topics:newTopics}
  const draft={...state,subjects:old?subs().map(s=>s.id===id?next:s):[...subs(),next],docs:sourceDraft?[...state.docs,{...sourceDraft,sub:id}]:state.docs}
  Object.assign(draft,flow.plan(draft));state=draft;sourceDraft=null;cleanup();save();selected=state.start>today()?state.start:today();go('schedule')
 },
 importForm:async()=>{
  const file=$('file').files[0],type=$('type').value,sid=$('docSubject').value
  const pages=await readDocument(file)
  sourceDraft={id:uid(),name:file.name,sub:sid,type,pages}
  const missing=pages.filter(x=>!x.trim()).length
  if(type==='syllabus'){
   const names=flow.run('Syllabus',{pages})
   subjectForm(sid,names,file.name.replace(/\.[^.]+$/,''))
   $('warning').textContent='Extracted '+names.length+' suggested topics. Review and edit before saving.'+(missing?' '+missing+' pages lacked text.':'')
  }else{
   state.docs.push(sourceDraft);sourceDraft=null;plan();go('library');toast('Document indexed.'+(missing?' '+missing+' pages lacked text.':''))
  }
 },
 availabilityForm:()=>{
  const hours=Number($('hours').value),time=$('daytime').value,[h,m]=time.split(':').map(Number),start=$('start').value
  if(h*60+m+hours*60>1440)throw Error('Choose an earlier start so the study day ends by midnight.')
  if(subs().some(s=>s.exam>today()&&s.exam<=start))throw Error('Choose a start date before the next exam.')
  const draft={...state,start,hours,time};Object.assign(draft,flow.plan(draft));state=draft;selected=start>today()?start:today();save();modal.close();render()
 },
 ask:async()=>{
  const query=$('query').value.trim();if(!query)return
  const answer=await flow.ask(state,query,subject,config,level,chat.filter(x=>x.sub===subject).slice(-2).map(x=>x.query))
  chat.push({...answer,query,sub:subject});render()
 },
 generate:async()=>{paperScope=$('paperSubject').value;paper=await flow.exam(state,paperScope,Number($('count').value),config);render()},
 ai:async()=>{
  if(serverGroq)return
  const input=$('key'),key=validKey(input.value.trim())
  input.value=''
  const out=$('aiStatus')
  out.textContent='Checking Groq…'
  try{
   const check=await generate({key,model:config.model},'check',{})
   if(check.ok!==true)throw Error('Unexpected response. Try again.')
   config.key=key;render();$('aiStatus').textContent='Connected to '+models[config.model]+' on Groq.'
  }catch(e){out.textContent=e.message}
 },
 pomSettings:()=>{state.durations=[0,1,2].map(i=>Number($('duration'+i).value));state.timer=newTimer(0,timer().tid,timer().round);save();go('home')},
 restoreForm:async()=>{
  const f=$('restoreFile').files[0];if(f.size>20000000)throw Error('Backup too large.')
  const d=JSON.parse(await f.text())
  if(!['subjects','docs','focus','attempts','tasks','durations'].every(k=>Array.isArray(d[k]))||!/^\d{2}:\d{2}$/.test(d.time)||!/^\d{4}-\d\d-\d\d$/.test(d.start)||d.durations.length!==3||d.durations.some(n=>!Number.isInteger(n)||n<1||n>120)||!Number.isFinite(d.hours))throw Error('Invalid StudyPilot backup.')
  const ids=new Set()
  for(const s of d.subjects){
   if(!/^\d{4}-\d\d-\d\d$/.test(s.exam))throw Error('Invalid exam date.')
   for(const o of [s,...s.topics]){if(typeof o.id!=='string'||!/^[\w-]+$/.test(o.id)||ids.has(o.id)||typeof o.name!=='string')throw Error('Invalid topic or subject.');ids.add(o.id)}
  }
  for(const t of d.tasks)if(!/^\d{4}-\d\d-\d\d$/.test(t.date)||!Number.isFinite(t.minutes)||!Number.isFinite(t.stage)||!['Study','Review'].includes(t.kind)||typeof t.id!=='string'||!/^[-~\w]+$/.test(t.id)||!Array.isArray(t.reasons||[]))throw Error('Invalid session.')
  if(d.docs.some(doc=>!['syllabus','paper','notes'].includes(doc.type)))throw Error('Unknown document type.')
  if(d.attempts.some(a=>!Number.isFinite(a.score))||d.focus.some(x=>!Number.isFinite(x.minutes))||d.docs.some(q=>!q.pages.every(p=>typeof p==='string'))||allTopics(d).length>300)throw Error('Invalid records.')
  d.timer=null;d.advice=d.advice||{};Object.assign(d,flow.plan(d));state=d;resetTransient();save();go('home')
 }
}
let busy=false
async function run(fn,button){
 if(busy){toast('Please wait for the current operation to finish.');return}
 try{
  const result=fn()
  if(result instanceof Promise){
   busy=true;const prev=button?.innerHTML
   if(button){button.disabled=true;button.textContent='Working…'}
   try{await result}finally{busy=false;if(button){button.disabled=false;button.innerHTML=prev}}
  }
 }catch(e){toast(e.message||'Please check the input and try again.')}
}
document.addEventListener('click',e=>{
 const b=e.target.closest('button[data-a]');if(!b)return
 const a=b.dataset.a
 if(actions[a])run(()=>actions[a](b.dataset.v),b)
})
document.addEventListener('submit',e=>{e.preventDefault();const f=e.target;if(forms[f.id])run(()=>forms[f.id](f),e.submitter)})
document.addEventListener('input',e=>{if(e.target.dataset.answer!==undefined)paper.items[+e.target.dataset.answer].answer=e.target.value})
document.addEventListener('change',e=>{
 const el=e.target,v=el.value
 if(el.id==='cloudModel'){
  if(!busy&&Object.hasOwn(models,v))config.model=v
  el.value=config.model
  if(!busy)render()
 }else if(el.dataset.check){
  const x=task(el.dataset.check)
  if(x.stage&&el.checked&&state.tasks.some(t=>t.tid===x.tid&&t.stage<x.stage&&!t.done)){el.checked=false;toast('Complete the earlier session first.');return}
  if(el.checked&&x.date>today()){el.checked=false;toast('This session is scheduled for '+date(x.date)+'. Replan to bring work forward.');return}
  x.done=el.checked
  if(!x.done)for(const t of state.tasks)if(t.tid===x.tid&&t.stage>x.stage)t.done=false
  if(x.done&&x.stage===0&&x.previous&&!task(x.previous)?.done){
   x.done=false;el.checked=false;toast('Complete the prerequisite first.');return
  }
  if(x.done)x.date=today()
  plan();render()
 }else if(el.dataset.prereq){
  const entry=topic(el.dataset.prereq),t=entry.sub.topics.find(q=>q.id===entry.id),prev=t.requires;t.requires=v
  try{plan();render();toast('Prerequisite saved and sessions reordered.')}catch(e){t.requires=prev;el.value=prev;toast(e.message)}
 }else if(el.id==='subFilter'){subject=v;if(page==='tutor')chat=[];render()}
 else if(el.id==='level')level=v
 else if(el.id==='timerTopic'){timer().tid=v;save()}
})
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&focus&&!modal.open)toggleFocus()})
setInterval(()=>{if(state.planned!==today()&&!modal.open&&!busy){plan();selected=today();render()}else tick()},1000)
render()
