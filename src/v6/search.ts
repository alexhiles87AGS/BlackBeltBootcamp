import Fuse from "fuse.js";
import type { Exercise } from "../types";
import { toolsFor, label } from "../v5/inventory";

const groups: Record<string, RegExp> = {
  Chest: /chest|pectoral/,
  Back: /back|latissim|lats|traps|rhomboids|spine/,
  Quads: /quad|upper legs/,
  Shoulders: /shoulder|delt|rotator cuff/,
  Arms: /arm|bicep|tricep|brachioradialis/,
  Core: /abs|abdominal|core|oblique/,
  Glutes: /glute/,
  Hamstrings: /hamstring/,
  Calves: /calf|calves|ankle|tibialis/,
  Hips: /hip|thigh|abduct|adduct/,
  Cardio: /cardio/,
  Other: /.*/,
};
export const parts = Object.keys(groups);
export const primary = (e: Exercise) =>
  parts.find((k) =>
    groups[k].test((e.target || e.body_part || "").toLowerCase()),
  )!;
export const styles = ["All", "Calisthenics", "Yoga", "Stretching", "Mobility"];
export function inStyle(e: Exercise, style: string) {
  const name = (e.name + " " + (e.category || ""))
    .toLowerCase()
    .replace(/[-_]/g, " ");
  if (style === "Yoga")
    return (
      !/kettlebell|dumbbell|barbell|wall squat/.test(name) &&
      /\bpose\b|yoga|asana|downward dog|sun salutation/.test(name)
    );
  if (style === "Stretching") return /stretch|flexibility/.test(name);
  if (style === "Mobility")
    return (
      /mobility|mobilis|mobiliz|arm circles?|hip circles?|leg swings?|joint rotation|cat cow|foam roll|windmill|thoracic rotation/.test(
        name,
      ) || !!e.goals?.includes("Mobility")
    );
  if (style === "Calisthenics")
    return (
      /calisthenic/.test(name) ||
      (/body ?weight|pull up bar|dip station/i.test(
        e.equipment || "body weight",
      ) &&
        /push ?up|pull ?up|chin ?up|\bdips?\b|muscle up|plank|air squat|handstand|pistol squat|hanging leg|l sit|front lever|burpee|mountain climber|sit ?up|body ?weight squat|inverted row|hollow hold|dragon flag|human flag/.test(
          name,
        ))
    );
  return true;
}
export function timed(e: Exercise) {
  return (
    /plank|hold|hang$|carry|march/i.test(e.name) ||
    inStyle(e, "Yoga") ||
    inStyle(e, "Stretching")
  );
}
export const planDefaults = (e: Exercise) => ({
  exercise_id: e.exercise_id,
  name: e.name,
  planned_sets: timed(e) ? 1 : 3,
  planned_reps: timed(e)
    ? "20 sec"
    : e.category === "conditioning"
      ? ""
      : "8-12",
  planned_weight: "",
  notes: timed(e) ? "" : "Rest 60 s",
});
const clean = (s: string) =>
  s
    .toLowerCase()
    .replace(/\b(?:underhand|supine grip)\b/g, "supinated")
    .replace(/\b(?:one|single)[ -]arm\b/g, "single arm")
    .replace(/\bdbs?\b/g, "dumbbell")
    .replace(/\bbb\b/g, "barbell")
    .replace(/\brdls?\b/g, "romanian deadlift")
    .replace(/\bbodyweight\b/g, "body weight")
    .replace(/\b(push|pull|chin)[ -]?ups?\b/g, "$1up")
    .replace(
      /\b(squat|lunge|curl|press|row|deadlift|dumbbell|barbell|cable|plank|raise|stretch)(?:es|s)\b/g,
      "$1",
    )
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const priority = [
  "0054",
  "0064",
  "0240",
  "0279",
  "0056",
  "0250",
  "0055",
  "0063",
  "0042",
  "0037",
  "1635",
  "0038",
  "0144",
  "0783",
  "0737",
  "0998",
  "1411",
  "0256",
  "0057",
  "0015",
  "0016",
  "0004",
];
const cache = new WeakMap<Exercise, ReturnType<typeof record>>();
function record(e: Exercise) {
  const n = clean(e.name),
    aliases = (e.aliases || []).map(clean),
    i = priority.indexOf(e.exercise_id);
  const meta = clean(
    [
      primary(e),
      e.exercise_id,
      e.target,
      e.body_part,
      e.equipment,
      ...(e.secondary_muscles || []),
      ...(e.goals || []),
      ...toolsFor(e).flatMap((k) => [k, label(k)]),
    ].join(" "),
  );
  return {
    e,
    n,
    aliases,
    all: [n, ...aliases, meta].join(" "),
    i: i < 0 ? 100 : i,
  };
}
export function search(rows: Exercise[], query: string) {
  const q = clean(query),
    terms = q.split(" ");
  if (!q) return { rows, correction: "" };
  const docs = rows.map((e) => {
    if (!cache.has(e)) cache.set(e, record(e));
    return cache.get(e)!;
  });
  let corrected = false;
  const queryWords = terms.map((t) => {
    if (t.length < 4 || docs.some((d) => d.n.split(" ").includes(t))) return t;
    if (docs.some((d) => d.all.includes(t)) && !/(.)\1$/.test(t)) return t;
    const words = [...new Set(docs.flatMap((d) => d.n.split(" ")))];
    const hit = new Fuse(words, { threshold: 0.43, ignoreLocation: true })
      .search(t, { limit: 12 })
      .map((r) => r.item)
      .find(
        (x) =>
          Math.abs(x.length - t.length) <= 1 &&
          ([...t].some(
            (_, i) =>
              t.slice(0, i) + t.slice(i + 1) === x ||
              t.slice(0, i) + x[i] + t.slice(i + 1) === x ||
              (i && t.slice(0, i - 1) + t[i] + t[i - 1] + t.slice(i + 1) === x),
          ) ||
            [...x].some((_, i) => x.slice(0, i) + x.slice(i + 1) === t)),
      );
    if (hit) corrected = true;
    return hit || t;
  });
  const phrase = queryWords.join(" ");
  const rank = (d: ReturnType<typeof record>) =>
    d.n === phrase
      ? 0
      : d.aliases.includes(phrase)
        ? 1
        : d.n.includes(phrase)
          ? 2
          : queryWords.every((t) => d.n.includes(t))
            ? 3
            : 4;
  const hits = docs.filter((d) => queryWords.every((t) => d.all.includes(t)));
  hits.sort(
    (a, b) =>
      rank(a) - rank(b) ||
      a.i - b.i ||
      a.n.length - b.n.length ||
      a.n.localeCompare(b.n),
  );
  return { rows: hits.map((d) => d.e), correction: corrected ? phrase : "" };
}
export function questionTerms(q: string) {
  return q
    .toLowerCase()
    .replace(
      /\b(what|can|could|please|show|give|find|the|my|last|time|did|i|do|me|how|for|use|lift|instead|swap|with|does|work|muscles|are|this|exercise|exercises|using|at|home|gym|all|some|in|only|variations|a|of|on|to|options)\b/g,
      " ",
    )
    .replace(/\s+/g, " ")
    .trim();
}
