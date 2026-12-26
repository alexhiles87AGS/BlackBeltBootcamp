import React,{useState} from 'react'
import {useStore,Item} from './Store'
import {category,clock,day,duration,monday,records,shift,sum,totals,volume,Activity} from './model'
import {ActivityCard,Grid,kinds,Summary,useUnits,Recipient} from './Outdoor'
import {todayISO} from '../services/domain'
import {lessons} from '../next/Bjj'
import {Awards} from './Awards'
export function Progress56({children}:{children:React.ReactNode}){
 const {rows,events,logs,calendar,items,self,admin,roster,state}=useStore()
 const [tab,select]=useState('Overview'),[range,period]=useState(30),[kind,filter]=useState('All'),[metric,choose]=useState('Distance'),[picked,pick]=useState(''),[bucket,inspect]=useState(-1)
 const units=useUnits(),today=todayISO()
 const start=range?shift(today,1-range):[today,...rows.map(r=>day(r.at)),...events.map(e=>e.date),...logs.map(l=>l.date)].sort()[0]
 const windowed=rows.filter(r=>kind==='All'||r.kind===kind)
 const slice=(a:string,b:string)=>windowed.filter(r=>day(r.at)>=a&&day(r.at)<=b)
 const matches=slice(start,today),t=totals(matches),before=totals(slice(shift(start,-range),shift(start,-1)))
 const done=events.filter(e=>e.status==='completed'&&e.date>=start&&e.date<=today)
 const lifts=logs.filter(l=>l.date>=start&&l.date<=today&&l.completed)
 const groups=['Strength','Grappling','Striking','Recovery'].filter(k=>tab==='Overview'||tab===k||tab==='Combat'&&['Grappling','Striking'].includes(k))
 const days=range||Math.max(1,1+Math.round((Date.parse(today)-Date.parse(start))/86400000))
 const step=Math.ceil(days/12)
 const bars=Array.from({length:Math.ceil(days/step)},(_,i)=>{
 const a=shift(start,i*step),b=shift(start,Math.min(days-1,i*step+step-1)),list=slice(a,b),v=totals(list)
 const value=({'Distance':v.distance,'Active minutes':v.seconds/60,'Calories':v.kcal,'Run pace':v.pace,'Heart rate':v.hr,'Cumulative':totals(slice(start,b)).distance,'Activities':v.count})[metric]
 return {a,b,value,list}
 })
 const label=(n:number)=>n==null?'—':['Distance','Cumulative'].includes(metric)?units.dist(n):metric==='Run pace'?units.pace(n):Math.round(n)
 const high=Math.max(1,...bars.map(b=>b.value||0))
 const active=bars[bucket]||bars[bars.length-1]
 const delta=(n:number,b:number)=>n==null||b==null?'—':b?((n-b>0?'+':'')+Math.round((n/b-1)*100)+'%'):n?'New':'—'
 const view=rows.find(r=>r.id===picked)
 return <><section className="panel r56">
 <div className="two6"><select aria-label="Progress view" value={tab} onChange={e=>select(e.target.value)}>{['Overview','Strength','Outdoor','Combat','Recovery'].map(k=><option key={k}>{k}</option>)}</select>
 <select aria-label="Progress period" value={range} onChange={e=>{period(+e.target.value);inspect(-1)}}>{[7,30,90,365,0].map(n=><option key={n} value={n}>{n?'Last '+n+' days':'All time'}</option>)}</select></div>
 {['Overview','Strength'].includes(tab)&&<div className="hero6">Strength volume<strong>{Math.round(volume(lifts)).toLocaleString("en-GB")} kg</strong>{done.filter(e=>category(e)==='Strength').length} sessions · {lifts.length} exercises</div>}
 {state&&<p>{state}</p>}
 {tab!=='Outdoor'&&<><h3>Sessions by type</h3><Grid data={Object.fromEntries(groups.map(k=>[k,done.filter(e=>category(e)===k).length]))}/>
 {tab!=='Overview'&&done.filter(e=>groups.includes(category(e))).map(e=><p key={e.id}>{e.date} · {e.title}</p>)}</>}
 {tab==='Overview'&&<button onClick={()=>select('Outdoor')}>Outdoor performance →</button>}
 {tab==='Outdoor'&&<>
 <header><h3>Outdoor performance</h3>{units.toggle}</header><nav>{['All',...kinds].map(k=><button key={k} aria-pressed={kind===k} onClick={()=>filter(k)}>{k}</button>)}</nav>
 <Summary rows={matches} units={units}/>
 {!!range&&<details><summary>Compared with the previous {range} days</summary><Grid data={{Distance:delta(t.distance,before.distance),Time:delta(t.seconds,before.seconds),Energy:delta(t.kcal,before.kcal),Pulse:delta(t.hr,before.hr),Pace:delta(t.pace,before.pace),Activities:delta(t.count,before.count)}}/></details>}
 <header><h4>Trend</h4><select aria-label="Chart metric" value={metric} onChange={e=>choose(e.target.value)}>{['Distance','Active minutes','Calories','Run pace','Heart rate','Cumulative','Activities'].map(m=><option key={m}>{m}</option>)}</select></header>
 <div className="bars56">{bars.map((b,i)=><button key={i} aria-label={b.a+' '+label(b.value)} aria-pressed={active===b} onClick={()=>inspect(i)}><i style={{height:Math.max(2,(b.value||0)*100/high)+'%'}}/></button>)}</div>
 <small>{active.a} – {active.b} · {label(active.value)} · {active.list.length} activities</small>
 {kind==='All'&&<Grid data={Object.fromEntries(kinds.map(k=>[k,matches.filter(r=>r.kind===k).length]))}/>}
 <h3>Personal records</h3><small>All time · running times from the start of each recording. Golf distance excludes buggy travel.</small>
 {records(rows).map(x=><button className="record56" key={x.label} onClick={()=>pick(x.row.id)}><b>{x.label}</b><span>{x.time?clock(x.value):units.dist(x.value)} ›</span></button>)}
 {view&&<ActivityCard key={view.id} r={view} units={units}/>}
 {!rows.length&&<p>Log your first outdoor session to set a record.</p>}</>}
 {tab==='Overview'&&<Weekly/>}
 {tab==='Combat'&&<Journal/>}
 </section>{tab==='Overview'&&<Awards goals/>}{['Strength','Overview'].includes(tab)&&children}</>
}
export function Weekly(){
 const {rows,events,diary:allEvents,items,self,admin,roster}=useStore(),[who,set]=useState(self),[offset,move]=useState(0)
 const start=shift(monday(todayISO()),offset*7)
 function week(a:string){
 const inside=(date:string)=>date>=a&&date<shift(a,7)
 const data=items.filter(i=>i.athlete===who),acts=data.filter(i=>i.kind==='activity'&&inside(day(i.payload.at))).map(i=>i.payload as Activity)
 const diary=(who===self?events:allEvents.filter(e=>e.athlete_id===who)).filter(e=>inside(e.date)),plans=data.filter(i=>i.kind==='plan'&&inside(i.payload.date))
 const done=diary.filter(e=>e.status==='completed'),missed=[...diary.filter(e=>e.status!=='completed').map(e=>e.title),...plans.filter(i=>!acts.some(r=>r.plan===i.id)).map(i=>i.payload.goal)]
 const n=diary.length+plans.length
 return {done,missed,n,acts,t:totals(acts),percent:n?Math.round(100*(n-missed.length)/n)+'%':'—'}
 }
 const w=week(start),prev=week(shift(start,-7))
 return <details><summary>Weekly report · {start} – {shift(start,6)}</summary>
 {admin&&<select aria-label="Report athlete" value={who} onChange={e=>set(e.target.value)}><option value={self}>Myself</option>{roster.filter(a=>a.id!==self).map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select>}
 <header><button onClick={()=>move(offset-1)}>‹ Previous</button><button disabled={!offset} onClick={()=>move(offset+1)}>Next ›</button></header>
 {who!==self&&<small>Training diary and outdoor summaries</small>}
 <Grid data={{Planned:w.n,Completed:w.done.length+w.acts.length,Adherence:w.percent,'Outdoor km':(w.t.distance/1000).toFixed(2),'Recorded time':clock(w.t.seconds+sum(w.done,duration)),'Outdoor kcal':w.t.kcal,...({Strength:w.done.filter(e=>category(e)==='Strength').length,Combat:w.done.filter(e=>['Striking','Grappling'].includes(category(e))).length})}}/>
 <p>Previous week · {prev.percent} adherence · {(prev.t.distance/1000).toFixed(2)} km</p>
 {w.missed.length>0&&<p>Outstanding · {w.missed.join(', ')}</p>}
 {w.acts.map(r=><small key={r.id}>{day(r.at)} · {r.kind} · {(r.m/1000).toFixed(2)} km · {clock(r.s)}</small>)}
 </details>
}
export function Journal(){
 const {items,self,admin,save,remove,roster}=useStore()
 const [who,select]=useState(self)
 return <section className="panel r56"><h3>BJJ journal</h3>
 {admin&&<select aria-label="Journal athlete" value={who} onChange={e=>select(e.target.value)}><option value={self}>Myself</option>{roster.filter(a=>a.id!==self).map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select>}
 {who===self&&<details><summary>Add session notes</summary><form onSubmit={e=>{e.preventDefault();save({athlete:self,kind:'journal',id:crypto.randomUUID(),payload:Object.fromEntries(new FormData(e.currentTarget))});e.currentTarget.reset()}}>
 <small>Journal entries are visible to your coach.</small>
 <input aria-label="Session date" name="date" type="date" defaultValue={todayISO()} required/>
 {['Techniques','Rounds','Submissions','Difficult positions','Revisit','Notes'].map((n,i)=><label key={n}>{n}<input name={n} type={i===1?'number':'text'} min="0" required={!i} maxLength={500}/></label>)}
 <label>Study link<select name="lesson"><option value="">None</option>{lessons.map(l=><option key={l[2]} value={l[2]}>{l[1]}</option>)}</select></label><button>Save journal entry</button></form></details>}
 {items.filter(i=>i.kind==='journal'&&i.athlete===who).sort((a,b)=>b.payload.date.localeCompare(a.payload.date)).map(i=><details key={i.id}><summary>{i.payload.date} · {i.payload.Techniques}</summary>
 {Object.entries(i.payload).filter(([k,v])=>v&&!['date','lesson'].includes(k)).map(([k,v])=><p key={k}><b>{k}</b> · {String(v)}</p>)}
 {lessons.filter(l=>l[2]===i.payload.lesson).map(l=>l[0]==="Reflection"?<p key={l[2]}>{l[3]}</p>:<a key={l[2]} href={'https://www.youtube.com/watch?v='+l[5]} target="_blank" rel="noreferrer">{l[1]} ↗</a>)}
 {items.filter(f=>f.kind==='feedback'&&f.athlete===who&&f.payload.entry===i.id).map(f=><p key={f.id}>Coach · {f.payload.note}</p>)}
 {admin&&<form onSubmit={e=>{e.preventDefault();save({athlete:who,id:crypto.randomUUID(),kind:'feedback',payload:{entry:i.id,note:new FormData(e.currentTarget).get('note')}});e.currentTarget.reset()}}><input name="note" placeholder="Coach feedback" required/><button>Send feedback</button></form>}
 {who===self&&<button onClick={()=>remove(i)}>Delete entry</button>}</details>)}
 </section>
}
