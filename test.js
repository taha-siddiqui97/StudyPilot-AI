// Run with Node.js 22+. No network or API credentials required.
import assert from "node:assert/strict"
async function suite(){
 const {add,allTopics,schedule,mastery,weak,readiness,syllabus,retrieve,validCitations,analyzePapers,calendar,eventTimes,remaining,path} = await import('./public/engine.mjs')
 const {Orchestrator,benchmark} = await import('./public/agents.mjs')
 let count=0
 async function test(name,fn){await fn();count++;console.log('PASS',name)}
 const base='2026-12-21'
 const make=()=>({start:base,hours:2,attempts:[],tasks:[],docs:[],subjects:[
  {id:'ml',name:'Learning',exam:add(base,8),difficulty:'Hard',topics:[{id:'a',name:'Decision trees'},{id:'b',name:'Regression'},{id:'c',name:'Pruning',requires:'a'}]},
  {id:'db',name:'Databases',exam:add(base,13),difficulty:'Medium',topics:[{id:'d',name:'Primary key'},{id:'e',name:'Normalization'}]}
 ]})
 const s=make(),plan=schedule(s,base),agent=new Orchestrator()
 const all=plan.tasks
 await test('All primary topics have sessions',()=>assert.equal(all.filter(t=>!t.stage).length,5))
 await test('No duplicate session IDs',()=>assert.equal(new Set(all.map(t=>t.id)).size,all.length))
 await test('Deadline is exclusive',()=>assert(all.every(t=>t.date<t.exam)))
 await test('Per-day capacity holds',()=>assert(all.every(t=>t.offset+t.minutes<=120)))
 await test('Prerequisites precede dependent sessions',()=>assert(all.findIndex(x=>x.id==='a')<all.findIndex(x=>x.id==='c')))
 await test('Cycle protection',()=>assert.throws(()=>path([{id:'x',requires:'y'},{id:'y',requires:'x'}]),/Circular/))
 await test('Invalid duration rejected',()=>assert.throws(()=>schedule({...s,hours:0},base)))
 await test('Unworkable plan returns unscheduled topics',()=>{const x=make();x.subjects[0].exam=add(base,1);x.hours=1;assert.equal(schedule(x,base).unscheduled.length,2)})
 await test('Past exams excluded from new sessions',()=>assert.equal(schedule(s,add(base,20)).tasks.length,0))
 await test('Missed work moves forward, completion survives',()=>{
  const prev=all.map((t,i)=>({...t,done:i===0}))
  const r=schedule({...s,tasks:prev},add(base,2))
  assert.equal(r.tasks.filter(t=>t.done).length,1)
  assert.equal(r.tasks[0].date,base)
  assert(r.tasks.filter(t=>!t.done).every(t=>t.date>=add(base,2)))
 })
 await test('Weak topic priority changes the plan',()=>{
  const x=make();x.attempts=[{id:'b',score:30}]
  assert.equal(schedule(x,base).tasks[0].id,'b')
 })
 await test('Spaced repetition shortens the gap for weak topics',()=>{
  const x=make();x.subjects=x.subjects.slice(0,1);x.subjects[0].topics=x.subjects[0].topics.slice(0,1)
  const a=schedule(x,base);x.attempts=[{id:'a',score:20}];const b=schedule(x,base)
  assert.equal(a.tasks[2].date,add(base,4));assert.equal(b.tasks[2].date,add(base,3))
 })
 await test('Recency weighting and weak cutoff',()=>{
  const x=make(),t=allTopics(x)[0]
  assert.equal(mastery(x,t),null);assert(!weak(x,t))
  x.attempts=[{id:'a',score:90},{id:'a',score:30}]
  assert.equal(mastery(x,t),50);assert(weak(x,t))
 })
 await test('Readiness treats untested content conservatively',()=>{
  const x=make();x.tasks=[{id:'a',done:true}];x.attempts=[{id:'a',score:100}]
  assert.equal(readiness(x,x.subjects[0]).score,33)
 })
 await test('Syllabus cleaning, heading detection and deduplication',()=>assert.deepEqual(syllabus(['Unit 1: Regression\n• Decision trees\nPage 1\n2. Regression','Module II: Clustering\nReferences\nBook title']),['Regression','Decision trees','Clustering']))
 const docs=[{id:'1',name:'ML',sub:'ml',type:'notes',pages:['Decision trees use feature tests to split data.','Regression predicts numerical targets.']},{id:'2',name:'DB',sub:'db',type:'notes',pages:['A primary key uniquely identifies each row.']}]
 await test('Retrieval preserves source page',()=>assert.equal(retrieve(docs,'What is regression?')[0].page,2))
 await test('Subject filter prevents unrelated retrieval',()=>assert.equal(retrieve(docs,'What is regression?','db').length,0))
 await test('Unknown query abstains',()=>assert.equal(retrieve(docs,'astrophysics').length,0))
 await test('Invalid source number fails citation checks',()=>assert(!validCitations('Wrong [9]',docs)))
 await test('Repeated past paper questions and marks',()=>{
  const x=make();x.docs=[{id:'a',type:'paper',name:'2024',pages:['Explain regression [5]\nDefine regression. 3 marks']},{id:'b',type:'paper',name:'2025',pages:['Discuss regression [10]']}]
  const row=analyzePapers(x)[0];assert.equal(row.files,2);assert.equal(row.count,3);assert.equal(row.marks,18)
 })
 await test('ICS events include stable IDs and valid local times',()=>{
  assert.deepEqual(eventTimes(all[0],'17:00'),['20261221T170000','20261221T180000'])
  assert.equal((calendar(all,'17:00').match(/BEGIN:VEVENT/g)||[]).length,all.length)
 })
 await test('Pomodoro uses elapsed clock time and supports pause',()=>{assert.equal(remaining({end:100000},20000),80);assert.equal(remaining({end:100000},100001),0);assert.equal(remaining({end:null,left:31},999999),31)})
 await test('Local tutor quotes source',async()=>{const r=await agent.ask({...s,docs},'Regression','ml',{},'Beginner');assert.match(r.answer,/numerical targets.*\[1\]/)})
 await test('Local practice produces a bounded paper',async()=>{const r=await agent.exam(s,'db',10,{});assert.equal(r.items.length,6);assert(r.items.every(q=>['d','e'].includes(q.tid)))})
 await test('No reference produces no numeric local grade',async()=>assert.equal((await agent.grade({topic:'Unknown',reference:''},'Answer',{})).score,null))
 await test('Retrieval benchmark checks all six examples',async()=>{const b=await benchmark();assert.equal(b.length,6);assert(b.every(x=>x.hit))})
 const original=global.fetch,config={key:'gsk_'+'x'.repeat(32)}
 const mock=data=>global.fetch=async()=>({ok:true,json:async()=>({choices:[{message:{content:JSON.stringify(data)}}]})})
 try{
  await test('Mocked tutor accepts cited output',async()=>{mock({answer:'Predicts numbers [1].'});assert.match((await agent.ask({...s,docs},'Regression','ml',config,'Beginner')).mode,/Groq/)})
  await test('Mocked unsupported citations revert to excerpts',async()=>{mock({answer:'Unverified [5]'});assert.match((await agent.ask({...s,docs},'Regression','ml',config,'Beginner')).mode,/Local/)})
  await test('Mocked paper preserves assigned topic IDs',async()=>{mock({items:[{question:'Explain a tree',reference:'Branching feature tests',tid:'changed'}]});const r=await agent.exam(s,'ml',1,config,'a');assert.equal(r.items[0].tid,'a');assert.equal(r.mode,'Groq practice')})
  await test('Mocked answer evaluation validates the returned score',async()=>{mock({score:81,feedback:'Good'});assert.equal((await agent.grade({question:'Q',refs:[],reference:'R'},'A',config)).score,81)})
  await test('Mocked grade outside the allowed range triggers fallback',async()=>{mock({score:125,feedback:'Oops'});assert.match((await agent.grade({topic:'x',question:'Q',refs:[],reference:'R'},'A',config)).mode,/Local/)})
  await test('Mocked coach cannot add unknown session IDs',async()=>{mock({exercises:all.map((x,i)=>i?'':'Exercise'),unknown:'Edit dates'});assert.deepEqual(await agent.run('Coach',{items:all,config}),{a:'Exercise'})})
  await test('Mocked syllabus refinement filters invalid titles',async()=>{mock({topics:['Trees','',null]});assert.deepEqual(await agent.run('Syllabus refinement',{pages:['Trees'],config}),['Trees'])})
 }finally{global.fetch=original}
 await test('Stress test 60 generated workloads',()=>{
  for(let n=1;n<=60;n++){
   const x=make();x.hours=(1+n%8)/2;x.subjects[0].exam=add(base,1+n%10)
   const r=agent.plan(x,base)
   assert(r.tasks.every(t=>t.date<t.exam&&t.offset+t.minutes<=x.hours*60))
   assert.equal(r.tasks.filter(t=>!t.stage).length+r.unscheduled.length,5)
  }
 })
 console.log(count+' checks passed. Live Groq calls excluded.')
}
suite().catch(err=>{console.error(err);process.exitCode=1})
