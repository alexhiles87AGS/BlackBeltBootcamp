import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);const modules=new Map();let checks=0;
const memory=new Map();const localStorage={getItem:k=>memory.get(k)||null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)};
function load(path){if(modules.has(path))return modules.get(path);const out={};modules.set(path,out);const js=ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX}}).outputText;const relative=(specifier)=>specifier.endsWith('.json')?{default:JSON.parse(fs.readFileSync('src/data/'+specifier.split('/').pop(),'utf8'))}:specifier==='./discovery'?load('src/v5/discovery.ts'):specifier==='./inventory'?load('src/v5/inventory.ts'):specifier==='../services/domain'?load('src/services/domain.ts'):specifier==='./cache'||specifier==='../services/cache'?load('src/services/cache.ts'):require(specifier);vm.runInNewContext(`(function(exports,require){${js}\n})`,{localStorage,window:{dispatchEvent(){}},CustomEvent:class{},console,Date,Map,Set,Object,JSON,setTimeout,clearTimeout})(out,relative);return out;}
const check=(a,b)=>{assert.deepEqual(JSON.parse(JSON.stringify(a)),JSON.parse(JSON.stringify(b)));checks++};

{
 const {readiness,report,movement,target}=load('src/v5/intelligence.ts')
 const day='2026-12-24',c={day,energy:2,sleep:2,soreness:0}
 check(readiness(c,day),'ready');check(readiness(c,'2026-12-25'),'unknown')
 check(readiness({...c,energy:0},day),'recover');check(readiness({...c,soreness:1},day),'steady')
 const l={completed:true,date:day,exercise_id:'bench',exercise_name:'Bench Press',sets:[{completed:true,weight:'30',reps:'10'}]}
 check(target(l,undefined,'ready'),{weight:30,reps:11})
 check(target(l,{planned_reps:'8-10'},'ready'),{weight:30.5,reps:8})
 check(target(l,{planned_reps:'8-10',planned_weight:'30'},'ready'),null)
 check(target(l,{planned_reps:'10'},'ready'),null)
 check(target(l,undefined,'recover'),null);check(target({...l,rpe:9},undefined,'ready'),null)
 check(movement('Smith bench press'),movement('Dumbbell chest press'))
 const e={status:'completed',date:day,type:'BJJ',title:'Sparring'}
 const r=report([e,e,{...e,date:'2026-12-25'}],[l,{...l,date:'2026-12-17',sets:[{completed:true,weight:'30',reps:'9'}]}],[],day,day)
 check([r.days,r.done,r.sets,r.disciplines.Combat,r.zones[0].age],[1,2,1,2,0]);check(r.wins,['Bench Press · 9 → 10 reps at 30 kg'])
}
const {workoutText,workoutExports}=load('src/services/workoutText.ts');
{
 const session={title:'Gym',date:'2026-12-24',id:'local',remote_id:'remote',status:'completed'};
 const entry={exercise_name:'Row',session_id:'remote',completed:false,sets:[{completed:true,weight:'12.5',reps:'8',set_number:1},{completed:false,weight:'90',reps:'10',set_number:2}]};
 check(workoutText(session,[entry]),'Gym - 2026-12-24\n\nRow\nSet 1 - 12.5 kg x 8 reps');
 check(workoutText(session,[{...entry,sets:[]}]),'');
 check(workoutText(session,[{...entry,completed:true,sets:[]}]),'Gym - 2026-12-24\n\nRow\nCompleted without numbers');
 check(workoutText(session,[{...entry,sets:[{completed:true,reps:'1'},{completed:true,weight:0,reps:5}]}]),'Gym - 2026-12-24\n\nRow\nSet 1 - 1 rep\nSet 2 - 0 kg x 5 reps');
 check(workoutExports([session],[entry,{...entry,session_id:'other'}])[0].text,workoutText(session,[entry]));
 check(workoutExports([{...session,status:'planned'}],[entry]),[]);
}
const cache=load('src/services/cache.ts');cache.setCacheOwner('alex');cache.setStorage('bbb_logs',[{id:'alex-log'}]);cache.setCacheOwner('james');check(cache.storage('bbb_logs',[]),[]);cache.setStorage('bbb_logs',[{id:'james-log'}]);cache.setCacheOwner('alex');check(cache.storage('bbb_logs',[]),[{id:'alex-log'}]);cache.setCacheOwner(null);check(cache.storage('bbb_logs',[]),[]);
const a={id:'a'},b={id:'b'},c={id:'c',remote_id:'cloud-c'};check(cache.removeExact([a,b,c],a),[b,c]);check(cache.removeExact([a,b,c],c),[a,b]);check(cache.mergeById([a,b],{id:'a',name:'updated'}),[{id:'a',name:'updated'},b]);check(cache.mergePending([{id:'a',sync_state:'saved'},{id:'b',sync_state:'saved'}],[{id:'a',sync_state:'pending',name:'local'}]),[{id:'a',sync_state:'pending',name:'local'},{id:'b',sync_state:'saved'}]);
check(cache.mergePending([{id:'a',sync_state:'saved',sync_version:2}],[{id:'a',sync_state:'pending'}],new Set()),[{id:'a',sync_state:'saved',sync_version:2}]);
const domain=load('src/services/domain.ts');for(const tz of ['Europe/London','Pacific/Auckland','America/Los_Angeles']){process.env.TZ=tz;for(const day of ['2026-03-29','2026-10-25','2026-12-31']){check(domain.dateOnly(day),day);check(domain.iso(domain.dateFromIso(day)),day);check(domain.toGmtSessionDate(day),day+'T12:00:00+00:00');}check(domain.iso(domain.addDays('2026-12-31',1)),'2027-01-01');}
const {remainingSeconds}=load('src/hooks/useWorkoutDraft.ts');check(remainingSeconds(100000,10000),90);check(remainingSeconds(100000,99999),1);check(remainingSeconds(100000,200000),0);
const {WriteQueue}=load('src/services/outbox-core.ts');const job=(id,key='workout:1')=>({id,entity:'programme',key,payload:{},expectedVersion:0,status:'pending',createdAt:'same-millisecond'});
let jobs=[],calls=[],complete=[],active=true,release;let pause=new Promise(r=>release=r);
const adapter={read:()=>jobs,write:j=>{jobs=j},changed:()=>{},current:()=>active,completed:(j,r)=>complete.push([j.id,r.sync_version]),send:async j=>{calls.push([j.id,j.expectedVersion]);if(j.id==='one')await pause;return {sync_version:j.expectedVersion+1}}};
const queue=new WriteQueue(adapter);const first=queue.enqueue(job('one'));const second=queue.enqueue(job('two'));release();await Promise.all([first,second]);check(calls,[['one',0],['two',1]]);check(jobs,[]);check(complete,[['one',1],['two',2]]);
// A transient failure stays durable across a new queue instance and uses the same mutation ID.
jobs=[];calls=[];let offline=true;const offlineAdapter={...adapter,send:async j=>{calls.push(j.id);if(offline)throw Object.assign(new Error('offline'),{transient:true});return {sync_version:1}}};
let offlineQueue=new WriteQueue(offlineAdapter);check((await offlineQueue.enqueue(job('durable'))).state,'pending');check(jobs.length,1);offline=false;offlineQueue=new WriteQueue(offlineAdapter);await offlineQueue.flush();check(calls,['durable','durable']);check(jobs.length,0);
// A conflict blocks later writes to that record, even with identical timestamps.
jobs=[];calls=[];const conflictAdapter={...adapter,send:async j=>{calls.push(j.id);if(j.id==='conflict')throw new Error('BBB_CONFLICT');return {sync_version:1}}};const conflictQueue=new WriteQueue(conflictAdapter);await conflictQueue.enqueue(job('conflict'));await conflictQueue.enqueue(job('later'));await conflictQueue.enqueue(job('unrelated','nutrition:2'));check(calls,['conflict','unrelated']);check(jobs.map(j=>[j.id,j.status]),[['conflict','blocked'],['later','pending']]);
// In-flight results cannot hydrate a different account after switching.
jobs=[];complete=[];active=true;pause=new Promise(r=>release=r);const switchQueue=new WriteQueue({...adapter,send:async()=>{await pause;return {sync_version:1}}});const pending=switchQueue.enqueue(job('account-a'));active=false;release();await pending;check(jobs.length,1);check(complete,[]);active=true;
const quotaQueue=new WriteQueue({...adapter,write:()=>{throw new Error('storage quota')}});await assert.rejects(quotaQueue.enqueue(job('no-space')),/quota/);checks++;
const v5=load('src/v5/domain.ts')
check(v5.plates(60,20,'20,10,5'),[20])
check(v5.plates(42.5,20,'10,1.25'),[10,1.25])
check(v5.plates(60,20,'10'),null)
check(v5.plates(15,20,'10'),null)
check(v5.records([30,35,32].map((weight,i)=>({date:'2026-01-0'+(i+1),exercise_id:'x',exercise_name:'Bench',sets:[{weight,completed:true},{weight:100,completed:false}]}))),['Bench · 30 → 35 kg'])
check(v5.awards([],0).some(x=>x[1]),false)
check(v5.awards(['01','08','15','22'].map(day=>({date:'2026-06-'+day,status:'completed'})),1)[4][1],true)
check(decodeURIComponent(v5.reminder({id:'a',date:'2026-07-15',time:'17:30',title:'Gym'})).includes('DTSTART:20260715T173000'),true)
const {candidates,selectDraft}=load('src/v5/planner.ts')
const library=JSON.parse(fs.readFileSync('src/data/exercise_catalogue.json','utf8'))
const build=(q,gear=v5.homeKit)=>selectDraft(candidates(q,library,gear),[-1,0,0,999])
const chest=build('Build me a chest workout using the equipment in my home gym')
check(chest.length,5)
check(new Set(chest.map(e=>e.exercise_id)).size,5)
check(chest.every(e=>/press|push|fly|crossover/i.test(e.name)&&!e.planned_weight),true)
check(build('chest using only kettlebells').length,0)
check(build('chest without cables').some(e=>/cable/i.test(e.name)),false)
check(build('chest no bench').some(e=>/bench/i.test(e.name)),false)
const arms=build('back and biceps dumbbells only')
check(arms.length>1&&arms.every(e=>library.find(x=>x.exercise_id===e.exercise_id).equipment==='dumbbell'),true)
const short=build('4 exercises for chest 3 sets of 10 reps')
check(short.length,4)
check(short.every(e=>e.planned_sets===3&&e.planned_reps==='10'),true)
check(build('chest',[]),[])
const inv=load('src/v5/inventory.ts')
const stock=inv.homeKit
const disc=load('src/v5/discovery.ts')
const cat=disc.catalogue(library),visible=cat.filter(e=>!e.duplicateOf), pack=visible.filter(e=>e.exercise_id.startsWith('bb2-'))
console.log('discovery stats',cat.length,visible.length,pack.length,pack.filter(e=>inv.fits(e,stock)).length)
check(cat.length-visible.length,208)
for(const item of cat.filter(e=>e.duplicateOf)){
 const preferred=visible.find(e=>e.exercise_id===item.duplicateOf);
 assert.ok(preferred?.previousIds.includes(item.exercise_id))
}
check(cat.find(e=>e.exercise_id==="1647").duplicateOf,"0236")
check(disc.fresh(cat.find(e=>e.exercise_id==="0236"),new Map([["1647","2026-12-25"]]),"2026-12-18"),false)
check(disc.instructionsFor('[]'),[])
check(disc.instructionsFor('[" Step one "]'),["Step one"])
const sample=library[0]
const fallback=(name)=>disc.catalogue([{...sample,name,instructions:null}],library)[0].instructions
check(fallback(sample.name),sample.instructions.map(x=>x.trim()))
check(fallback("Different exercise"),[])
const {parseRelease,overlay}=load('src/v5/privateLibrary.ts')
const demo={id:'0054',name:'Barbell back squat',file:'v1/squat.mp4',description:'Example.',instructions:['Example'],tips:[]}
const addition={...demo,id:'ea-fresh',name:'A new movement',add:{target:'quads',body:'upper legs',tools:['body weight'],category:'strength'}}
const makeRelease=(...entries)=>parseRelease({version:1,entries})
assert.throws(()=>makeRelease({...demo,file:'../public.mp4'}))
assert.throws(()=>makeRelease({...demo,file:'https://bad.example/test.mp4'}))
assert.throws(()=>makeRelease(demo,demo))
assert.throws(()=>makeRelease({...addition,add:{...addition.add,tools:['unknown']}}))
const proposed=overlay(cat,makeRelease(demo,addition))
check(proposed.length,cat.length+1)
check(proposed.find(e=>e.exercise_id==='0243').video_url,"private-demo:v1/squat.mp4")
check(proposed.find(e=>e.exercise_id==='0054').instructions,['Example'])
check(proposed.find(e=>e.exercise_id==='0243').exercise_id,'0243')
check(cat.find(e=>e.exercise_id==='0054').video_url?.startsWith('private-demo:')||false,false)
check(overlay(cat,makeRelease({...addition,name:'Barbell back squat'})).length,cat.length)
check(overlay(cat,makeRelease({...demo,name:'Wrong movement'})).find(e=>e.exercise_id==='0054').video_url,cat.find(e=>e.exercise_id==='0054').video_url)
const {replacements}=load('src/v5/replacements.ts')
const bench={exercise_id:'bb',name:'Barbell bench press',target:'chest',equipment:'barbell'}
const swap={...bench,exercise_id:'db',name:'Dumbbell bench press',target:'pectorals',equipment:'dumbbell',previousIds:['old-db']}
const alt={...swap,exercise_id:'alt',name:'Smith bench press',equipment:'smith machine',previousIds:[]}
const others=[bench,swap,alt,{...swap,exercise_id:'hard',difficulty:'advanced'},{...swap,exercise_id:'fly',name:'Chest fly'},{...swap,exercise_id:'deleted',archived:true}]
check(replacements(bench,others,[bench],[{exercise_id:'old-db',date:'2026-12-24',completed:true}],stock,true).map(x=>x.exercise.exercise_id),['alt','db'])
check(replacements(bench,others,[bench,{exercise_id:'old-db'}],[],stock,true).map(x=>x.exercise.exercise_id),['alt'])
check(replacements(bench,others,[bench],[],['body weight'],true),[])
check(replacements(bench,visible,[],[],stock,true)[0].exercise.exercise_id,'0046')
check(visible.filter(e=>e.name.toLowerCase()==='barbell back squat').length,1)
check(cat.find(e=>e.exercise_id==='0243').duplicateOf,'0054')
check(visible.filter(e=>/wall plank –/.test(e.name.toLowerCase())).length,2)
check(visible.filter(e=>/goblet squat/.test(e.name.toLowerCase())).length>=2,true)
check(visible.filter(e=>e.name.toLowerCase().includes('smith machine squat'))[0].equipment,'smith machine')
check(new Set(cat.map(e=>e.exercise_id)).size,cat.length)
check(pack.every(e=>inv.fits(e,stock)),true)
check(pack.every(e=>e.video_url||e.instructions?.length),true)
check(pack.filter(e=>e.video_url?.startsWith('/demos/')).every(e=>fs.existsSync('public'+e.video_url)&&fs.existsSync('public'+e.thumbnail_url)),true)
check(visible.filter(e=>disc.matchesSearch(e,'rope hammer')).some(e=>e.name==='Rope hammer curl'),true)
const used=[{date:'2026-12-22',exercise_id:'0243',completed:true}]
const untouched=disc.promptChoices('movements I haven’t used in three weeks',visible,used,'2026-12-24')
check(untouched.some(e=>e.exercise_id==='0054'),false)
check(disc.promptChoices('never tried',visible,[{...used[0],completed:false}],'2026-12-24').length,visible.length)
const mixed=candidates('45 minute MMA upper body using Viking press cables and dumbbells',untouched,stock)
const session2=selectDraft(mixed,[])
console.log('Mixed draft',session2.map(e=>e.name))
for(const tool of ['Viking press','cable','dumbbell'])check(session2.some(x=>inv.toolsFor(cat.find(e=>e.exercise_id===x.exercise_id)).includes(tool)),true)
check(candidates('fight conditioning',visible,stock).pool.every(e=>e.goals.includes('Fight conditioning')),true)
const dbMock={from(){return this},select(){return this},eq(){return this},order(){return this},range(i,j){return {data:library.slice(i,Math.min(j+1,i+270)),count:library.length}}}
check((await disc.readCatalogue(dbMock,()=>true)).data.length,library.length)
check((await disc.readCatalogue({...dbMock,range(i,j){return i?{error:new Error('offline')}:dbMock.range(i,j)}},()=>true)).data,null)
const fullLibrary=[...library,...inv.variants]
check(pack.length,223)
check(visible.filter(e=>e.name.toLowerCase()==='dumbbell goblet squat').length,1)
check(visible.some(e=>e.name==='Seated dumbbell rear delt fly'),true)
check(visible.some(e=>e.name==='Standing bent over dumbbell rear delt fly'),true)
check(cat.find(e=>e.exercise_id==='0243').video_path,cat.find(e=>e.exercise_id==='0054').video_path)
check(disc.catalogue(library.filter(e=>e.exercise_id!=='0054')).find(e=>e.exercise_id==='0243').duplicateOf||'', '')
check(pack.filter(e=>e.source_file?.endsWith('.mp4')).length,20)
check(pack.filter(e=>e.video_url?.startsWith('https://www.youtube.com/')).length,51)
check(pack.filter(e=>e.video_url?.startsWith('https://')).every(e=>/^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}$/.test(e.video_url)),true)
check(pack.filter(e=>e.requiredTools.includes('punch bag')).length,12)
for(const goal of disc.objectives)check(pack.some(e=>e.goals.includes(goal)),true)
for(const tool of Object.keys(inv.groups['Cable attachments']))check(visible.some(e=>disc.discover(e,{...disc.defaults,station:tool,checked:true},stock,new Map(),'2026-01-01',true)),true)
check(cat.find(e=>e.exercise_id==='1358').duplicateOf,'0061')
check(cat.find(e=>e.exercise_id==='0039').duplicateOf||'', '')
check(visible.filter(e=>['1561','1621','0154','0155','1431','0003'].includes(e.exercise_id)).length,6)
const simulated={exercise_id:"custom",equipment:"dumbbell",target:"biceps",name:"Example",video_url:"/demo.mp4"}
check(disc.catalogue([simulated,{...simulated,exercise_id:"duplicate"}]).find(e=>e.exercise_id==="duplicate").duplicateOf,"custom")
check(disc.catalogue([simulated,{...simulated,exercise_id:"different",equipment:"cable"}]).find(e=>e.exercise_id==="different").duplicateOf||'','')
const recording={...simulated,instructions:['Rest both arms on the pad and curl the bar until the forearms are upright.']}
check(disc.catalogue([recording,{...recording,exercise_id:'refilm',video_url:'/another.mp4'}]).find(e=>e.exercise_id==='refilm').duplicateOf,'custom')
check((await disc.readCatalogue(dbMock,()=>false)).data,null)
const recommend=(q,gear=stock)=>selectDraft(candidates(q,fullLibrary,gear),[])
check(Object.keys(inv.groups['Cable attachments']).length,10)
check(new Set(stock).size,stock.length)
check(inv.upgrade(null),stock)
check(inv.upgrade(['barbell','kettlebell']).includes('6 ft bar'),true)
check(inv.upgrade(['kettlebell']).includes('7 ft bar'),false)
check(inv.upgrade(['kettlebell']).includes('dumbbell'),false)
check(inv.upgrade(['kettlebell']).includes('kettlebell'),true)
check(inv.fits({name:'Treadmill run',equipment:'machine'},stock),false)
check(inv.fits({name:'Leg press',equipment:'machine'},stock),true)
check(inv.fits({name:'BOSU squat',equipment:'body weight'},stock),false)
check(inv.fits({name:'Medicine ball slam',equipment:'medicine ball'},stock),false)
check(inv.fits({name:'Band curl',equipment:'band'},stock),true)
check(inv.fits({name:'Barbell curl',equipment:'barbell'},stock.filter(k=>!inv.olympic(k))),false)
for(const [prompt,item] of [['cable triceps with V bar','V bar'],['viking press','Viking press'],['hammer bar curl','hammer bar'],['ez bar biceps','EZ bar'],['leg curl attachment','leg curl attachment'],['preacher curl attachment','preacher attachment'],['tricep rope','triceps rope'],['legs with ankle bracelet','ankle cuff'],['supinated wide grip bar','supinated wide'],['medicine ball core','medicine ball'],['punch bag','punch bag'],['resistance bands only chest','resistance band']]){
 const picks=recommend(prompt)
 check(picks.length>0,true)
 check(picks.every(p=>inv.toolsFor(fullLibrary.find(e=>p.exercise_id===e.exercise_id)).includes(item)),true)
 check(recommend(prompt,stock.filter(k=>k!==item)).length,0)
}
console.log(`PASS inventory, planner, cache isolation, deletion, merge, dates, rest timer and durable outbox (${checks} checks)`);
await import('./database.mjs');
{
 const {current,defaults,fresh,sample,report,zone}=load('src/performance/metrics.ts')
 const both={...defaults,whoop:true,watch:true},track=fresh()
 const add=(source,hr,at,now=at)=>sample(track,both,{source,hr,at,exercise:'Bench'},now)
 add('watch',110,1000);add('whoop',120,2000);add('watch',130,3000)
 check(current(track,both,4000).source,'whoop')
 check(current(track,{...both,primary:'watch'},4000).hr,130)
 check(current(track,{...both,whoop:false},4000).hr,130)
 check(current(track,{...both,watch:false},4000).hr,120)
 check(!!current(track,defaults,4000),false)
 check(current(track,both,17000).source,'watch')
 check(!!current(track,both,18000),false)
 add('whoop',0,4000);add('whoop',270,4000);add('whoop',155,1000);add('watch',125,6000,25000)
 check(track.points.length,2)
 add('watch',140,20000);add('whoop',150,21000)
 const r=report(track,200)
 check(r.peak,150);check(r.sources,['Apple Watch','WHOOP']);check(r.exercises[0].high,150)
 check(r.zones.reduce((a,b)=>a+b,0),12)
 check([0,119,120,140,160,180].map(n=>zone(n,200)),[1,1,2,3,4,5])
 check(zone(123,0),0);check(report(fresh(),190).trace,[])
 const cache=load('src/services/cache.ts')
 cache.setCacheOwner('A');cache.setStorage('devices52',both);cache.setStorage('sessions52',[r])
 cache.setCacheOwner('B');check(cache.storage('devices52',defaults),defaults);check(cache.storage('sessions52',[]),[])
 cache.setCacheOwner('A');check(cache.storage('sessions52',[])[0].peak,150)
 cache.setCacheOwner(null)
 console.log('PASS 18 device, fallback, reporting and account-isolation checks')
}
await import('./whoop.mjs')
{
 const {dates,split}=load("src/next/split.ts")
 check(dates("2026-12-31",["Thursday","Saturday"],2).map(x=>x.date),["2026-12-31","2027-01-02","2027-01-07","2027-01-09"])
 const pool=["chest press","row","shoulder press","deadlift","squat","calf raise","plank","push up"].map(name=>({name,exercise_id:name}))
 const draft=split(pool,4,"strength",[["push up"]])
 check(draft.map(x=>x.focus),["Upper","Lower","Upper","Lower"])
 check(draft[0].moves[0],"push up")
 check(draft.every(x=>x.moves.length===4&&new Set(x.moves).size===4),true)
 check(split([],2,"")[0].moves,[])
 console.log("PASS 5 schedule checks")
}

{
 const {criteria,day,monday,shift,records,totals,effort}=load('src/release/model.ts')
 const run={id:'run',kind:'Run',s:1490,m:5010,splits:[300,300,300,300,287],at:Date.parse('2026-12-25T23:59:00Z')}
 const golf={id:'golf',kind:'Golf',s:7000,m:2000,total:8000,ride:3000,holes:18,at:run.at+90000}
 check(day(golf.at),'2026-12-26')
 check(monday('2027-01-01'),'2026-12-28')
 check(shift('2027-01-01',-1),'2026-12-31')
 check(totals([run,golf]).distance,7010)
 check(totals([run,golf]).kcal==null,true)
 check(effort(run,5),1487)
 check(effort(golf,1)==null,true)
 check(records([run,golf]).find(x=>x.label==='Best week').value,7010)
 const a=criteria([run,golf],[],[],[['a','b','c']],'2026-12-26')
 check(a.values['Walking rounds'],0)
 check(a.values['Golf on foot km'],2)
 check(a.values['5 km under 25 min'],1)
 check(a.values['5 km under 20 min'],0)
 check(a.list.length,47)
 console.log('Outdoor and achievement checks passed')
}
