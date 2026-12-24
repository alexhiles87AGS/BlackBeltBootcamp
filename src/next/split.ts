import type { Exercise } from "../types";
export const days = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];
export function dates(start: string, selected: string[], weeks: number) {
  const anchor = new Date(start + "T12:00:00Z");
  return Array.from({ length: 7 * weeks }, (_, i) => {
    const d = new Date(anchor.getTime() + i * 86400000);
    return {
      date: d.toISOString().slice(0, 10),
      day: days[(d.getUTCDay() + 6) % 7],
    };
  }).filter((d) => selected.includes(d.day));
}
const patterns = {
  squat: /squat|lunge|leg press|step up/,
  hinge: /deadlift|hip thrust|glute bridge|leg curl/,
  push: /chest press|bench press|push up|floor press/,
  pull: /pulldown|pull down|pull up|chin up|\brow\b/,
  shoulders: /shoulder press|overhead press|lateral raise/,
  brace: /plank|dead bug|bird dog|pallof/,
  calves: /calf raise/,
};
type Pattern = keyof typeof patterns;
export function split(
  pool: Exercise[],
  n: number,
  brief: string,
  preferred: string[][] = [],
) {
  const used = new Set<string>();
  const words = brief
    .toLowerCase()
    .split(/\W+/)
    .filter((w) => w.length > 3);
  const rank = (e: Exercise) =>
    words.filter((w) =>
      (e.name + " " + e.target + " " + e.equipment).toLowerCase().includes(w),
    ).length;
  const list = pool.filter(
    (e) =>
      !e.is_archived &&
      !e.archived &&
      !e.duplicateOf &&
      !/jump|explosive|behind neck|plyo|kipping/i.test(e.name),
  );
  const matches = (e: Exercise, p: Pattern) =>
    patterns[p].test(e.name.toLowerCase().replace(/-/g, " "));
  return Array.from({ length: n }, (_, i) => {
    const upper = n >= 4 && i % 2 === 0,
      lower = n >= 4 && !upper;
    const slots: Pattern[] = upper
      ? ["push", "pull", "shoulders", "brace"]
      : lower
        ? ["squat", "hinge", "calves", "brace"]
        : i % 2
          ? ["hinge", "pull", "push", "squat", "shoulders"]
          : ["squat", "push", "pull", "hinge", "brace"];
    const moves: string[] = [],
      missing: string[] = [];
    const score = (e: Exercise) =>
      rank(e) * 5 +
      (preferred[i]?.includes(e.exercise_id) ? 3 : 0) -
      (used.has(e.exercise_id) ? 8 : 0) -
      e.name.length / 100;
    for (const p of slots) {
      const best = list
        .filter((e) => matches(e, p) && !moves.includes(e.exercise_id))
        .sort((a, b) => score(b) - score(a))[0];
      if (!best) {
        missing.push(p);
        continue;
      }
      moves.push(best.exercise_id);
      used.add(best.exercise_id);
    }
    return {
      moves,
      missing,
      focus: upper ? "Upper" : lower ? "Lower" : "Full body",
    };
  });
}
export const prescription = (e: Exercise) => ({
  exercise_id: e.exercise_id,
  name: e.name,
  planned_sets: 2,
  planned_reps: /plank|hold/i.test(e.name) ? "" : "8-12",
});
