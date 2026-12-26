import { useTracking, Results } from "../performance/Devices";
import { readiness, target, movement, cues } from "../v5/intelligence";
import { todayCheck } from "../v5/Insight";
import { todayISO } from "../services/domain";
import { WorkoutExport } from "./WorkoutExport";
import { workoutText } from "../services/workoutText";
import { MusicButton, MusicStrip } from "../music/Music";
import {extendedPositions,extendedLoads} from "../v6/load";
import { fits, toolsFor } from "../v5/inventory";
import { kit } from "../v5/Gym";
import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  Clock,
  Dumbbell,
  Edit3,
  Plus,
  Save,
  Trophy,
  Video,
  X,
} from "lucide-react";
import type {
  AthleteProfile,
  CalendarEvent,
  Exercise,
  ExerciseLogSet,
  WorkoutLog,
  WorkoutPlan,
} from "../types";
import {
  storage,
  setStorage,
  removeStorage,
  mergeById,
} from "../services/cache";
import { syncMessage } from "../services/cloud";
import { useWorkoutDraft, remainingSeconds } from "../hooks/useWorkoutDraft";
type Props = {
  catalogue?: Exercise[];
  events?: CalendarEvent[];
  session: CalendarEvent;
  exercises: Exercise[];
  plan?: WorkoutPlan;
  logs: WorkoutLog[];
  profile: AthleteProfile;
  setLogs: React.Dispatch<React.SetStateAction<WorkoutLog[]>>;
  setEvents: React.Dispatch<React.SetStateAction<CalendarEvent[]>>;
  onPlay: (e: Exercise) => void;
  onBack: () => void;
  onFinish: (summary: any) => void;
  saveLog: (
    l: WorkoutLog,
    p: AthleteProfile,
    e: CalendarEvent,
  ) => Promise<WorkoutLog>;
  saveSession: (
    e: CalendarEvent,
    status: CalendarEvent["status"],
  ) => Promise<CalendarEvent>;
  formatDate: (v: string) => string;
};
const title = (s?: string) =>
  (s || "").replace(/\b\w/g, (c) => c.toUpperCase());
export function WorkoutRunner({
  session,
  exercises: original,
  catalogue = [],
  events = [],
  plan,
  logs,
  profile,
  setLogs,
  setEvents,
  onPlay,
  onBack,
  onFinish,
  saveLog,
  saveSession,
  formatDate,
}: Props) {
  const stackSettings=storage<Record<string,string>>("v6pins",{}).multiExtended||""
  const stackWeights=extendedLoads(stackSettings)
  const sessionIds = useMemo(
    () => new Set([session.id, session.remote_id].filter(Boolean)),
    [session.id, session.remote_id],
  );
  const ownLog = (e: Exercise) =>
    logs.find(
      (l) => l.exercise_id === e.exercise_id && sessionIds.has(l.session_id),
    );
  const swaps = Object.fromEntries(
    logs
      .filter(
        (l) =>
          sessionIds.has(l.session_id) &&
          l.notes?.startsWith("Substitute for "),
      )
      .map((l) => [l.notes.slice(15), l.exercise_id]),
  );
  function resolve(map: Record<string, string>) {
    return original.map(
      (e) => catalogue.find((x) => x.exercise_id === map[e.exercise_id]) || e,
    );
  }
  const initial = resolve(swaps);
  function planned(e: Exercise) {
    const saved = ownLog(e);
    if (saved?.sets?.length || saved?.completed) return saved.sets || [];
    const last = logs
      .filter(
        (l) =>
          (l.exercise_id === e.exercise_id ||
            e.previousIds?.includes(l.exercise_id)) &&
          !sessionIds.has(l.session_id) &&
          l.date <= session.date &&
          l.sets?.some((s) => s.completed),
      )
      .sort((a, b) => b.date.localeCompare(a.date))[0];
    const p = plan?.exercises.find((x) => x.exercise_id === e.exercise_id);
    return Array.from(
      { length: Math.max(1, p?.planned_sets || 3) },
      (_, i) => ({
        set_number: i + 1,
        reps: /^\d+\s*(s|sec|seconds?)$/i.test(p?.planned_reps||"")?"1":/^\d+$/.test(p?.planned_reps || "")
          ? p!.planned_reps
          : last?.sets[i]?.completed
            ? last.sets[i].reps || ""
            : "",
        multiGymPin: !p?.planned_weight && last?.sets[i]?.completed ? last.sets[i].multiGymPin : undefined,
        weight:
          p?.planned_weight ||
          (last?.sets[i]?.completed ? last.sets[i].weight || "" : ""),
        completed: false,
      }),
    );
  }
  const [draft, setDraft] = useWorkoutDraft(session.id, () => ({
    swaps,
    rows: Object.fromEntries(initial.map((e) => [e.exercise_id, planned(e)])),
    index: Math.max(
      0,
      initial.findIndex((e) => !ownLog(e)?.completed),
    ),
    startedAt: Date.now(),
    restEnd: null,
    pausedRest: 0,
    restDuration: storage("bbb_rest_duration", 60),
    notes: session.athlete_notes || "",
    effort: String(session.effort_rating || ""),
  }));
  const exercises = resolve({ ...swaps, ...draft.swaps });
  const [watch, share] = useState(() => storage("watch5", false));
  useEffect(() => {
    if (watch)
      (window as any).webkit?.messageHandlers?.bootcamp?.postMessage({
        rest: draft.restEnd || 0,
      });
  }, [draft.restEnd, watch]);
  const [awake, wake] = useState(false);
  useEffect(() => {
    if (!awake) return;
    let lock: WakeLockSentinel | undefined,
      alive = true;
    async function acquire() {
      if (document.hidden) return;
      try {
        const value = await navigator.wakeLock.request("screen");
        if (!alive) void value.release();
        else lock = value;
      } catch {
        if (alive) {
          wake(false);
          announce("Screen lock unavailable");
        }
      }
    }
    void acquire();
    document.addEventListener("visibilitychange", acquire);
    return () => {
      alive = false;
      document.removeEventListener("visibilitychange", acquire);
      void lock?.release();
    };
  }, [awake]);
  const [buzz, vibrate] = useState(() => storage("v5buzz", false));
  const [busy, setBusy] = useState("");
  const [invalid, invalidField] = useState<"weight"|"reps"|null>(null);
  const unlogged = draft.unlogged ?? {};
  const [message, setMessage] = useState("");
  const sessionNotes = [draft.reaction, draft.notes.trim()]
    .filter(Boolean)
    .join(" · ");
  const reviewPanel = React.useRef<HTMLElement>(null);
  const [review, setReview] = useState(false);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!draft.restEnd) return;
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [draft.restEnd]);
  useEffect(() => {
    setStorage("bbb_active_workout", session.id);
  }, [session.id]);
  useEffect(() => {
    setDraft((prev) => ({
      ...prev,
      index: Math.min(prev.index, Math.max(0, exercises.length - 1)),
      rows: {
        ...Object.fromEntries(
          exercises.map((e) => [e.exercise_id, planned(e)]),
        ),
        ...prev.rows,
      },
    }));
  }, [exercises.map((e) => e.exercise_id).join("|")]);
  const current = exercises[draft.index];
  const activePlan=plan?.exercises.find(e=>e.exercise_id===current?.exercise_id)
  const seconds=Number(activePlan?.planned_reps?.match(/^(\d+)\s*(?:s|sec|seconds?)$/i)?.[1]||0)
  const [hold,holdUntil]=useState(0)
  const [left,tick]=useState(0)
  useEffect(()=>{holdUntil(0);tick(0)},[current?.exercise_id])
  useEffect(()=>{if(!hold)return;const clock=window.setInterval(()=>{const n=Math.max(0,Math.ceil((hold-Date.now())/1000));tick(n);if(!n)holdUntil(0)},250);return()=>clearInterval(clock)},[hold])
  useEffect(()=>{
    const planned=activePlan?.notes?.match(/^Rest (\d+) s\b/i)
    const rest=planned?+planned[1]:storage("bbb_rest_duration",60)
    if(rest>=0&&rest<=600)setDraft(d=>({...d,restDuration:rest}))
  },[current?.exercise_id,activePlan?.notes])

  const ownSession = session.athlete_id
    ? [profile.id, profile.remote_id].includes(session.athlete_id)
    : !!session.athlete_email &&
      session.athlete_email.toLowerCase() === profile.email?.toLowerCase();
  const tracking = useTracking(
    session.id,
    current?.name || session.title,
    draft.restEnd,
    ownSession,
  );
  const rows = current
    ? draft.rows[current.exercise_id] || planned(current)
    : [];
  const previous = current
    ? [...logs]
        .filter(
          (l) =>
            (l.exercise_id === current.exercise_id ||
              current.previousIds?.includes(l.exercise_id)) &&
            !sessionIds.has(l.session_id) &&
            l.date < session.date &&
            l.date <= todayISO() &&
            (l.completed || l.sets?.some((r) => r.completed)),
        )
        .sort((a, b) => b.date.localeCompare(a.date))[0]
    : null;
  const finished = (e: Exercise) => {
    const r = draft.rows[e.exercise_id] || [];
    return r.length ? r.every((s) => s.completed) : !!ownLog(e)?.completed;
  };
  const completed = exercises.filter(finished).length;
  const remaining = exercises.filter((e) => !finished(e));
  const remainingSets = remaining.reduce(
    (n, e) =>
      n + (draft.rows[e.exercise_id] || []).filter((r) => !r.completed).length,
    0,
  );
  const rest = draft.restEnd
    ? remainingSeconds(draft.restEnd, now)
    : draft.pausedRest;
  useEffect(() => {
    if (draft.restEnd && rest === 0) {
      if (buzz) navigator.vibrate?.(180);
      setDraft((p) => ({ ...p, restEnd: null }));
    }
  }, [draft.restEnd, rest]);
  const focus = rows.findIndex((r) => !r.completed);
  const mode = readiness(todayCheck());
  const lastSession = previous?.session_id
    ? events.find(
        (e) =>
          e.id === previous.session_id || e.remote_id === previous.session_id,
      )
    : undefined;
  const goal =
    current &&
    session.date === todayISO() &&
    lastSession?.status === "completed" &&
    !(lastSession.effort_rating >= 8) &&
    current.exercise_id === original[draft.index]?.exercise_id
      ? target(
          previous,
          plan?.exercises.find((p) => p.exercise_id === current.exercise_id),
          mode,
        )
      : null;
  useEffect(() => {
    const onError = (e: CustomEvent) => {
      if (e.detail.error) {
        announce(e.detail.error);
        setLive(false);
        setStorage("live51", false);
      }
    };
    window.addEventListener("phone51", onError);
    return () => window.removeEventListener("phone51", onError);
  }, []);
  const available = kit();
  const pattern = current && movement(current.name);
  const native = (window as any).webkit?.messageHandlers?.bootcamp;
  const [live, setLive] = useState(() => storage("live51", false));
  useEffect(() => {
    if (live && current && session.status !== "completed")
      native?.postMessage({
        live: session.id,
        done: completed,
        total: exercises.length,
        deadline: draft.restEnd || 0,
        paused: draft.pausedRest || 0,
      });
  }, [
    session.id,
    completed,
    exercises.length,
    draft.restEnd,
    draft.pausedRest,
    live,
    session.status,
  ]);

  const alternatives = current
    ? catalogue.filter(
        (e) =>
          !e.duplicateOf &&
          !e.archived &&
          !e.is_archived &&
          e.target &&
          e.target.toLowerCase() === current.target.toLowerCase() &&
          (!pattern || movement(e.name) === pattern) &&
          fits(e, available) &&
          !exercises.some(
            (x) =>
              x.exercise_id === e.exercise_id ||
              x.duplicateOf === e.exercise_id,
          ) &&
          !original.some((x) => x.exercise_id === e.exercise_id),
      )
    : [];
  function swap(id: string) {
    const e = alternatives.find((e) => e.exercise_id === id);
    if (!e || rows.some((r) => r.completed)) return;
    setDraft((d) => ({
      ...d,
      swaps: { ...d.swaps, [original[d.index].exercise_id]: id },
      rows: { ...d.rows, [id]: rows.map((r) => ({ ...r, weight: "" })) },
    }));
  }
  function updateRows(id: string, next: ExerciseLogSet[]) {
    setDraft((prev) => ({ ...prev, rows: { ...prev.rows, [id]: next } }));
  }
  useEffect(()=>invalidField(null),[draft.index,review]);
  function editRow(index: number, field: "reps" | "weight", value: string) {
    if (invalid === field) invalidField(null);
    updateRows(
      current.exercise_id,
      rows.map((r, i) =>
        i === index ? { ...r, [field]: value, completed: false } : r,
      ),
    );
  }
  useEffect(() => {
    if (review) {
      setMessage("");
      reviewPanel.current?.focus({ preventScroll: true });
      reviewPanel.current?.scrollIntoView({ block: "start" });
    }
  }, [review]);
  const feedback = (
    <div
      role="status"
      className={message.includes("saved to cloud") ? "logSaved" : "logUpdate"}
    >
      {message}
    </div>
  );
  function announce(text: string) {
    setMessage(text);
  }
  async function persist(
    e: Exercise,
    next: ExerciseLogSet[],
    complete: boolean,
  ) {
    const existing = ownLog(e);
    const entry: WorkoutLog = {
      ...existing,
      id: existing?.id || crypto.randomUUID(),
      athlete_id: profile.remote_id || profile.id,
      session_id: session.remote_id || session.id,
      date: session.date,
      session_type: session.type,
      exercise_id: e.exercise_id,
      exercise_name: title(e.name),
      notes:
        original[exercises.indexOf(e)]?.exercise_id !== e.exercise_id
          ? "Substitute for " + original[exercises.indexOf(e)].exercise_id
          : existing?.notes,
      sets: next,
      completed: complete,
      sync_state: "pending",
    };
    setLogs((prev) => mergeById(prev, entry));
    const saved = await saveLog(entry, profile, session);
    setLogs((prev) => mergeById(prev, saved));
    return saved;
  }
  async function completeSet(index: number) {
    if (busy) return;
    const row = rows[index];
    if (!String(row.reps || "").match(/^\d+$/) || Number(row.reps) <= 0) {
      invalidField("reps"); document.getElementById("set-reps")?.focus();
      return;
    }
    if (
      row.weight !== "" &&
      (!Number.isFinite(Number(row.weight)) || Number(row.weight) < 0)
    ) {
      invalidField("weight"); document.getElementById("set-weight")?.focus();
      return;
    }
    setBusy(`set-${index}`);
    try {
      const next = rows.map((r, i) =>
        i === index ? { ...r, completed: true } : r,
      );
      updateRows(current.exercise_id, next);
      const clock = Date.now();
      setNow(clock);
      setDraft((prev) => ({
        ...prev,
        restEnd: prev.restDuration ? clock + prev.restDuration * 1000 : null,
        pausedRest: 0,
      }));
      const saved = await persist(
        current,
        next,
        next.every((r) => r.completed),
      );
      const best = Math.max(
        0,
        ...logs
          .filter(
            (l) =>
              (l.exercise_id === current.exercise_id ||
                current.previousIds?.includes(l.exercise_id)) &&
              l.date <= session.date,
          )
          .flatMap((l) =>
            l.sets.filter((r) => r.completed).map((r) => Number(r.weight) || 0),
          ),
      );
      const bestReps = Math.max(
        0,
        ...logs
          .filter(
            (l) =>
              l.date <= session.date &&
              (l.exercise_id === current.exercise_id ||
                current.previousIds?.includes(l.exercise_id)),
          )
          .flatMap((l) =>
            (l.sets || [])
              .filter(
                (s) =>
                  s.completed &&
                  Number(s.weight || 0) === Number(row.weight || 0),
              )
              .map((s) => Number(s.reps) || 0),
          ),
      );
      announce(
        syncMessage(saved, `Set ${index + 1}`) +
          (row.multiGymPin ? "" : best && Number(row.weight) > best
            ? " · Personal best! " + best + " → " + row.weight + " kg"
            : bestReps && Number(row.reps) > bestReps
              ? " · Rep record! " + row.reps + " reps"
              : ""),
      );
    } catch (e: any) {
      announce(e.message);
    } finally {
      setBusy("");
    }
  }
  async function editCompleted(index: number) {
    if (busy) return;
    setBusy("edit");
    try {
      const next = rows.map((r, i) =>
        i === index ? { ...r, completed: false } : r,
      );
      setDraft((d) => ({ ...d, restEnd: null, pausedRest: 0 }));
      updateRows(current.exercise_id, next);
      const saved = await persist(current, next, false);
      announce(syncMessage(saved, "Set reopened"));
    } finally {
      setBusy("");
    }
  }
  async function quickComplete() {
    if (busy) return;
    if (!window.confirm("Finish this exercise without logging the remaining sets? Saved sets stay logged. You can undo this before finishing the workout.")) return;
    setDraft(prev=>({...prev,unlogged:{...prev.unlogged,[current.exercise_id]:rows}}));
    setBusy("quick");
    try {
      const kept = rows.filter((r) => r.completed);
      updateRows(current.exercise_id, kept);
      const saved = await persist(current, kept, true);
      if (saved.sync_state==="failed") updateRows(current.exercise_id, rows);
      announce(syncMessage(saved, "Exercise"));
    } finally {
      setBusy("");
    }
  }
  async function restoreRows() {
    const previousRows=unlogged[current.exercise_id];
    if (!previousRows || busy) return;
    setBusy("restore");
    try {
      setDraft(prev=>{
        const remaining={...prev.unlogged};
        delete remaining[current.exercise_id];
        return {...prev,unlogged:remaining,rows:{...prev.rows,[current.exercise_id]:previousRows}};
      });
      const saved=await persist(current,previousRows,false);
      announce(syncMessage(saved,"Exercise reopened"));
    } finally { setBusy(""); }
  }
  function nextExercise() {
    setDraft((prev) => ({
      ...prev,
      index: Math.min(exercises.length - 1, prev.index + 1),
    }));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function usePrevious() {
    if (!previous?.sets?.length) return;
    updateRows(
      current.exercise_id,
      rows.map((r, i) =>
        r.completed
          ? r
          : {
              ...r,
              reps:
                previous.sets.find(
                  (s) => s.set_number === r.set_number && s.completed,
                )?.reps || r.reps,
              multiGymPin: previous.sets.find(s=>s.set_number===r.set_number&&s.completed)?.multiGymPin,
              weight:previous.sets.find(s=>s.set_number===r.set_number&&s.completed)?.weight ?? r.weight,
              completed: false,
            },
      ),
    );
    announce(
      "Previous performance copied. Check the numbers before completing each set.",
    );
  }
  const breakdown=exercises.map((e,i)=>{
    const entries=draft.rows[e.exercise_id]||[];
    const logged=entries.filter(r=>r.completed);
    const planned=plan?.exercises[i]?.planned_sets || unlogged[e.exercise_id]?.length || entries.length;
    const details=logged.map(r=>(r.weight ? r.weight+" kg × " : "")+(r.reps||"–")).join(" · ");
    return {name:title(e.name),planned,logged:logged.length,details,weighted:logged.some(r=>Number(r.weight)>0),status:logged.length ? logged.length+" of "+planned : finished(e)?"No numbers":"Skipped"};
  });
  async function finish() {
    if (busy) return;
    setBusy("finish");
    try {
      for (const e of remaining) {
        const r = draft.rows[e.exercise_id] || [];
        const saved = await persist(e, r, false);
        if (saved.sync_state === "failed") {
          announce(syncMessage(saved, "Workout"));
          return;
        }
      }
      const updated = {
        ...session,
        athlete_notes: sessionNotes,
        effort_rating: draft.effort ? Number(draft.effort) : undefined,
        skipped_exercises: remaining.map((e) => e.exercise_id),
      };
      const saved = await saveSession(updated, "completed");
      setEvents((prev) => mergeById(prev, saved));
      if (saved.sync_state === "failed") {
        announce(syncMessage(saved, "Session"));
        return;
      }
      const allSets = exercises
        .flatMap((e) => draft.rows[e.exercise_id] || [])
        .filter((r) => r.completed);
      const volume = allSets.reduce(
        (n, r) => n + Number(r.reps || 0) * Number(r.weight || 0),
        0,
      );
      const bests = exercises.flatMap((e) => {
        const weights = (draft.rows[e.exercise_id] || [])
          .filter((r) => r.completed)
          .map((r) => Number(r.weight || 0));
        const best = Math.max(0, ...weights);
        const historical = logs
          .filter(
            (l) =>
              (l.exercise_id === e.exercise_id ||
                e.previousIds?.includes(l.exercise_id)) &&
              !sessionIds.has(l.session_id),
          )
          .flatMap((l) =>
            (l.sets || [])
              .filter((r) => r.completed)
              .map((r) => Number(r.weight || 0)),
          );
        return best > 0 && historical.length && best > Math.max(...historical)
          ? [`${title(e.name)} · ${best} kg`]
          : [];
      });
      removeStorage(`bbb_workout_draft:${session.id}`);
      removeStorage("bbb_active_workout");
      if (watch)
        (window as any).webkit?.messageHandlers?.bootcamp?.postMessage({
          rest: 0,
        });
      native?.postMessage({ endLive: true });
      onFinish({
        ...tracking.finish(session.title, draft.startedAt, volume),
        exportText: workoutText(
          session,
          exercises.map((e) => ({
            exercise_name: title(e.name),
            sets: draft.rows[e.exercise_id] || [],
            completed: finished(e),
          })),
        ),
        workout: session.remote_id || session.id,
        start: draft.startedAt,
        finish: Date.now(),
        title: session.title,
        completed,
        total: exercises.length,
        sets: allSets.length,
        breakdown,planned:breakdown.reduce((n,r)=>n+r.planned,0),
        lift:{date:session.date,name:(breakdown.find(r=>r.weighted)||breakdown.find(r=>r.logged))?.name||""},
        skipped: remaining.map((e) => title(e.name)),
        volume,
        minutes: Math.max(
          1,
          Math.round((Date.now() - draft.startedAt) / 60000),
        ),
        bests,
        effort: draft.effort,
        notes: sessionNotes,
        sync_state: saved.sync_state,
      });
    } catch (e: any) {
      announce(e.message);
    } finally {
      setBusy("");
    }
  }
  if (!current)
    return (
      <section className="panel">
        <button onClick={onBack}>
          <ArrowLeft />
          Back to training
        </button>
        <p>No exercises attached to this session.</p>
      </section>
    );
  return (
    <section className="focusedWorkout">
      <div className="focusedWorkoutTop">
        <button
          className="iconButton"
          aria-label="Back to training"
          onClick={onBack}
        >
          <ArrowLeft />
        </button>
        <div>
          <span className="tag">{session.type}</span>
          <h2>{session.title}</h2>
          <p>
            {formatDate(session.date)} · {completed}/{exercises.length}{" "}
            exercises complete
          </p>
        </div>
        <MusicButton />
      </div>
      {tracking.panel}
      <div className="sessionProgressBar">
        <i
          style={{
            width: `${(completed / Math.max(1, exercises.length)) * 100}%`,
          }}
        />
      </div>
      {!review ? (
        <article className="currentExerciseCard">
          <div className="currentExerciseHeader">
            <div>
              <span className="eyebrow">
                {String(draft.index+1).padStart(2,"0")} / {String(exercises.length).padStart(2,"0")}
              </span>
              <h3>{title(current.name)}</h3>
              <p>
                {title(current.equipment || "Body weight")} ·{" "}
                {title(current.target)}
              </p>
              {activePlan&&<p>Target · {activePlan.planned_reps||"as coached"} {seconds?"per hold":activePlan.planned_reps?"reps":""}</p>}
              {activePlan?.notes&&<small>{activePlan.notes}</small>}
              {seconds>0&&seconds<=3600&&<button onClick={()=>{tick(hold?0:seconds);holdUntil(hold?0:Date.now()+seconds*1000)}}>{hold?"Stop · "+left+" s":"Start hold · "+seconds+" s"}</button>}
            </div>
            <button
              aria-label={`Watch demo for ${title(current.name)}`}
              onClick={() => onPlay(current)}
              disabled={!current.video_url && !current.video_path}
            >
              <Video />
              Demo
            </button>
          </div>
          {current.source_label?.includes("synthetic") && (
            <small>AI-generated illustration · check form with a coach</small>
          )}
          {mode === "recover" && <p role="status">{cues.recover}</p>}
          {previous && (
            <div className="previousPerformance">
              <span>Last session · {formatDate(previous.date)}</span>
              <b>
                {previous.sets
                  ?.filter((r) => r.completed)
                  .map((r) => `${r.multiGymPin ? "Position "+r.multiGymPin : (r.weight||"0")+" kg"} × ${r.reps || "—"}`)
                  .join(" · ") || "Completed without numbers"}
              </b>
              {goal && focus === 0 && (
                <button
                  disabled={!!busy}
                  onClick={() =>
                    updateRows(
                      current.exercise_id,
                      rows.map((r, i) =>
                        i === focus
                          ? {
                              ...r,
                              reps: String(goal.reps),
                              weight: String(goal.weight),multiGymPin:undefined,
                            }
                          : r,
                      ),
                    )
                  }
                >
                  Try first set · {goal.weight} kg × {goal.reps}
                </button>
              )}
              {mode === "steady" && <span>{cues.steady}</span>}
              <button onClick={usePrevious} disabled={!!busy}>
                Use last session
              </button>
            </div>
          )}
          {current.description && current.category === "conditioning" && (
            <p>{current.description}</p>
          )}
          {!!current.instructions?.length && (
            <details className="workoutInstructions">
              <summary>Technique & instructions</summary>
              <ol>
                {current.instructions.map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
              </ol>
            </details>
          )}
          <div className="five set5">
            {focus >= 0 ? (
              <>
                <div className="line5">
                  <strong>
                    Set {focus + 1} of {rows.length}
                  </strong>
                  <small>Check values</small>
                </div>
                <div className="wovenProgress" aria-hidden="true">
                  {rows.map((r,index)=><i key={index} className={r.completed?"filled":index===focus?"current":""}/>)}
                </div>
                {(rows[focus].multiGymPin||toolsFor(current).some(k=>["cable","multi gym","machine","leverage machine"].includes(k)))&&
                <label>Multi-gym · extended 100 kg
                 <select aria-label="Multi-gym selector" disabled={!!busy} value={rows[focus].multiGymPin||""} onChange={e=>{
                   const n=Number(e.target.value)
                   invalidField(null)
                   updateRows(current.exercise_id,rows.map((r,i)=>i===focus?{...r,multiGymPin:n||undefined,weight:"",completed:false}:r))
                 }}>
                 <option value="">Record kilograms</option>
                 {extendedPositions.map(n=><option key={n} value={n}>Position {n}{stackWeights.length?" · "+(stackSettings.trim()?"":"~")+stackWeights[n-1]+" kg stack":""}</option>)}
                 </select>{rows[focus].multiGymPin&&<small>Logged by position · stack weight excluded from lifting volume</small>}</label>}
                {(["weight", "reps"] as const).map((field) => {
                  if(field==="weight"&&rows[focus].multiGymPin)return null
                  const step = field === "weight" ? 2.5 : 1;
                  const label = field === "weight" ? "Weight (kg)" : "Reps";
                  return (
                    <div key={field} className="counter5">
                      <span>{field==="weight"?"KG":"Reps"}</span>
                      <button
                        disabled={!!busy}
                        aria-label={"Decrease " + label}
                        onClick={() =>
                          editRow(
                            focus,
                            field,
                            String(
                              Math.max(
                                0,
                                Number(rows[focus][field] || 0) - step,
                              ),
                            ),
                          )
                        }
                      >
                        −
                      </button>
                      <input
                        aria-label={
                          title(current.name) +
                          ", set " +
                          (focus + 1) +
                          ", " +
                          label
                        }
                        id={"set-"+field}
                        aria-invalid={invalid===field}
                        aria-describedby={invalid===field?"set-error":undefined}
                        type="number"
                        inputMode={field === "weight" ? "decimal" : "numeric"}
                        min="0"
                        step={field === "weight" ? "any" : 1}
                        disabled={!!busy}
                        value={rows[focus][field] || ""}
                        onChange={(e) => editRow(focus, field, e.target.value)}
                      />
                      <button
                        disabled={!!busy}
                        aria-label={"Increase " + label}
                        onClick={() =>
                          editRow(
                            focus,
                            field,
                            String(Number(rows[focus][field] || 0) + step),
                          )
                        }
                      >
                        +
                      </button>
                    </div>
                  );
                })}
                {invalid && <p id="set-error" role="alert">{invalid==="reps"?"Enter at least 1 rep.":"Enter a weight of 0 kg or more."}</p>}
              </>
            ) : (
              <div className="line5"><strong>Exercise complete</strong>
                {unlogged[current.exercise_id] && <button disabled={!!busy} onClick={restoreRows}>Undo finish</button>}</div>
            )}
            {rows.map(
              (r, i) =>
                r.completed && (
                  <div className="line5" key={i}>
                    ✓ Set {i + 1} · {r.multiGymPin?"Position "+r.multiGymPin+" × ":r.weight ? r.weight + " kg × " : ""}
                    {r.reps} reps
                    <button disabled={!!busy} onClick={() => editCompleted(i)}>
                      Undo
                    </button>
                  </div>
                ),
            )}
            <details>
              <summary>Set options</summary>
              {native && (
                <button
                  aria-pressed={live}
                  onClick={() => {
                    if (live) native.postMessage({ endLive: true });
                    setStorage("live51", !live);
                    setLive(!live);
                  }}
                >
                  Lock Screen progress · {live ? "On" : "Off"}
                </button>
              )}
              {!rows.some((r) => r.completed) && focus >= 0 && (
                <select
                  aria-label="Swap exercise"
                  value=""
                  onChange={(e) => swap(e.target.value)}
                >
                  <option value="">
                    {alternatives.length
                      ? pattern
                        ? "Similar movement · home kit"
                        : "Same muscle · home equipment"
                      : "No matching substitutes"}
                  </option>
                  {alternatives.map((e) => (
                    <option key={e.exercise_id} value={e.exercise_id}>
                      {e.name} · {e.equipment}
                    </option>
                  ))}
                </select>
              )}
              {(window as any).webkit?.messageHandlers?.bootcamp && (
                <button
                  onClick={() => {
                    share(!watch);
                    setStorage("watch5", !watch);
                    if (watch)
                      (
                        window as any
                      ).webkit.messageHandlers.bootcamp.postMessage({
                        rest: 0,
                      });
                  }}
                >
                  Watch timer · {watch ? "On" : "Off"}
                </button>
              )}
              {"wakeLock" in navigator && (
                <button aria-pressed={awake} onClick={() => wake(!awake)}>
                  {awake ? "Allow screen sleep" : "Keep screen awake"}
                </button>
              )}
              {"vibrate" in navigator && (
                <button
                  aria-pressed={buzz}
                  onClick={() => {
                    setStorage("v5buzz", !buzz);
                    vibrate(!buzz);
                  }}
                >
                  Vibrate after rest · {buzz ? "On" : "Off"}
                </button>
              )}
          <div className="setRowActions">
            <button
              disabled={!!busy}
              onClick={() =>
                updateRows(current.exercise_id, [
                  ...rows,
                  {
                    set_number: rows.length + 1,
                    reps: "",
                    weight: rows[rows.length - 1]?.weight || "",
                    multiGymPin:rows[rows.length-1]?.multiGymPin,
                    completed: false,
                  },
                ])
              }
            >
              <Plus size={16} />
              Add set
            </button>
            <button
              disabled={
                !!busy || rows.length <= 1 || rows[rows.length - 1]?.completed
              }
              onClick={() => updateRows(current.exercise_id, rows.slice(0, -1))}
            >
              Remove last set
            </button>
          </div>
          <div className="workoutActionRow">
            <button
              disabled={!!busy}
              onClick={quickComplete}
              hidden={focus < 0}
            >
              Finish exercise without logging remaining sets
            </button>
          </div>
            </details>
            <details className="exerciseChooser">
              <summary>{draft.index+1<exercises.length ? "Next · "+title(exercises[draft.index+1].name) : "All exercises"}</summary>
      <div className="exerciseQueue" aria-label="Workout exercises">
        {exercises.map((e, i) => (
          <button
            key={e.exercise_id}
            className={`${i === draft.index ? "current" : ""} ${finished(e) ? "done" : ""}`}
            onClick={() => {
              setDraft((p) => ({ ...p, index: i }));
              window.scrollTo(0, 0);
            }}
          >
            <span>{finished(e) ? "✓" : i + 1}</span>
            <b>{title(e.name)}</b>
            <em>
              {i === draft.index
                ? "Current"
                : finished(e)
                  ? "Complete"
                  : "Up next"}
            </em>
          </button>
        ))}
      </div>
            </details>
          </div>
        </article>
      ) : (
        <section ref={reviewPanel} tabIndex={-1} className="panel finishReview">
          <h3>Review your session</h3>
          <p>{remainingSets ? remainingSets+" "+(remainingSets===1?"set":"sets")+" left" : "All exercises reviewed"}</p>
          <div className="liftReview">{breakdown.map((item,i)=>
            <div key={i}><div><b>{item.name} · {item.status}</b><small>{item.details}</small></div>
              <button onClick={()=>{setDraft(d=>({...d,index:i}));setReview(false);window.scrollTo(0,0)}}>Edit {item.name}</button></div>)}</div>
          <div className="five duo5">
            {[
              "Too easy",
              "Just right",
              "Too difficult",
              "Something felt wrong",
            ].map((label) => (
              <button
                key={label}
                aria-pressed={draft.reaction === label}
                onClick={() =>
                  setDraft((d) => ({
                    ...d,
                    reaction: d.reaction === label ? "" : label,
                  }))
                }
              >
                {label}
              </button>
            ))}
          </div>
          <label>
            How hard was the session?
            <select
              value={draft.effort}
              onChange={(e) =>
                setDraft((p) => ({ ...p, effort: e.target.value }))
              }
            >
              <option value="">Optional effort rating</option>
              {Array.from({ length: 10 }, (_, i) => (
                <option value={i + 1} key={i}>
                  {i + 1}
                  {i === 0
                    ? " · Very easy"
                    : i === 9
                      ? " · Maximum effort"
                      : ""}
                </option>
              ))}
            </select>
          </label>
          <label>
            Notes for your coach
            <textarea
              value={draft.notes}
              onChange={(e) =>
                setDraft((p) => ({ ...p, notes: e.target.value }))
              }
              placeholder="How did it feel? Anything to review?"
            />
          </label>
          <div className="row actions">
            {feedback}
            <button
              disabled={!!busy}
              onClick={() => {
                setReview(false);
                window.scrollTo(0, 0);
              }}
            >
              Keep training
            </button>
            <button className="primary" disabled={!!busy} onClick={finish}>
              <Save />
              {busy === "finish"
                ? "Finishing…"
                : remaining.length
                  ? "Finish with skipped exercises"
                  : "Save and finish"}
            </button>
          </div>
        </section>
      )}
      {!review && (
        <div className="trainingControls">
          {feedback}
          <MusicStrip />
          <div className="workoutDock">
            <div className={"restTimer"+(rest>0?" resting":"")}>
              <Clock />
              <div>
                <span>Rest timer</span>
                <b>
                  {Math.floor(rest / 60)}:{String(rest % 60).padStart(2, "0")}
                </b>
              </div>
              <select
                aria-label="Rest duration"
                value={draft.restDuration}
                onChange={(e) => {
                  const restDuration = Number(e.target.value);
                  setStorage("bbb_rest_duration", restDuration);
                  setDraft((p) => ({
                    ...p,
                    restDuration,
                    ...(!restDuration ? { restEnd: null, pausedRest: 0 } : {}),
                  }));
                }}
              >
                {[0, 30, 45, 60, 90, 120, 180].map((n) => (
                  <option value={n} key={n}>
                    {n}s
                  </option>
                ))}
              </select>
              <button
                disabled={!draft.restDuration}
                onClick={() => {
                  const active = draft.restEnd && rest > 0;
                  const clock = Date.now();
                  setNow(clock);
                  setDraft((p) => ({
                    ...p,
                    restEnd: active
                      ? null
                      : clock + (p.pausedRest || p.restDuration) * 1000,
                    pausedRest: active ? rest : 0,
                  }));
                }}
              >
                {draft.restEnd && rest > 0 ? "Pause" : "Start"}
              </button>
            </div>
            {focus>=0 && <button className="primary logNow" disabled={!!busy} onClick={()=>completeSet(focus)}>
              {busy?"Saving…":"Log set "+(focus+1)} <CheckCircle2/></button>}
            <div className="liveActions">
              <button
                hidden={focus<0 && draft.index===exercises.length-1}
                className={focus >= 0 ? "secondary" : "primary"}
                disabled={
                  !!busy || (focus < 0 && draft.index === exercises.length - 1)
                }
                onClick={() =>
                  draft.index === exercises.length - 1
                    ? setReview(true)
                    : nextExercise()
                }
              >
                {focus >= 0 ? "Skip for now" : "Next exercise"}
                <ChevronRight />
              </button>
              <button
                className={(focus<0 && draft.index===exercises.length-1?"primary":"secondary")+" finishWorkoutButton"}
                onClick={() => setReview(true)}
                disabled={!!busy || review}
              >
                {focus<0 && draft.index===exercises.length-1 ? "Review workout" : "Finish workout"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
export function WorkoutSummary({
  summary,
  onDone,
  onProgress,
}: {
  summary: any;
  onDone: () => void;
  onProgress: () => void;
}) {
  const [health, result] = useState("");
  useEffect(() => {
    const ok = () => result("Saved to Health"),
      fail = () => result("Could not save to Health");
    window.addEventListener("healthSaved", ok);
    window.addEventListener("healthFailed", fail);
    return () => {
      window.removeEventListener("healthSaved", ok);
      window.removeEventListener("healthFailed", fail);
    };
  }, []);
  return (
    <section className="panel workoutSummary">
      <div className="saveStamp" role="status">
        <CheckCircle2 size={18}/>{summary.sync_state==="saved"?"Saved":"Saved on device · upload pending"} · {summary.skipped.length || summary.sets<summary.planned?"Partial session":"Session recorded"}
      </div>
      <h2>{summary.title}</h2>
      <div className="resultValue">{summary.volume>0 ? summary.volume.toLocaleString("en-GB")+" kg" : summary.minutes+" min"}</div>
      <strong>{summary.volume>0?"Total volume":"Training time"}</strong>
      <div className="setOutcome">{summary.sets} of {summary.planned} sets logged
        <progress max={Math.max(1,summary.planned)} value={summary.sets}/></div>
      <div className="liftReview">{summary.breakdown.map((r:any,i:number)=><div key={i}><b>{r.name}</b><span>{r.details||r.status}</span></div>)}</div>
      <p>{summary.minutes} min {summary.effort ? " · Effort "+summary.effort+"/10":""}</p>
      <button className="primary wide" onClick={onProgress}>View progress</button>
      {summary.bests.length > 0 && (
        <div className="status">
          <b>New working-weight best</b>
          {summary.bests.map((b: string) => (
            <p key={b}>{b}</p>
          ))}
        </div>
      )}
      {summary.notes && <blockquote>{summary.notes}</blockquote>}
      <Results summary={summary} />
      {(window as any).webkit?.messageHandlers?.bootcamp &&
        !summary.watchManaged &&
        summary.sets > 0 &&
        summary.finish - summary.start <= 21600000 && (
          <button
            disabled={health === "Saved to Health"}
            onClick={() =>
              (window as any).webkit.messageHandlers.bootcamp.postMessage({
                workout: summary.workout,
                start: summary.start,
                finish: summary.finish,
              })
            }
          >
            {health || "Export to Apple Health"}
          </button>
        )}
      <WorkoutExport text={summary.exportText} />
      <div className="row actions">
        <button className="secondary" onClick={onDone}>
          Back to Today
        </button>

      </div>
    </section>
  );
}
