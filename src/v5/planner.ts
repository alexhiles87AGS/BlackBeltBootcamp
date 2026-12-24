import type { Exercise, ProgrammeExercise } from "../types";
const muscles: Record<string, string> = {
  chest: "chest|pectorals?|pecs?",
  back: "back|lats?|rhomboids?|traps?",
  shoulders: "shoulders?|delts?|deltoids?",
  biceps: "biceps?",
  triceps: "triceps?",
  legs: "legs?|quads?|quadriceps|glutes?|hamstrings?|calves|adductors?|abductors?",
  core: "core|abs|abdominals?|obliques?",
  forearms: "forearms?",
  glutes: "glutes?",
  quads: "quads?|quadriceps",
  hamstrings: "hamstrings?",
  calves: "calves",
  lats: "lats?",
  cardio: "cardio|cardiovascular",
};
const kitWords: Record<string, string> = {
  "smith machine": "smith(?: machine)?",
  dumbbell: "dumbbells?|dumb bells?|dbs?",
  barbell: "barbells?",
  cable: "cables?",
  bench: "bench(?:es)?",
  "body weight": "body ?weight|no equipment",
  kettlebell: "kettlebells?",
  plate: "plates?",
  "resistance band": "(?:resistance )?bands?",
  rack: "racks?",
};
const has = (s: string, words: string) =>
  new RegExp("\\b(?:" + words + ")\\b", "i").test(s);
const clean = (s = "") =>
  s.toLowerCase().replace(/[-_]/g, " ").replace(/\s+/g, " ").trim();
function requirements(e: Exercise) {
  const gear = clean(e.equipment || "body weight");
  const name = clean(e.name);
  const tools = new Set([gear]);
  for (const [tool, terms] of Object.entries(kitWords))
    if (has(name, terms) && tool !== "body weight") tools.add(tool);
  if (
    /(?:chest press in smith|chest press|hammer press|flys|incline|decline|flat|bench|seated|lying)/.test(
      name,
    ) &&
    ["barbell", "smith machine", "dumbbell"].includes(gear)
  )
    tools.add("bench");
  if (
    /(incline|decline|flat).*(press|fly)|(press|fly).*(incline|decline|flat)/.test(
      name,
    ) &&
    gear !== "body weight"
  )
    tools.add("bench");
  if (/(decline|incline) push/.test(name)) tools.add("bench");
  if (
    /ball|bosu|trx|sled|pull up|chin up|dip station|parallel bars|ab wheel|foam roll|box jump|battle rope|jump rope|step platform/.test(
      name,
    ) &&
    gear === "body weight"
  )
    tools.add("special equipment");
  return [...tools];
}
export function candidates(
  brief: string,
  exercises: Exercise[],
  inventory: string[],
) {
  const q = clean(brief),
    available = new Set(inventory.map(clean));
  const negative = Array.from(
    q.matchAll(
      /\b(?:no(?! equipment)|without|exclude|avoid|except|don't use|do not use)\s+([^,.;]+?)(?=\b(?:using|with|for|but|focus|target|include)\b|[,.;]|$)/g,
    ),
    (m) => m[1],
  ).join(" ");
  const positive = negative
    ? q
        .split(" ")
        .filter((w) => !negative.split(" ").includes(w))
        .join(" ")
    : q;
  const exclude = Object.keys(kitWords).filter((k) =>
    has(negative, kitWords[k]),
  );
  const requested = Object.keys(kitWords).filter(
    (k) => has(positive, kitWords[k]) && !["bench", "rack"].includes(k),
  );
  const only =
    /\bonly\b|no equipment|body ?weight|just (?:a |my )?\w+|using (?:my )?(?:dumbbell|barbell|cable|smith)/.test(
      positive,
    );
  let targets = Object.keys(muscles).filter((k) => has(positive, muscles[k]));
  if (
    targets.includes("legs") &&
    targets.some((k) =>
      ["quads", "calves", "hamstrings", "glutes"].includes(k),
    ) &&
    !has(positive, "legs?")
  )
    targets = targets.filter((k) => k !== "legs");
  if (targets.includes("lats") && !has(positive, "back"))
    targets = targets.filter((k) => k !== "back");
  if (has(positive, "arms?")) targets.push("biceps", "triceps");
  if (!targets.length) {
    if (has(q, "push")) targets = ["chest", "shoulders", "triceps"];
    else if (has(q, "pull")) targets = ["back", "biceps"];
    else if (has(q, "upper body"))
      targets = ["chest", "back", "shoulders", "biceps", "triceps"];
    else if (has(q, "lower body")) targets = ["legs"];
    else if (
      has(
        q,
        "full body|whole body|strength|muscle|workout|conditioning|session|training",
      )
    )
      targets = ["legs", "chest", "back", "core", "shoulders"];
  }
  targets = [...new Set(targets)];
  const minutes = Number(q.match(/(\d+)\s*(?:min|minute)/)?.[1] || 0);
  const count = Math.min(
    8,
    Math.max(
      1,
      Number(q.match(/(\d+)\s*(?:exercises?|movements?)/)?.[1] || 0) ||
        (minutes ? Math.round(minutes / 8) : 5),
    ),
  );
  const terms = positive
    .split(/\W+/)
    .filter(
      (w) =>
        w.length > 3 &&
        ![
          "home",
          "workout",
          "build",
          "using",
          "equipment",
          "minutes",
          "training",
          "with",
          "only",
        ].includes(w),
    );
  const excludedMoves = [
    "incline",
    "decline",
    "overhead",
    "jump",
    "press",
    "squat",
    "lunge",
    "fly",
    "push up",
    "deadlift",
    "row",
    "curl",
  ].filter((m) => negative.includes(m));
  const groups = targets.map((t) => ({
    t,
    rows: [] as { e: Exercise; score: number; pattern: string }[],
  }));
  const seen = new Set<string>();
  for (const e of exercises) {
    if (e.archived || e.is_archived || !e.exercise_id) continue;
    const name = clean(e.name),
      gear = clean(e.equipment || "body weight");
    if (
      requirements(e).some((k) => !available.has(k) || exclude.includes(k)) ||
      (only && requested.length && !requested.includes(gear))
    )
      continue;
    if (
      /jump lunges|jump squat|opener|chair|wall|bridge chest|glute bridge chest|cobra|balance|yoga|asana|\(bench\)|alternate arm|goddess|standing split|hanging|suspension|towel|box |machine assisted|plank to push/.test(
        name,
      )
    )
      continue;
    if (
      (q.includes("upper chest") && name.includes("decline")) ||
      (q.includes("lower chest") && name.includes("incline"))
    )
      continue;
    if (
      excludedMoves.some((m) => name.includes(m)) ||
      /stretch|assisted|plyometric|clap |behind neck|one arm push|handstand|muscle up/.test(
        name,
      )
    )
      continue;
    const group = groups.find((g) =>
      has(clean(e.target || e.body_part), muscles[g.t]),
    );
    if (!group) continue;
    if (
      group.t === "back" &&
      !/row|pulldown|pull down|pull over|pullover|deadlift|reverse fly|shrug|face pull/.test(
        name,
      )
    )
      continue;
    if (
      group.t === "chest" &&
      !/press|push ?ups?|fly|flies|crossover|cross over/.test(name)
    )
      continue;
    if (
      group.t === "chest" &&
      /svend|cardio|close grip|hammer curl|wide dumbbell push|kneeling push|pike push|narrow|diamond|wide grip/.test(
        name,
      )
    )
      continue;
    if (
      group.t === "legs" &&
      !/squat|lunge|deadlift|hip thrust|calf raise|glute bridge|step up|leg curl/.test(
        name,
      )
    )
      continue;
    if (
      group.t === "core" &&
      !/crunch|plank|sit up|dead bug|russian twist|leg raise|woodchop/.test(
        name,
      )
    )
      continue;
    const pattern = name.includes("incline")
      ? "incline"
      : name.includes("decline")
        ? "decline"
        : name.match(
            /fly|cross ?over|push ?up|press|row|curl|squat|lunge|extension|plank|deadlift|raise|crunch/,
          )?.[0] || name;
    const sig = name
      .replace(/[()]/g, "")
      .split(" ")
      .filter((w) => w !== "flat" && w !== "")
      .sort()
      .join(" ");
    if (seen.has(sig)) continue;
    seen.add(sig);
    const score =
      (/^(barbell bench press flat|dumbbell bench press|barbell squat|goblet squat|push ups|dumbbell row|barbell bent over row|plank|dead bug)$/.test(
        name,
      )
        ? 5
        : 0) +
      (/fly|crossover|chest press in smith|lunge|deadlift|incline bench press/.test(
        name,
      )
        ? 2
        : 0) +
      terms.filter((w) => !targets.includes(w) && name.includes(w)).length * 3 +
      (requested.includes(gear) ? 5 : 0) +
      (has(q, "upper chest") && name.includes("incline") ? 9 : 0) +
      (has(q, "lower chest") && name.includes("decline") ? 9 : 0) +
      (name.includes("bench press") ? 1 : 0) -
      name.length / 25;
    group.rows.push({ e, score, pattern });
  }
  const pool: Exercise[] = [];
  for (const g of groups) {
    const patterns = new Set<string>();
    const sorted = g.rows.sort((a, b) => b.score - a.score);
    const unique = sorted.filter((r) => {
      if (patterns.has(r.pattern)) return false;
      patterns.add(r.pattern);
      return true;
    });
    g.rows = [...unique, ...sorted.filter((r) => !unique.includes(r))];
  }
  for (let i = 0; i < 16; i++)
    for (const g of groups)
      if (g.rows[i] && pool.length < 16) pool.push(g.rows[i].e);
  const sets = Math.min(
    5,
    Math.max(
      1,
      Number(q.match(/(\d+)\s*(?:sets?|x\s*\d)/)?.[1]) ||
        (minutes && minutes <= 25 ? 2 : 3),
    ),
  );
  const reps = q.match(/(\d{1,2})\s*reps?\b|\d+\s*x\s*(\d{1,2})\b/);
  const prescription = reps
    ? String(Math.min(30, Math.max(1, Number(reps[1] || reps[2]))))
    : "8-12";
  const title = targets.join(" & ").replace(/\b\w/g, (c) => c.toUpperCase());
  return {
    pool,
    count,
    sets,
    prescription,
    title,
    missing: groups.filter((g) => !g.rows.length).map((g) => g.t),
    targets,
  };
}
export function selectDraft(
  plan: ReturnType<typeof candidates>,
  order: number[],
): ProgrammeExercise[] {
  const { pool, count, sets, prescription, targets } = plan;
  const indices = [...new Set([...order, ...pool.map((_, i) => i)])].filter(
    (i) => Number.isInteger(i) && !!pool[i],
  );
  const chosen: number[] = [];
  for (const t of targets) {
    const n = indices.find(
      (i) =>
        has(clean(pool[i].target || pool[i].body_part), muscles[t]) &&
        !chosen.includes(i),
    );
    if (n !== undefined) chosen.push(n);
  }
  const ordered = [...new Set([...chosen, ...indices])];
  const patterns = new Set<string>();
  const diverse = ordered.filter((i) => {
    const name = clean(pool[i].name);
    const key = name.match(
      /fly|flies|cross ?over|push ?up|press|row|curl|squat|lunge|extension|plank|deadlift|raise|crunch/,
    )?.[0];
    const sig = key
      ? pool[i].target +
        " " +
        key +
        " " +
        (name.match(/incline|decline/)?.[0] || "")
      : name;
    if (patterns.has(sig) && !chosen.includes(i)) return false;
    patterns.add(sig);
    return true;
  });
  return [...new Set([...diverse, ...ordered])]
    .slice(0, count)
    .map((i) => ({
      exercise_id: pool[i].exercise_id,
      name: pool[i].name,
      planned_sets: sets,
      planned_reps: /plank|hold|cardio/i.test(pool[i].name) ? "" : prescription,
      planned_weight: "",
    }));
}
