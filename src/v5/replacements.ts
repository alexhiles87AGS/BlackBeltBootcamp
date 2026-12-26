import type { Exercise, ProgrammeExercise, WorkoutLog } from "../types";
import { fits } from "./inventory";
import { lastPerformed, norm } from "./discovery";

const patterns: [string, RegExp][] = [
  ["Chest press", /\b(bench press|chest press|floor press|push ?ups?)\b/],
  ["Shoulder press", /\b(shoulder|overhead|military|arnold|viking) press\b/],
  ["Vertical pull", /\b(pull ?ups?|chin ?ups?|lat pull ?down)\b/],
  ["Row", /\brows?\b/],
  ["Split squat or lunge", /\b(split squat|lunges?)\b/],
  ["Squat", /\bsquats?\b/],
  ["Hip hinge", /\b(deadlifts?|rdl|good morning|hip hinge)\b/],
  ["Hip extension", /\b(hip thrust|glute bridge)\b/],
  ["Knee flexion", /\b(leg|hamstring) curls?\b/],
  ["Elbow flexion", /\bcurls?\b/],
  ["Elbow extension", /\b(push ?down|press ?down|triceps? extension|skull ?crushers?)\b/],
  ["Chest fly", /\b(fly|flyes|crossover|pec deck)\b/],
  ["Lateral raise", /\blateral raises?\b/],
  ["Calf raise", /\bcalf raises?\b/],
  ["Anti-rotation", /\bpallof\b/],
  ["Chop", /\b(wood ?chop|chop)\b/],
];
function family(e: Exercise) {
  const n = norm(e.name);
  if (/\b(jump|plyo|throw|swing|stretch|upright row|wrist|neck|burpee|hold|press to|squat to|clean|snatch|kipping|assisted|explosive|clap|handstand|warm up)\b/.test(n)) return;
  return patterns.find(([, pattern]) => pattern.test(n))?.[0];
}
const muscles: Record<string,string> = {
  pectorals: "chest", pecs: "chest", quadriceps: "quads",
  shoulders: "delts", deltoids: "delts", abdominals: "abs",
};
function target(e: Exercise) {
  const value = norm(e.target || "");
  return muscles[value] || value;
}
const levels = ["beginner","intermediate","advanced","expert"];
export function replacements(
  source: Exercise | undefined, pool: Exercise[], draft: ProgrammeExercise[],
  logs: WorkoutLog[], gear: string[], home: boolean,
) {
  if (!source) return [];
  const pattern = family(source), muscle = target(source);
  if (!pattern || !muscle) return [];
  const excluded = new Set(draft.map(x => x.exercise_id));
  excluded.add(source.duplicateOf || source.exercise_id);
  const dates = lastPerformed(logs);
  const level = (e: Exercise) => levels.indexOf(norm(e.difficulty || ""));
  const recent = (e: Exercise) => [e.exercise_id,...(e.previousIds||[])]
    .map(id => dates.get(id)||"").sort().pop() || "";
  return pool.filter(e =>
    !e.duplicateOf && !e.archived && !e.is_archived &&
    ![e.exercise_id,...(e.previousIds||[])].some(id=>excluded.has(id)) &&
    target(e) === muscle && family(e) === pattern &&
    level(e) <= Math.max(0,level(source)) &&
    (!home || fits(e,gear))
  ).map(e => ({exercise:e, pattern, last:recent(e), homeFit:fits(e,gear)}))
    .sort((a,b) => Number(b.homeFit)-Number(a.homeFit) ||
      a.last.localeCompare(b.last) || a.exercise.name.localeCompare(b.exercise.name))
    .slice(0,4);
}
