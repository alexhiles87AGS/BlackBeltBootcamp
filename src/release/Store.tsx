import React,{useContext,useEffect,useRef,useState} from 'react'
import {supabase} from '../supabaseClient'
import {storage,setStorage,getCacheOwner} from '../services/cache'
import {Activity,day} from './model'
import type {AppUser,AthleteProfile,CalendarEvent,WorkoutLog,Badge} from '../types'
export type Item={id:string,athlete:string,kind:'activity'|'goal'|'plan'|'journal'|'feedback'|'award'|'review',payload:Record<string,any>}
type Props={diary:CalendarEvent[],user:AppUser,roster:AthleteProfile[],events:CalendarEvent[],logs:WorkoutLog[],badges:Badge[],stamp:Date,children:React.ReactNode}
export const native=()=>!!(window as any).outdoors56
export const post=(p:object)=>(window as any).webkit?.messageHandlers?.bootcamp?.postMessage(p)
const Context=React.createContext<ReturnType<typeof useData>>(null)
export function Provider(p:Props){return <Context.Provider value={useData(p)}>{p.children}</Context.Provider>}
export const useStore=()=>useContext(Context)
const key=(i:Item)=>i.athlete+'/'+i.id
function useData({diary,user,stamp,events,logs,badges,roster}:Props){
 const self=user.athlete_id,admin=user.role==='admin'
 const [items,set]=useState(()=>storage<Item[]>('perf56',[])),all=useRef(items)
 const [state,status]=useState(''),[local,device]=useState<string[]>([])
 const pending=useRef(storage<Item[]>('queue56',[])),busy=useRef(false)
 const valid=()=>getCacheOwner()===user.id
 function commit(list:Item[]){if(!valid())return;all.current=list;set(list);setStorage('perf56',list)}
 async function flush(){
 if(!valid()||!supabase||busy.current)return
 busy.current=true
 try{
 while(pending.current.length&&valid()){
 const batch=pending.current.slice(0,40)
 const {error}=await supabase.from('performance56').upsert(batch)
 if(error)throw error
 if(!valid())return
 pending.current=pending.current.filter(i=>!batch.includes(i));setStorage('queue56',pending.current)
 }
 if(valid())status('')
 }catch{status('Changes waiting to sync.')}finally{busy.current=false}
 }
 function save(...input:Item[]){
 if(!valid()||!input.length)return
 const map=new Map(input.filter(x=>!!x.athlete).map(x=>[key(x),x]))
 const merge=(list:Item[])=>[...map.values(),...list.filter(i=>!map.has(key(i)))]
 pending.current=merge(pending.current);setStorage('queue56',pending.current);commit(merge(all.current));void flush()
 }
 function remove(i:Item){if(confirm('Remove this entry?'))save({...i,payload:{removed:true}})}
 useEffect(()=>{
 let closed=false
 async function pull(){
 if(!supabase||!valid())return
 const baseline=new Set(all.current),result:Item[]=[]
 try{
 for(let n=0;;n+=200){
 const {data,error}=await supabase.from('performance56').select('*').order('athlete').order('id').range(n,n+199)
 if(error)throw error
 if(closed||!valid())return
 result.push(...data);if(data.length<200)break
 }
 const newer=all.current.filter(i=>!baseline.has(i)||pending.current.includes(i)||pending.current.some(p=>key(p)===key(i)))
 const keys=new Set(newer.map(key))
 commit([...newer,...result.filter(i=>!keys.has(key(i)))])
 const review=all.current.find(i=>i.id==='review'&&i.athlete===self)
 if(review)setStorage('bjjReviewed',review.payload.ids)
 else if(storage('bjjReviewed',[]).length)reviews({detail:storage('bjjReviewed',[])})
 status('');void flush()
 }catch{if(!closed)status('Showing saved data. Sync to refresh.')}
 if(!closed&&valid()&&native())post({history56:user.id})
 }
 function reviews(e:any){
 const marks:Item[]=e.detail.filter((id:string)=>!all.current.some(i=>i.id==='review-'+id)).map((id:string)=>({id:'review-'+id,athlete:self,kind:'review',payload:{date:day(Date.now())}}))
 save(...marks,{id:'review',kind:'review',athlete:self,payload:{ids:e.detail}})}
 function receive(e:any){
 const d=e.detail;if(d?.owner56!==user.id||!Array.isArray(d.rows56)||!valid())return
 const rows:Activity[]=d.rows56
 const ids=rows.map(r=>r.id)
 device(ids)
 const changed:Item[]=[]
 for(const r of rows){
 const {notes,...payload}=r
 const old=all.current.find(i=>i.athlete===self&&i.id===r.id)
 if(!old||Object.keys({...old.payload,...payload}).some(k=>JSON.stringify(old.payload[k])!==JSON.stringify(payload[k])))changed.push({athlete:self,id:r.id,kind:'activity',payload})
 }
 const previous=storage<string[]>('phone56',[])
 for(const id of previous)if(!ids.includes(id))changed.push({athlete:self,id,kind:'activity',payload:{removed:true}})
 setStorage('phone56',ids)
 save(...changed)
 }
 window.addEventListener('phone51',receive);window.addEventListener('online',flush);window.addEventListener('reviews56',reviews)
 void pull()
 return ()=>{closed=true;window.removeEventListener('phone51',receive);window.removeEventListener('online',flush);window.removeEventListener('reviews56',reviews)}
 },[stamp])
 const visible=items.filter(i=>!i.payload.removed)
 const mine=visible.filter(i=>i.athlete===self)
 const rows=mine.filter(i=>i.kind==='activity').map(i=>i.payload as Activity).sort((a,b)=>b.at-a.at)
 const plans=mine.filter(i=>i.kind==='plan')
 const calendar:CalendarEvent[]=[...rows.map(r=>({id:r.id,date:day(r.at),title:r.name||r.kind,type:'Cardio' as any,status:'completed' as const})),...plans.filter(i=>!rows.some(r=>r.plan===i.id)).map(i=>({id:i.id,date:i.payload.date,title:i.payload.goal,type:'Cardio' as any,status:'planned' as const}))]
 return {diary,mine,rows,plans,calendar,items:visible,save,remove,local,state,flush,self,admin,roster,events,logs,badges}
}
