import React,{useState} from 'react'
import {useStore,Item} from './Store'
import {criteria,day,effort,sum,totals,category} from './model'
import {todayISO} from '../services/domain'
import {storage} from '../services/cache'
import {lessons} from '../next/Bjj'
import {Recipient} from './Outdoor'
const tiers=['Bronze','Silver','Gold','Platinum','Legendary']
const ranks=['White','Yellow','Orange','Green','Blue','Purple','Brown','Black','Master']
const levels=[0,500,1500,3000,5000,8000,12000,20000,35000]
export function Awards({compact=false,goals=false}){
 const {mine,items,rows,events,logs,badges,admin,self,save,remove,roster}=useStore()
 const today=todayISO(),[detail,set]=useState(false)
 const {list,values}=criteria(rows,events,mine.find(i=>i.id==='review')?.payload.ids||storage('bjjReviewed',[]),lessons,today)
 const [recipient,assign]=useState(self)
 const settings=mine.filter(i=>i.kind==='award')
 const defaults=list.map((a,index)=>{
 const group=list.filter(b=>b.metric===a.metric),tier=group.length===1?1:Math.round(group.indexOf(a)*4/(group.length-1))
 return {...a,id:'award-'+index,tier,xp:[25,50,100,250,500][tier],active:true}
 })
 const build=(settings:Item[])=>[...defaults.map(a=>({...a,...settings.find(i=>i.id===a.id)?.payload})),...settings.filter(i=>!i.id.startsWith('award-')).map(i=>({...i.payload,id:i.id}))] as typeof defaults
 const definitions=build(items.filter(i=>i.kind==="award"&&i.athlete===recipient))
 const awards=build(settings).filter(a=>a.active).map(a=>({...a,value:values[a.metric]||0}))
 const unlocked=awards.filter(a=>a.value>=a.target)
 const next=awards.filter(a=>a.value<a.target).sort((a,b)=>b.value/b.target-a.value/a.target)
 const challenges=mine.filter(i=>i.kind==='goal').map(i=>{
 const p=i.payload,within=(d:string)=>d>=p.from&&d<=p.until,acts=rows.filter(r=>within(day(r.at))),diary=events.filter(e=>within(e.date)),done=diary.filter(e=>e.status==='completed')
 const result={'On foot km':totals(acts).distance/1000,'Runs':acts.filter(r=>r.kind==='Run').length,'5 km minutes':Math.min(Infinity,...acts.map(r=>effort(r,5)/60).filter(Boolean)),'BJJ sessions':done.filter(e=>category(e)==='Grappling').length,'Diary adherence %':diary.length?100*done.length/diary.length:0,'Bench press kg':Math.max(0,...logs.filter(l=>within(l.date)&&l.completed&&/bench press/i.test(l.exercise_name)).flatMap(l=>l.sets.filter(s=>s.completed!==false).map(s=>Number(s.weight)||0))),'Study reviews':mine.filter(r=>r.kind==='review'&&r.id!=='review'&&within(r.payload.date)).length}[p.metric]
 const ratio=p.metric==='5 km minutes'?p.target/result:result/p.target
 return {i,result,ratio,done:ratio>=1}
 })
 const xp=sum(unlocked,a=>a.xp)+sum(badges.filter(b=>b.unlocked),b=>b.xp_value)+sum(challenges.filter(c=>c.done),c=>c.i.payload.xp)
 const rank=levels.filter(x=>xp>=x).length-1,progress=(xp-levels[rank])/((levels[rank+1]||levels[rank]+10000)-levels[rank])
 const level=[1,6,11,16,21,26,31,41,51][rank]+Math.floor(progress*(rank>=6?10:5))
 function card(a:typeof awards[number]){
 return <div className={a.value>=a.target?'win56':''} key={a.id}><b>{a.value>=a.target?'✓ ':''}{a.name}</b><small>{tiers[a.tier]} · {a.xp} XP · {a.metric}</small>
 <progress value={Math.min(a.value,a.target)} max={a.target}/><small>{+a.value.toFixed(2)} / {a.target}</small></div>
 }
 function editor(a?:typeof defaults[number]){
 return <details key={a?.id||'new'}><summary>{a?.name||'Create achievement'}{a&&!a.active?' · off':''}</summary>
 <form onSubmit={e=>{e.preventDefault();const d=Object.fromEntries(new FormData(e.currentTarget)) as Record<string,string>

 save({kind:'award',athlete:recipient,id:a?.id||crypto.randomUUID(),payload:{name:d.name,target:+d.target,metric:d.metric,xp:+d.xp,tier:+d.tier,active:!!d.active}})
 e.currentTarget.closest('details').open=false}}>
 <input name="name" aria-label="Name" defaultValue={a?.name} required/><select name="metric" aria-label="Measure" defaultValue={a?.metric}>{Object.keys(values).map(k=><option key={k}>{k}</option>)}</select>
 <label>Target<input name="target" defaultValue={a?.target} type="number" min=".01" step=".01" required/></label>
 <select name="tier" aria-label="Tier" defaultValue={a?.tier}>{tiers.map((k,i)=><option value={i} key={k}>{k}</option>)}</select>
 <label>XP<input name="xp" type="number" defaultValue={a?.xp||25} min="0" max="10000" required/></label>
 <label>Enabled <input name="active" type="checkbox" defaultChecked={a?.active??true}/></label><button>Save achievement</button></form></details>
 }
 return <section className="panel r56">
 {!goals&&<><header><b>Level {level} · {ranks[rank]}{rank<8?' Belt':''}</b><b>{xp} XP</b></header>
 <progress value={Math.min(progress,1)} max={1}/><small>App rank · {levels[rank+1]?levels[rank+1]-xp+' XP to '+ranks[rank+1]:'Master tier'}</small>
 {compact?<details><summary>Next milestones</summary>{next.slice(0,3).map(card)}</details>:<>
 <div className="switch6"><button aria-pressed={!detail} onClick={()=>set(false)}>Within reach</button><button aria-pressed={detail} onClick={()=>set(true)}>Earned · {unlocked.length}</button></div>
 {!detail&&next[0]&&<div className="hero6">Next milestone<strong>{next[0].name}</strong>{+(next[0].target-next[0].value).toFixed(2)} remaining · {next[0].metric} · {next[0].xp} XP</div>}
 <div className="awards56">{(detail?unlocked:next).map(card)}</div>
 {!(detail?unlocked:next).length&&<p>{detail?"Complete a milestone to earn your first award.":"All available awards earned."}</p>}
 {admin&&<details><summary>Manage performance awards</summary><label>Apply changes to<select value={recipient} onChange={e=>assign(e.target.value)}><option value={self}>My awards</option>{roster.filter(a=>a.id!==self).map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label><div key={recipient}>{editor()}{definitions.map(editor)}</div></details>}</>}</>}
 {!compact&&<><h3>Goals and challenges</h3>
 {challenges.map(({i,ratio,result,done})=><div className={done?'win56':''} key={i.id}><b>{i.payload.metric} · {Number.isFinite(result)?+result.toFixed(2):'—'} / {i.payload.target}</b><progress value={Math.min(1,ratio)||0} max="1"/>
 <small>{done?'Completed':today>i.payload.until?'Expired':'Due'} · {i.payload.until} · {i.payload.xp} XP</small><button onClick={()=>remove(i)}>Remove goal</button></div>)}
 <details><summary>Set a goal</summary><form onSubmit={e=>{e.preventDefault();const d=Object.fromEntries(new FormData(e.currentTarget)) as Record<string,string>
 save({athlete:d.athlete||self,id:crypto.randomUUID(),kind:'goal',payload:{metric:d.metric,target:+d.target,from:today,until:d.until,xp:+d.xp||0}});e.currentTarget.reset();e.currentTarget.closest('details').open=false}}>
 <Recipient/><select name="metric" aria-label="Goal">{['On foot km','Runs','5 km minutes','BJJ sessions','Diary adherence %','Bench press kg','Study reviews'].map(k=><option key={k}>{k}</option>)}</select>
 <label>Target<input name="target" type="number" min=".01" step=".01" required/></label>
 <label>Deadline<input name="until" type="date" min={today} required/></label>
 {admin&&<label>XP reward<input name="xp" type="number" min="0" max="1000" defaultValue={0}/></label>}
 <button>Create goal</button></form></details>
 {admin&&items.filter(i=>i.athlete!==self&&['goal','plan'].includes(i.kind)).map(i=><details key={i.id}><summary>{roster.find(a=>a.id===i.athlete)?.name} · {i.payload.goal||i.payload.metric+' '+i.payload.target}</summary><p>{i.payload.date||i.payload.until}</p><button onClick={()=>remove(i)}>Remove assignment</button></details>)}</>}
 </section>
}
