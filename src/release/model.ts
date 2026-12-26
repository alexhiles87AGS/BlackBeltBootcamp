import type {CalendarEvent,WorkoutLog} from '../types'
export type Activity={id:string,kind:string,at:number,m:number,total:number,s:number,source:string,ride?:number,hr?:number,peak?:number,kcal?:number,moving?:number,gain?:number,steps?:number,mile?:number,wall?:number,splits?:number[],pulse?:number[][],zones?:number[],holes?:number,name?:string,notes?:string,plan?:string}
export const day=(at:number)=>new Date(at).toISOString().slice(0,10)
export const shift=(date:string,n:number)=>day(Date.parse(date)+86400000*n)
export const monday=(date:string)=>shift(date,-((new Date(date).getUTCDay()+6)%7))
export const sum=<T,>(rows:T[],fn:(r:T)=>number)=>rows.reduce((n,r)=>n+(Number(fn(r))||0),0)
export function clock(v:number){
 if(!Number.isFinite(v))return '—'
 let n=Math.round(v)
 return (n>=3600?Math.floor(n/3600)+'h ':'')+Math.floor(n/60)%60+':'+String(n%60).padStart(2,'0')
}
export function totals(rows:Activity[]){
 const runs=rows.filter(r=>r.kind==='Run'&&r.m>0), beats=rows.filter(r=>r.hr>0)
 return {distance:sum(rows,r=>r.m),seconds:sum(rows,r=>r.s),kcal:rows.some(r=>r.kcal!=null)?sum(rows,r=>r.kcal):undefined,hr:beats.length?Math.round(sum(beats,r=>r.hr*r.s)/sum(beats,r=>r.s)):undefined,pace:runs.length?1000*sum(runs,r=>r.s)/sum(runs,r=>r.m):undefined,count:rows.length}
}
export function effort(r:Activity,km:number){
 if(r.kind!=='Run'||r.m+0.001<km*1000)return
 if(km===1.609344 && r.mile)return r.mile
 if(Number.isInteger(km)&&r.splits?.length>=km)return sum(r.splits.slice(0,km),x=>x)
 if(Math.abs(r.m-km*1000)<1)return r.s
}
export function records(rows:Activity[]){
 const result:{label:string,value:number,time:boolean,row:Activity}[]=[]
 function best(label:string,calc:(a:Activity)=>number,time=false){
 let winner:Activity,value=0
 for(const row of rows){const v=calc(row);if(v>0&&(!winner||(time?v<value:v>value))){winner=row;value=v}}
 if(winner)result.push({label,value,time,row:winner})
 }
 for(const k of [1,1.609344,3,5,10])best(k===1.609344?'Mile':k+' km',r=>effort(r,k),true)
 for(const k of ['Run','Walk','Golf'])best('Longest '+k.toLowerCase(),r=>r.kind===k?r.m:0)
 for(const mode of ['week','month']){
 const groups=new Map<string,number>(),key=(r:Activity)=>mode==='week'?monday(day(r.at)):day(r.at).slice(0,7)
 rows.forEach(r=>groups.set(key(r),(groups.get(key(r))||0)+r.m))
 best('Best '+mode,r=>groups.get(key(r)))
 }
 return result
}
export const category=(e:CalendarEvent)=> {
 const t=[e.type,e.title,e.class_name].join(' ')
 return /grappl|bjj|jiu|wrestl/i.test(t)?'Grappling':/boxing|strik|muay|mma|karate/i.test(t)?'Striking':/mobil|physio|recovery|stretch|yoga/i.test(t)?'Recovery':/gym|strength|weights|lift/i.test(t)?'Strength':'Other'
}
export const volume=(logs:WorkoutLog[])=>sum(logs.filter(l=>l.completed),l=>sum(l.sets||[],s=>s.completed===false?0:Number(s.reps)*Number(s.weight)))
export function duration(e:CalendarEvent){return e.time&&e.end_time?Math.max(0,(Date.parse(e.date+'T'+e.end_time+'Z')-Date.parse(e.date+'T'+e.time+'Z'))/1000):0}
export function criteria(rows:Activity[],events:CalendarEvent[],seen:string[],lessons:string[][],today:string){
 const list:{name:string,metric:string,target:number,value:number}[]=[]
 const done=events.filter(e=>e.status==='completed'),runs=rows.filter(r=>r.kind==='Run'),walks=rows.filter(r=>r.kind==='Walk'),golf=rows.filter(r=>r.kind==='Golf')
 const values:Record<string,number>={}
 function series(metric:string,value:number,targets:number[],names:string){
 values[metric]=value
 names.split('|').forEach((name,i)=>list.push({name,metric,value,target:targets[i]}))
 }
 const max=(a:Activity[])=>Math.max(0,...a.map(r=>r.m))/1000
 series('Runs',runs.length,[1],'First Stride')
 series('Longest run km',max(runs),[1,5,10],'Finding Your Feet|Going the Distance|Double Figures')
 series('Running km',totals(runs).distance/1000,[50,100,250,500,1000],'Road Warrior|Centurion|Relentless|Unstoppable|Thousand Club')
 for(const limit of [30,25,20])series('5 km under '+limit+' min',runs.filter(r=>effort(r,5)<limit*60).length,[1],limit===30?'Breaking Thirty':limit===25?'Picking Up Pace':'Elite Pace')
 let improvements=0
 const fastest=new Map<number,number>()
 for(const r of [...runs].sort((a,b)=>a.at-b.at)){
 let pb=false
 for(const k of [1,1.609344,3,5,10]){const v=effort(r,k);if(!v)continue
 if(!fastest.has(k)||fastest.get(k)>v){if(fastest.has(k))pb=true;fastest.set(k,v)}}
 if(pb)improvements++
 }
 series('Runs with a new PB',improvements,[1,25],'Record Breaker|Personal Best Machine')
 series('Walks',walks.length,[1],'Out and About')
 series('Longest walk km',max(walks),[5,10],'Making Tracks|Explorer')
 series('Walking km',totals(walks).distance/1000,[100,250,500,1000],'On the March|Pathfinder|Endurance Walker|The Long Road')
 series('Golf rounds',golf.length,[1,10,50,100],'Tee Time|Fairway Regular|Golf Addict|Centenary')
 series('Holes in one round',Math.max(0,...golf.map(r=>r.holes||0)),[9,18],'Back Nine|Clubhouse')
 series('Walking rounds',golf.filter(r=>r.holes>=18&&r.m>0&&r.m===r.total&&!r.ride).length,[1],'Walking the Course')
 series('Golf on foot km',totals(golf).distance/1000,[100],'Fairway Explorer')
 const originalStudy=lessons.filter(l=>!l[2].startsWith('video-'))
 series('Lessons reviewed',lessons.filter(l=>seen.includes(l[2])).length,[1,10,originalStudy.length||lessons.length],'Student of the Game|Knowledge Is Power|Grappling Scholar')
 series('Complete topics',[...new Set(originalStudy.map(l=>l[0]))].filter(t=>originalStudy.filter(l=>l[0]===t).every(l=>seen.includes(l[2]))).length,[1],'Technical Specialist')
 series('Grappling sessions',done.filter(e=>category(e)==='Grappling').length,[25,100],'Mat Time|Ground Specialist')
 series('Striking sessions',done.filter(e=>category(e)==='Striking').length,[50],'Stand and Deliver')
 series('Recovery sessions',done.filter(e=>category(e)==='Recovery').length,[25],'Recovery Matters')
 series('Recorded hours',(sum(done,duration)+totals(rows).seconds)/3600,[100,250,500],'Built Different|Dedicated|Veteran')
 const weeks=new Map<string,string[]>()
 function enter(d:string,k:string){const w=monday(d);weeks.set(w,[...(weeks.get(w)||[]),k])}
 done.forEach(e=>enter(e.date,category(e)));runs.forEach(r=>enter(day(r.at),'Run'))
 const mix=(...keys:string[])=>[...weeks.values()].filter(a=>keys.every(k=>a.includes(k))).length
 series('Strength + striking + grappling weeks',mix('Strength','Striking','Grappling'),[1],'Complete Fighter')
 series('Strength + running weeks',mix('Strength','Run'),[1],'Hybrid Athlete')
 series('Strength + running + combat weeks',[...weeks.values()].filter(a=>a.includes('Strength')&&a.includes('Run')&&(a.includes('Grappling')||a.includes('Striking'))).length,[1],'Triple Threat')
 function streak(es:CalendarEvent[]){
 let prev='',n=0,best=0
 for(const w of [...new Set(es.map(e=>monday(e.date)))].sort()){
 if(w>=monday(today)||!es.filter(e=>monday(e.date)===w).every(e=>e.status==='completed'))continue
 n=prev&&shift(prev,7)===w?n+1:1;best=Math.max(best,n);prev=w
 }return best}
 series('Full diary weeks',streak(events),[4,12,52],'Consistency King|Disciplined|Black Belt Mentality')
 series('Full combat weeks',streak(events.filter(e=>['Grappling','Striking'].includes(category(e)))),[4],'Fight Camp')
 if(lessons.length>=100)series('Video lessons reviewed',lessons.filter(l=>l[5]&&seen.includes(l[2])).length,[25,50,100],'Regular Student|Technique Library|Century of Study')
 return {list,values}
}
