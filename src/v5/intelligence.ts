import type {
  CalendarEvent,
  Exercise,
  WorkoutLog,
  ProgrammeExercise,
} from "../types";
import { addDays, iso, startOfWeek, todayISO } from "../services/domain";
export type CheckIn = {
  day: string;
  energy: number;
  soreness: number;
  sleep: number;
};
export function readiness(c?: CheckIn, day = todayISO()) {
  if (
    !c ||
    c.day !== day ||
    ![c.energy, c.sleep, c.soreness].every((n) => [0, 1, 2].includes(n))
  )
    return "unknown";
  if (c.soreness === 2 || c.energy === 0 || c.sleep === 0) return "recover";
  return c.soreness || c.energy === 1 || c.sleep === 1 ? "steady" : "ready";
}
export const cues = {
  unknown: "Check in to tailor today’s targets.",
  recover: "Recovery day · consider rest or gentle mobility. Skip progression.",
  steady: "Keep it comfortable. Hold your usual load or do fewer sets.",
  ready: "Follow the plan. Only progress when technique feels solid.",
};
const positive = (s: unknown) =>
  /^\d+(\.\d+)?$/.test(String(s)) &&
  Number.isFinite(Number(s)) &&
  Number(s) > 0;
export function target(
  previous: WorkoutLog,
  plan: ProgrammeExercise | undefined,
  mode: ReturnType<typeof readiness>,
) {
  if (
    mode !== "ready" ||
    !previous?.completed ||
    !previous.sets?.length ||
    previous.rpe >= 8 ||
    previous.sync_state === "failed"
  )
    return null;
  const all = previous.sets,
    first = all[0];
  if (
    !all.every(
      (r) =>
        r.completed &&
        positive(r.weight) &&
        positive(r.reps) &&
        Number.isInteger(+r.reps) &&
        +r.weight === +first.weight &&
        +r.reps === +first.reps,
    )
  )
    return null;
  const reps = +first.reps,
    weight = +first.weight;
  if (
    reps < 5 ||
    reps > 15 ||
    weight > 500 ||
    (plan?.planned_sets && plan.planned_sets !== all.length)
  )
    return null;
  if (plan?.planned_weight?.trim() && Number(plan.planned_weight) !== weight)
    return null;
  const range = plan?.planned_reps?.trim().match(/^(\d+)\s*[-–]\s*(\d+)$/);
  if (plan?.planned_reps?.trim() && !range) return null;
  if (
    range &&
    (+range[1] < 5 || +range[2] > 15 || reps < +range[1] || reps > +range[2])
  )
    return null;
  const ceiling = range ? Math.min(+range[2], 15) : 12;
  if (reps < ceiling) return { weight, reps: reps + 1 };
  // Only propose a small increment when no coach weight was specified.
  if (plan?.planned_weight?.trim() || weight < 20 || reps > ceiling)
    return null;
  return {
    weight: weight + (weight >= 50 ? 1 : 0.5),
    reps: range ? +range[1] : Math.max(5, reps - 2),
  };
}
export function movement(name: string) {
  return name
    .toLowerCase()
    .match(
      /pulldown|pull down|pull[ -]?up|chin[ -]?up|row\b|squat|lunge|deadlift|hinge|hip thrust|leg curl|leg extension|calf raise|curl|pushdown|pressdown|fly|flies|chest press|bench press|overhead press|shoulder press|lateral raise|push[ -]?up|plank|crunch|wood ?chop/,
    )?.[0]
    .replace(/[ -]/g, "")
    .replace(/^chestpress$/, "benchpress")
    .replace(/^overheadpress$/, "shoulderpress")
    .replace(/^pressdown$/, "pushdown");
}
export const zones = [
  "Chest",
  "Back",
  "Shoulders",
  "Arms",
  "Core",
  "Quads",
  "Glutes",
  "Hamstrings",
  "Calves",
];
const zonePatterns = [
  /chest|pec|bench press|push.up/,
  /back|lats?|rhomboid|traps|row\b|pull.down/,
  /delt|shoulder/,
  /biceps?|triceps?|forearm|brachial/,
  /abs\b|abdom|core|oblique|plank/,
  /quad|squat/,
  /glute|hip thrust/,
  /hamstring|leg curl/,
  /calf|calves/,
];
export function report(
  events: CalendarEvent[],
  logs: WorkoutLog[],
  catalogue: Exercise[],
  anchor = todayISO(),
  today = todayISO(),
) {
  const start = iso(startOfWeek(anchor)),
    end = iso(addDays(start, 6)),
    until = end < today ? end : today;
  const inWeek = (d: string) => d >= start && d <= end;
  const sessions = events.filter((e) => inWeek(e.date)),
    done = sessions.filter((e) => e.status === "completed" && e.date <= until);
  const days = new Set(done.map((e) => e.date)).size;
  const disciplines: Record<string, number> = {
    Combat: 0,
    Strength: 0,
    Conditioning: 0,
    Mobility: 0,
  };
  for (const e of done) {
    const n = (
      e.type +
      " " +
      (e.class_name || "") +
      " " +
      e.title
    ).toLowerCase();
    disciplines[
      /bjj|jiu.jitsu|mma|boxing|wrestl|fma|muay|sparring|martial|judo|karate|grappl/.test(
        n,
      )
        ? "Combat"
        : /mobility|stretch|physio|recovery|yoga/.test(n)
          ? "Mobility"
          : /cardio|conditioning|interval|running|sprint|bag round/.test(n)
            ? "Conditioning"
            : "Strength"
    ]++;
  }
  const seen = new Map<string, Exercise>();
  for (const e of catalogue.filter((e) => !e.duplicateOf))
    for (const id of [e.exercise_id, ...(e.previousIds || [])]) seen.set(id, e);
  const last = new Map<string, string>(),
    best = new Map<string, number>(),
    wins: string[] = [];
  let sets = 0;
  for (const l of [...logs]
    .filter((l) => l.date <= until && l.sync_state !== "failed")
    .sort((a, b) => a.date.localeCompare(b.date))) {
    const rows = (l.sets || []).filter((s) => s.completed);
    if (!rows.length && !l.completed) continue;
    const e = seen.get(l.exercise_id),
      id = e?.exercise_id || l.exercise_id || l.exercise_name;
    const name = e?.name || l.exercise_name;
    const group = [e?.target, e?.body_part, name].find(
      (s) => s && zonePatterns.some((p) => p.test(s.toLowerCase())),
    );
    if (group)
      last.set(
        zones[zonePatterns.findIndex((p) => p.test(group.toLowerCase()))],
        l.date,
      );
    if (inWeek(l.date)) sets += rows.length;
    const prior = new Map<string, number>();
    for (const row of rows) {
      const w = Number(row.weight || 0),
        r = Number(row.reps);
      if (!Number.isFinite(w) || w < 0) continue;
      if (w > 0) prior.set(id, Math.max(w, prior.get(id) || 0));
      if (Number.isInteger(r) && r > 0)
        prior.set(id + "@" + w, Math.max(r, prior.get(id + "@" + w) || 0));
    }
    for (const [key, value] of prior) {
      const old = best.get(key);
      if (old && value > old && inWeek(l.date))
        wins.unshift(
          name +
            " · " +
            old +
            " → " +
            value +
            (key === id
              ? " kg"
              : " reps" +
                (key.endsWith("@0")
                  ? ""
                  : " at " + key.split("@").pop() + " kg")),
        );
      best.set(key, Math.max(value, old || 0));
    }
  }
  return {
    start,
    end,
    until,
    days,
    done: done.length,
    total: sessions.length,
    sets,
    disciplines,
    wins,
    zones: zones.map((label) => ({
      label,
      age: last.has(label)
        ? Math.round(
            (Date.parse(until) - Date.parse(last.get(label))) / 86400000,
          )
        : null,
    })),
  };
}
