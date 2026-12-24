import type { CalendarEvent, WorkoutLog, WorkoutPlan } from "../types";

// Attendance is a session status. Training volume comes only from recorded sets.
export function workFor(event:CalendarEvent,logs:WorkoutLog[],plans:WorkoutPlan[]) {
  const entries=logs.filter(l=>l.session_id && (l.session_id===event.id || l.session_id===event.remote_id));
  const plan=plans.find(p=>p.id===event.workout_plan_id || !!p.remote_id && p.remote_id===event.remote_plan_id);
  const logged=entries.reduce((n,l)=>n+(l.sets||[]).filter(s=>s.completed).length,0);
  const planned=plan?.exercises.reduce((n,e)=>n+Math.max(1,e.planned_sets||3),0)||0;
  const partial=event.status==="completed" && (!!event.skipped_exercises?.length || (planned>0 && logged<planned && entries.length>0));
  return {logged,planned,partial};
}
export function attendance(events:CalendarEvent[],logs:WorkoutLog[],plans:WorkoutPlan[]) {
  const attended=events.filter(e=>e.status==="completed").map(e=>workFor(e,logs,plans));
  const partial=attended.filter(s=>s.partial).length;
  const planned=attended.reduce((n,s)=>n+s.planned,0);
  const logged=attended.reduce((n,s)=>n+s.logged,0);
  return [partial ? partial+" partial" : "",planned ? logged+" of "+planned+" sets logged" : logged ? logged+" sets logged" : ""].filter(Boolean).join(" · ");
}
