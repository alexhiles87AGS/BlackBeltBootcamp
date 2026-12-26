import type { Exercise } from "../types";
import { instructionsFor, norm, goals } from "./discovery";
import { homeKit } from "./inventory";

export const mediaBucket = "exercise-library-private";
const specialist = new Set([
  "box",
  "kettlebell",
  "ski ergometer",
  "agility ladder",
  "foam roller",
  "special equipment",
  "ab wheel",
  "exercise ball",
  "machine",
  "suspension trainer",
  "trap bar",
  "gymnastic rings",
]);
const fileKey = /^v1\/[a-z0-9_-]{1,96}\.mp4$/;
export const validFile = (key: unknown): key is string =>
  typeof key === "string" && fileKey.test(key);

// A release is read only after authentication. Never put signed URLs or
// supplier content into the shared catalogue cache, database writes or logs.
export type Entry = {
  id: string;
  name: string;
  file: string;
  instructions: string[];
  tips: string[];
  description: string;
  primary?: string;
  secondary?: string[];
  requires?: string[];
  added?: string;
  add?: {
    target: string;
    body: string;
    tools: string[];
    category: string;
    review?: string;
  };
};
export function parseRelease(data: any): Entry[] {
  if (
    data?.version !== 1 ||
    !Array.isArray(data.entries) ||
    data.entries.length > 5000
  )
    throw new Error("Unsupported catalogue");
  const ids = new Set<string>();
  const text = (s: unknown) =>
    typeof s === "string" && s.trim().length > 0 && s.length <= 1500;
  return data.entries.map((raw: Entry) => {
    if (
      !raw ||
      typeof raw.id !== "string" ||
      !/^[a-z0-9-]{1,120}$/.test(raw.id) ||
      ids.has(raw.id) ||
      !text(raw.name) ||
      !validFile(raw.file) ||
      !text(raw.description) ||
      (raw.primary !== undefined && !text(raw.primary)) ||
      (raw.secondary !== undefined && (!Array.isArray(raw.secondary) ||
        raw.secondary.length > 8 || !raw.secondary.every(text))) ||
      (raw.requires !== undefined && (!Array.isArray(raw.requires) ||
        !raw.requires.length || !raw.requires.every(k => homeKit.includes(k)))) ||
      (raw.added !== undefined && (typeof raw.added !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(raw.added))) ||
      !Array.isArray(raw.instructions) ||
      !raw.instructions.length ||
      !raw.instructions.every(text) ||
      !Array.isArray(raw.tips) ||
      !raw.tips.every(text)
    )
      throw new Error("Invalid catalogue entry");
    ids.add(raw.id);
    const a = raw.add;
    if (
      a &&
      (!raw.id.startsWith("ea-") ||
        !text(a.target) ||
        !text(a.body) ||
        !text(a.category) ||
        !Array.isArray(a.tools) ||
        !a.tools.length ||
        (a.review !== undefined && !text(a.review)) ||
        !a.tools.every(
          (k) =>
            k === "barbell" ||
            homeKit.includes(k) ||
            (!!a.review && specialist.has(k)),
        ))
    )
      throw new Error("Invalid addition");
    return raw;
  });
}

export function overlay(rows: Exercise[], entries: Entry[]) {
  if (!entries.length) return rows;
  const byId = new Map(rows.map((x) => [x.exercise_id, x]));
  const names = new Set(
    rows.flatMap((e) => [e.name, ...(e.aliases || [])]).map(norm),
  );
  for (const item of entries) {
    const a = item.add;
    let e = byId.get(item.id);
    if (a) {
      if (e || names.has(norm(item.name))) continue;
      e = {
        exercise_id: item.id,
        name: item.name,
        created_at: item.added,
        target: a.target,
        body_part: a.body,
        equipment: a.tools[0],
        requiredTools: a.tools,
        checkedKit: !a.review,
        category: a.category,
        goals: goals(item.name),
        setupReview: a.review,
        location: a.review ? "Gym" : "Home",
      };
      names.add(norm(item.name));
    }
    if (!e || e.duplicateOf || norm(item.name) !== norm(e.name)) continue;
    for (const id of [e.exercise_id, ...(e.previousIds || [])]) {
      const record = id === item.id ? e : byId.get(id);
      if (!record || (id !== item.id && record.duplicateOf !== item.id))
        continue;
      byId.set(id, {
        ...record,
        video_url: "private-demo:" + item.file,
        video_path: null,
        thumbnail_url: null,
        has_video: true,
        description: item.description,
        target: item.primary || record.target,
        requiredTools: item.requires || record.requiredTools,
        secondary_muscles: [...new Set(item.secondary || record.secondary_muscles || [])]
          .filter(m => m !== (item.primary || record.target)),
        source_label: "Exercise Animatic",
        instructions: instructionsFor(item.instructions),
        coachingTips: instructionsFor(item.tips),
      });
    }
  }
  return [...byId.values()];
}
