import React,{useState} from 'react'
import {Activity,clock,day,totals,records,monday,effort,shift,sum} from './model'
import {useStore,native,post,Item} from './Store'
import {todayISO} from '../services/domain'
import {storage,setStorage} from '../services/cache'
import './release.css'
export const kinds=['Run','Walk','Golf']
export function useUnits(){
 const [mi,set]=useState(()=>storage('miles56',false))
 const unit=mi?'mi':'km',factor=mi?1609.344:1000
 return {unit,dist:(m:number)=>(m/factor).toFixed(2)+' '+unit,pace:(s:number)=>s?clock(s*factor/1000)+' /'+unit:'—',toggle:<button onClick={()=>{setStorage('miles56',!mi);set(!mi)}}>{unit} ⇄</button>}
}
export function Grid({data}:{data:Record<string,React.ReactNode>}){return <div className="grid56">{Object.entries(data).map(([k,v])=><div key={k}><small>{k}</small><strong>{v??'—'}</strong></div>)}</div>}
export function Summary({rows,units}:{rows:Activity[],units:ReturnType<typeof useUnits>}){
 const t=totals(rows)
 return <Grid data={{'On foot':units.dist(t.distance),'Active time':clock(t.seconds),'Recorded kcal':t.kcal,'Average bpm':t.hr,'Run pace':units.pace(t.pace),Activities:t.count}}/>
}
export function ActivityCard({r,units}:{r:Activity,units:ReturnType<typeof useUnits>}){
 const {rows,local,remove,mine}=useStore()
 const prior=rows.filter(a=>a.kind===r.kind&&a.at<r.at&&Math.abs(a.m-r.m)<=r.m*.05)
 const last=prior[0],pb=records(rows.filter(a=>a.at<=r.at)).filter(x=>x.row.id===r.id&&x.time&&rows.some(a=>a.at<r.at&&effort(a,parseFloat(x.label)||1.609344)))
 const diff=last&&r.m&&last.m?1000*(r.s/r.m-last.s/last.m):null
 return <details id={'activity-'+r.id}>
 <summary><b>{r.name||r.kind} · {units.dist(r.m)}</b><small>{day(r.at)} · {clock(r.s)} · {r.kcal??'—'} kcal · {r.hr??'—'} bpm</small></summary>
 <p>{r.kind} · {r.source} {r.holes?' · '+r.holes+' holes':''}</p>
 <Grid data={{Route:units.dist(r.total),'On foot':units.dist(r.m),Elapsed:clock(r.wall??r.s),Moving:clock(r.moving),Stationary:r.moving!=null?clock(Math.max(0,r.s-r.moving)):null,'Peak bpm':r.peak,'Gain (m)':r.gain!=null?Math.round(r.gain):null,Steps:r.steps,...(r.kind==='Golf'?{Buggy:units.dist(r.total-r.m)}:{Pace:units.pace(r.s*1000/r.m),'Speed km/h':(3.6*r.m/r.s).toFixed(1),'Best km':r.splits?.length?clock(Math.min(...r.splits)):null})}}/>
 {pb.length>0&&<p className="win56">New best · {pb.map(x=>x.label).join(', ')}</p>}
 {last&&r.kind!=='Golf'&&<p>Compared with {day(last.at)} at {units.dist(last.m)} · {Math.abs(Math.round(diff))} s/km {diff<0?'faster':'slower'}{r.hr&&last.hr?' · '+(r.hr-last.hr)+' bpm change':''}</p>}
 {r.pulse?.length>1&&<svg viewBox="0 0 300 85" role="img" aria-label="Heart rate over active time"><polyline fill="none" stroke="currentColor" strokeWidth="2" points={r.pulse.map(([t,h])=>[300*t/r.s,85-85*h/240].join(',')).join(' ')}/></svg>}
 {r.zones?.some(n=>n>0)&&r.zones.map((v,i)=><label key={i}>Zone {i+1} · {clock(v)}<progress value={v} max={r.s}/></label>)}
 {r.splits?.length>0&&r.kind!=='Golf'&&<details><summary>Kilometre splits</summary>{r.splits.map((n,i)=><p key={i}>Km {i+1} · {clock(n)}</p>)}</details>}
 {r.notes&&<p>{r.notes}</p>}
 {local.includes(r.id)&&native()?<button onClick={()=>post({run53:true,show:r.id})}>GPS map · edit · Health · export</button>:r.source==='Manual'?<button onClick={()=>remove(mine.find(i=>i.id===r.id))}>Delete entry</button>:<small>Open on the recording iPhone for the private route.</small>}
 </details>
}
export function Plans({date}:{date?:string}){
 const {plans,rows,remove}=useStore()
 return <>{plans.filter(i=>(!date||date===i.payload.date)&&!rows.some(r=>r.plan===i.id)).map(i=><details key={i.id}><summary>{i.payload.date} · {i.payload.kind} · {i.payload.goal}</summary>
 {native()?<button onClick={()=>post({run53:true,kind:i.payload.kind,goal:i.payload.goal,intervals:i.payload.intervals,plan:i.id,miles:storage("miles56",false)})}>Open planned tracker</button>:<p>Start in the 5.6 iPhone app.</p>}
 <button onClick={()=>remove(i)}>Cancel plan</button></details>)}</>
}
export function Recipient(){
 const {self,admin,roster}=useStore()
 return admin?<label>Assign to<select name="athlete"><option value={self}>Myself</option>{roster.filter(a=>a.id!==self).map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>:null
}
function Entry({manual=false,date}:{manual?:boolean,date?:string}){
 const {self,rows,save}=useStore(),[kind,pick]=useState('Run'),[msg,set]=useState('')
 const today=todayISO()
 return <details><summary>{manual?'Log a missed activity':'Schedule outdoor training'}</summary>
 <form onSubmit={e=>{
 e.preventDefault();const f=e.currentTarget,d=Object.fromEntries(new FormData(f)) as Record<string,string>,id=crypto.randomUUID()
 if(manual){
 const at=Date.parse(d.date+'T'+d.time+'Z'),total=Number(d.km)*1000,m=total-Number(d.buggy||0)*1000,s=Number(d.minutes)*60
 if(m<0||at>Date.now()){set('Check date, time and buggy distance.');return}
 if(rows.some(r=>r.kind===kind&&Math.abs(r.at-at)<600000&&Math.abs(r.total-total)<100)){set('A similar activity already exists. Check history first.');return}
 save({id,athlete:self,kind:'activity',payload:{id,kind,at,m,total,s,kcal:d.kcal?+d.kcal:null,hr:d.hr?+d.hr:null,holes:+d.holes||0,name:d.name,source:'Manual'}})
 }else{
 const intervals:number[]=[];let m=0
 if(kind==='Run'&&+d.reps)for(let j=0;j<+d.reps;j++){intervals.push(m+=+d.work);if(j+1<+d.reps)intervals.push(m+=+d.rest)}
 const goal=intervals.length?d.reps+' × '+d.work+' m · '+d.rest+' m recovery':d.goal
 if(!goal?.trim()){set('Add a target or intervals.');return}
 save({id,athlete:d.athlete||self,kind:'plan',payload:{date:d.date,kind,goal,intervals}})
 }
 set(manual?'Activity added.':'Training scheduled.');f.reset();pick('Run')
 }}>
 {!manual&&<Recipient/>}
 <label>Activity<select value={kind} onChange={e=>pick(e.target.value)}>{kinds.map(k=><option key={k}>{k}</option>)}</select></label>
 <label>Date<input type="date" name="date" defaultValue={date||today} max={manual?today:undefined} required/></label>
 {manual?<><label>Start time (GMT)<input type="time" name="time" required/></label>
 <label>Name or course<input name="name" maxLength={100}/></label>
 {['km','minutes','kcal','hr',...(kind==='Golf'?['holes','buggy']:[])].map((n,i)=><label key={n}>{['Total km','Active minutes','Active kcal','Average bpm','Holes','Buggy km'][i]}<input name={n} type="number" min={i<2?0.01:0} step={i<2||i===5?'0.01':1} max={[500,1440,20000,250,36,500][i]} required={i<2}/></label>)}</>:<>
 <label>Target<input name="goal" placeholder="45 minutes steady" maxLength={120}/></label>
 {kind==='Run'&&<><label>Interval repeats (optional)<input name="reps" type="number" min="0" max="50"/></label>
 <label>Effort (m)<input type="number" name="work" defaultValue={400} required min="50"/></label><label>Recovery (m)<input name="rest" type="number" defaultValue={200} min="50" required/></label></>}</>}
 <button className="hot5">Save activity</button><output>{msg}</output>
 </form></details>
}
export function CalendarOutdoor({date}:{date:string}){
 const {rows}=useStore(),units=useUnits()
 return <div className="r56"><Plans date={date}/>{rows.filter(r=>day(r.at)===date).map(r=><ActivityCard key={r.id} r={r} units={units}/>)}<Entry key={date} date={date}/></div>
}
export function Outdoor(){
 const {rows,state,flush}=useStore(),[filter,set]=useState('All'),units=useUnits(),today=todayISO()
 const list=rows.filter(r=>filter==='All'||filter===r.kind)
 function csv(){
 const lines=['GMT,activity,metres_on_foot,active_seconds,kcal,average_bpm,source',...list.map(r=>[new Date(r.at).toISOString(),r.kind,r.m,r.s,r.kcal,r.hr,r.source].map(v=>String(v??'').replace(/[^a-zA-Z0-9.: -]/g,'')).join(','))]
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([lines.join('\n')],{type:'text/csv'}));a.download='outdoor.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
 }
 return <section className="panel r56"><header><h3>This week</h3>{units.toggle}</header><Summary units={units} rows={rows.filter(r=>day(r.at)>=monday(today)&&day(r.at)<=today)}/>
 {state&&<button onClick={flush}>{state} Retry</button>}
 <p>Summaries are visible to your coach. GPS routes and private notes stay on the recording phone.</p>
 {native()&&<button className="hot5" onClick={()=>post({run53:true,miles:units.unit==="mi"})}>Start outdoor tracker</button>}
 <Plans/><Entry/><Entry manual/>
 <header><h3>Activity history</h3>{!native()&&<button onClick={csv}>CSV</button>}</header>
 <nav>{['All',...kinds].map(k=><button key={k} aria-pressed={filter===k} onClick={()=>set(k)}>{k}</button>)}</nav>
 {list.length?list.map((r,i)=><React.Fragment key={r.id}>{(!i||day(r.at)!==day(list[i-1].at))&&<h4>{day(r.at)}</h4>}<ActivityCard units={units} r={r}/></React.Fragment>):<p>No matching activities yet.</p>}
 </section>
}
