import type { Exercise, WorkoutLog } from "../types";
import { variants, toolsFor, fits, label, atStation } from "./inventory";
import additions from "../data/home-library.json";
import aliases from "../data/exercise-aliases.json";

export async function readCatalogue(client: any, active: () => boolean) {
  const all: Exercise[] = [];
  // Never replace the cached list with a partial response.
  while (active()) {
    const start = all.length;
    const { data, count, error } = await client
      .from("exercises")
      .select("*", { count: "exact" })
      .eq("is_archived", false)
      .order("name")
      .order("id")
      .range(start, start + 499);
    if (error || !data)
      return { data: null, error: error || new Error("Catalogue unavailable") };
    if (
      (data.length && start && data[0].exercise_id === all[0].exercise_id) ||
      (!data.length && count > start)
    )
      return { data: null, error: new Error("Incomplete catalogue") };
    all.push(...data);
    if (count != null ? all.length >= count : data.length < 500) break;
  }
  return { data: active() ? all : null, error: null };
}
const renames: Record<string, string> = {
  "0042": "Barbell bench press",
  "0046": "Dumbbell bench press",
  "0047": "Decline dumbbell bench press",
  "0048": "Incline dumbbell bench press",
  "0043": "Incline barbell bench press",
  "0013": "Close-grip barbell bench press",
  "0241": "Mini band squat – band above knees",
  "0061": "Straight leg cable glute kickback",
  "0154": "Close grip EZ bar curl",
  "0155": "Shoulder width EZ bar curl",
  "1561": "Single leg deadlift to upright row – opposite hand",
  "1621": "Single leg deadlift to upright row – same side",
  "0020": "Single arm landmine press – facing anchor",
  "0298": "Single arm landmine press – side on",
  "0003": "Captain’s chair straight leg raise",
  "1431": "Captain’s chair bent knee raise",
  "0359": "Plank up down – no push up",
  "0361": "Plank up down with push up",
  "0253": "Bent knee donkey kick",
  "0545": "Side lying straight leg raise",
  "1126": "Clamshell with leg extension",
  "0039": "Seated dumbbell rear delt fly",
  "0198": "Standing bent over dumbbell rear delt fly",
  "1345": "Seated Arnold press",
  "0087": "Seated dumbbell Arnold press",
  "1257": "Mini band squat – band above knees",
  "0277": "Long resistance band squat – band under feet",
  "0157": "Seated machine row – foot support",
  "1408": "Chest supported machine row",
  "0257": "Dumbbell shoulder press – seated or standing",
  "1635": "Standing dumbbell shoulder press",
  "0012": "High to low cable wood chop",
  "1130": "Supine Pilates frog",
  "0798": "Kneeling frog pose",
  "0179": "Bench triceps dip",
  "1172": "Seated floor or chair dip",
  "0267": "Dumbbell or kettlebell swing",
  "0261": "Dumbbell goblet squat",
  "1017": "Bodyweight good morning",
  "0192": "Barbell good morning",
  "1372": "Kettlebell goblet squat",
  "0691": "Wall plank – hands on wall",
  "1198": "Wall plank – feet on wall",
  "0477": "Incline sit-up – hands behind head",
  "0481": "Incline sit-up – arms crossed",
  "0206": "Landmine T-bar row – handle",
  "0041": "Landmine T-bar row – sleeve grip",
  "0572": "Shadow skipping – no rope",
  "0814": "Seated piriformis stretch",
  "1142": "Supine piriformis stretch",
  "0802": "Seated piriformis forward fold",
  "0813": "Lying figure four stretch",
  "0095": "Single arm cable lateral raise",
  "0002": "Kneeling cable rope crunch",
  "0037": "Wide grip overhand lat pulldown",
  "0085": "Cable triceps pushdown – rope",
  "0025": "Cable triceps pushdown – straight bar",
  "1420": "Dumbbell suitcase carry",
  "home-v5-viking-press": "Viking press · landmine",
  "home-v5-pec-deck": "Multi gym pec deck",
};
const specific: Record<string, string[]> = {
  "0061": ["cable", "ankle cuff"],
  "0154": ["EZ bar"],
  "0155": ["EZ bar"],
  "0014": ["dumbbell", "bench"],

  "0012": ["cable", "stirrup handles"],
  "0163": ["cable", "row handle"],
  "0139": ["cable", "V bar"],
  "0136": ["cable", "triceps rope"],
  "0030": ["cable", "triceps rope"],
  "0140": ["cable", "triceps rope"],
  "1275": ["smith machine", "bench"],
  "0098": ["smith machine", "bench"],
  "1318": ["smith machine"],
  "0279": ["smith machine"],
  "0051": ["multi gym"],
  "0073": ["multi gym"],
  "0039": ["dumbbell", "bench"],
  "0203": ["dumbbell", "bench"],
  "0087": ["dumbbell", "bench"],
  "0046": ["dumbbell", "bench"],
  "0048": ["dumbbell", "bench"],
  "0057": ["barbell", "bench"],
  "0009": ["barbell"],
  "0054": ["barbell", "rack"],
  "0056": ["barbell", "rack"],
  "0042": ["barbell", "bench", "rack"],
  "0043": ["barbell", "bench", "rack"],
  "0013": ["barbell", "bench", "rack"],
  "0095": ["cable", "stirrup handles"],
  "0002": ["cable", "triceps rope"],
  "0037": ["cable", "wide lat bar"],
  "0085": ["cable", "triceps rope"],
  "0025": ["cable", "straight bar"],
  "0206": ["barbell", "landmine", "row handle"],
  "0041": ["barbell", "landmine"],
  "home-v5-leg-curl": ["bench", "leg curl attachment"],
  "home-v5-hammer-curl": ["hammer bar"],
  "home-v5-bag-round": ["punch bag"],
  "home-v5-lat-wide": ["cable", "supinated wide"],
  "home-v5-lat-narrow": ["cable", "supinated narrow"],
  "home-v5-chest-press": ["multi gym"],
  "home-v5-pec-deck": ["multi gym"],
  "home-v5-viking-press": ["Viking press", "landmine", "barbell"],
};
export const objectives = [
  "Punching power",
  "Rotation",
  "Grappling & grip",
  "Takedown preparation",
  "Core stability",
  "Fight conditioning",
  "Mobility",
];
const patterns = [
  /landmine.*press|viking press|jammer|cable punch|band resisted straight punch/,
  /chop|rotat(ion|ional)|landmine.*twist|cable lift|judo|diagonal lift|plate twist/,
  /pinch|carry|farmer|wrist curl|snap down|pull.up|chin.up|landmine row|hammer curl|t.bar row|grip row|grappling/,
  /split squat|reverse lunge|lateral lunge|hip thrust|level change|sprawl|single leg.*hinge|landmine.*squat/,
  /pallof|anti rotation|plank|dead bug|bear hug|suitcase|hollow body|bird dog/,
  /punch bag|bag round|shadowboxing|footwork/,
  /mobility|mobilization|hip shift|shin box|ankle glide|rock back|open book|wall slide|hip crossover|thoracic rotation|hip stretch/,
];
export function goals(name: string) {
  const n = name
    .toLowerCase()
    .replace(/(internal|external) rotation/g, "mobility");
  return objectives.filter((_, i) => patterns[i].test(n));
}
export const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
// Older imports store the step array as text or keep it in a separate table.
// The built-in steps are only for the exact original ID and movement name.
export function instructionsFor(value: unknown): string[] {
  if (typeof value === "string") {
    try { value = JSON.parse(value); }
    catch { value = (value as string).split(/\r?\n/); }
  }
  return Array.isArray(value) ? value.filter(x => typeof x === "string" && x.trim()).map(x => x.trim()) : [];
}

// Local coaching copy for home variants that shipped with a bare equipment label.
// Never replace a saved guide, or attach these steps to a renamed movement.
const homeGuides: Record<string, string[]> = {
  "home-v5-viking-press": ["Viking press · landmine", "Secure the Viking handles on the landmine and check the overhead arc.", "From shoulder height, press the handles forwards and up. Lower together to the start."],
  "home-v5-hammer-curl": ["Hammer bar curl", "Take the parallel handles with palms facing in and stand tall.", "Keep the upper arms still as you curl the bar, then lower it slowly."],
  "home-v5-bag-round": ["Freestanding punch bag round", "Check the bag base and clear the space around it. Set your round timer.", "Work through your planned combinations, returning to guard and resetting your feet after each one."],
  "home-v5-lat-narrow": ["Supinated narrow-grip lat pulldown", "Fit the narrow underhand attachment to the high cable and sit with thighs supported.", "Draw the elbows down towards your sides and return with control."],
  "home-v5-stirrup-curl": ["Stirrup cable curl", "Clip a stirrup to the low cable and stand facing the pulley.", "Keep your elbow near your ribs and curl the handle towards the shoulder. Lower smoothly."],
  "home-v5-chest-press": ["Multi gym chest press", "Adjust the seat so the handles line up with the middle of your chest.", "Keep your back against the pad, press forwards and return without letting the stack drop."],
  "home-v5-leg-curl": ["Bench attachment leg curl", "Secure the bench attachment and align your knees with its pivot.", "With the pad behind your lower legs, curl your heels towards you and lower slowly."],
  "bb2-standing-dual-cable-shoulder-press": ["Standing dual cable shoulder press", "Stand between two low pulleys with a handle at each shoulder.", "Press both hands overhead together and return to shoulder height."],
  "bb2-alternating-cable-shoulder-press": ["Alternating cable shoulder press", "Start with two low cable handles at shoulder height.", "Press one handle overhead, lower it and repeat on the other side without leaning."],
  "bb2-one-arm-dumbbell-preacher-curl": ["One Arm Dumbbell Preacher Curl", "Set one upper arm on the preacher pad with the palm up.", "Curl the weight towards your shoulder and lower without lifting your arm off the pad."],
  "bb2-smith-machine-stiff-legged-deadlift": ["Smith Machine Stiff-Legged Deadlift", "Set the stops and stand with the bar close to the thighs and knees soft.", "Hinge back with a steady knee angle, then bring the hips forward to stand."],
  "bb2-seated-band-hamstring-curl": ["Seated Band Hamstring Curl", "Sit on a stable bench with a band secured low in front of you around the working ankle.", "Draw the heel under the bench, then straighten the knee slowly."],
  "bb2-band-skull-crusher": ["Band Skull Crusher", "Lie facing up with a secure band anchor behind the head and hands above the shoulders.", "Bend only at the elbows to bring the hands towards the head, then straighten the arms."],
  "bb2-band-hip-adductions": ["Band Hip Adductions", "Stand side-on to a low band anchor with the band on the nearer ankle and a firm support beside you.", "Bring the working leg across the body and slowly return."],
  "bb2-pallof-press-with-rotation": ["Pallof Press With Rotation", "Stand side-on to a chest-height cable and take the handle in both hands.", "Press forwards, turn away from the pulley through a controlled arc, then reverse the movement."],
  "bb2-standing-low-cable-lift": ["Standing low cable lift", "Stand side-on to a low pulley and hold the handle near the closer hip.", "Guide the handle diagonally up and across the torso, then lower along the same path."],
  "bb2-single-arm-high-cable-side-bend": ["Single arm high cable side bend", "Stand side-on with one hand holding the high cable near the shoulder.", "Keep the hips steady as you bend away from the stack and return upright."],
  "bb2-seated-cable-shoulder-press": ["Seated Cable Shoulder Press", "Sit between two low pulleys with handles at shoulder height.", "Press upwards without arching the back and lower smoothly."],
  "bb2-cable-seated-lateral-raise": ["Cable Seated Lateral Raise", "Sit on a bench beside a low pulley with the handle at your side.", "Raise the arm out to the side with a soft elbow, then lower slowly."],
  "bb2-smith-machine-split-squat": ["Smith machine split squat", "Set the safety stops and take a split stance under the bar.", "Bend both knees to lower straight down, then drive through the front foot to stand."],
  "bb2-close-grip-dumbbell-press": ["Close-Grip Dumbbell Press", "Lie on a flat bench with the dumbbells together over the chest, palms facing each other.", "Lower with elbows close to your ribs and press the weights back up together."],
  "bb2-neutral-grip-incline-dumbbell-press": ["Neutral grip incline dumbbell press", "Set the bench on an incline and hold a dumbbell at each shoulder with palms facing in.", "Press the weights up and return slowly, keeping your back supported."],
  "bb2-reverse-plate-curls": ["Reverse Plate Curls", "Hold a plate with an overhand grip in front of the thighs.", "Curl it upwards with steady wrists and lower under control."],
  "bb2-plate-pinch-hold": ["Plate pinch hold", "Pinch a light plate securely between the fingers and thumb with the plate clear of the feet.", "Hold the plate still at your side, then set it down under control."],
  "bb2-smith-machine-reverse-calf-raises": ["Smith Machine Reverse Calf Raises", "Set the safety stops and position the heels on a stable support with the forefeet free.", "Lift the toes towards the shins while the heels stay still, then lower slowly."],
  "bb2-dual-high-cable-curl": ["Dual high cable curl", "Stand between two high cables with the upper arms out to the sides.", "Curl both handles towards your head without dropping the elbows. Return slowly."],
  "bb2-standing-single-arm-low-cable-curl": ["Standing single arm low cable curl", "Stand facing the low pulley with one handle and the palm facing up.", "Curl towards the shoulder with the elbow by your side, then lower before switching arms."],
  "bb2-cable-rope-rear-delt-rows": ["Cable Rope Rear-Delt Rows", "Face the pulley and hold both rope ends with arms extended at shoulder height.", "Draw the rope towards the upper chest with elbows out, then reach forwards slowly."],
  "bb2-low-to-high-cable-crossover": ["Low to high cable crossover", "Start between low pulleys with handles beside the hips.", "Sweep both hands up and in towards the upper chest with soft elbows. Reverse slowly."],
  "bb2-single-arm-cable-fly": ["Single arm cable fly", "Stand side-on with one handle and a slight bend in the elbow.", "Sweep the arm across the chest while keeping the trunk still. Return with control."],
  "bb2-smith-machine-incline-bench-press": ["Smith Machine Incline Bench Press", "Set the bench and stops so the bar tracks over your upper chest.", "Lower the bar with forearms upright and press it back up without lifting the hips."],
  "bb2-cable-reverse-crunch": ["Cable Reverse Crunch", "Lie facing up with feet towards the low pulley and the ankle attachment secured.", "Bend the knees and roll the pelvis towards the ribs, then unroll slowly."],
  "bb2-seated-low-cable-wrist-curl": ["Seated low cable wrist curl", "Sit facing a low pulley with forearms on thighs, palms up and wrists clear of the knees.", "Curl the bar using only the wrists and lower slowly."],
  "bb2-incline-cable-chest-press": ["Incline Cable Chest Press", "Centre an incline bench between low pulleys and bring the handles beside the upper chest.", "Press up and slightly in, then return under control."],
  "bb2-kneeling-rope-triceps-extension": ["Kneeling rope triceps extension", "Kneel facing away from the high cable with the rope behind your head and elbows pointing forwards.", "Straighten your elbows without moving the upper arms and return slowly."],
  "bb2-close-grip-ez-bar-press": ["Close-Grip EZ-Bar Press", "Lie on a flat bench and hold the inner angled grips over your chest.", "Lower the bar with elbows close to the torso, then press upwards."],
  "bb2-seated-rope-crunch": ["Seated rope crunch", "Sit with a high rope attachment held beside the head.", "Curl the ribs towards the pelvis, keeping the hands still. Return slowly."],
  "bb2-single-arm-seated-cable-row": ["Single arm seated cable row", "Sit facing the pulley with one arm extended and the torso upright.", "Draw the elbow towards your hip without twisting and reach forwards slowly."],
  "bb2-cable-judo-flip": ["Cable Judo Flip", "Review the rope setup and footwork in the demo with a coach before adding resistance.", "Rehearse the turn and diagonal pull under supervision, then reset your stance between repetitions."],
  "bb2-smith-machine-close-grip-bench-press": ["Smith Machine Close-Grip Bench Press", "Set the stops and centre a flat bench under the bar. Grip near shoulder width.", "Lower towards the chest with elbows close to the sides and press upwards."],
  "bb2-rope-hammer-curl": ["Rope hammer curl", "Face the low pulley and take one rope end in each hand with thumbs up.", "Curl both ends towards the shoulders, keeping elbows by your sides. Lower slowly."],
  "bb2-reverse-barbell-preacher-curls": ["Reverse Barbell Preacher Curls", "Rest both upper arms on the pad and take an overhand grip on the bar.", "Curl the bar towards you with straight wrists, then lower it under control."],
  "bb2-single-arm-landmine-linear-jammer": ["Single arm landmine linear jammer", "Secure the landmine and check the bar path. Stand facing the anchor with the sleeve at one shoulder.", "Drive through the feet and press forwards along the arc, then reset at the shoulder."],
  "bb2-lying-cable-curl": ["Lying Cable Curl", "Lie facing up with your feet towards the low pulley and the bar held palms up.", "Keep upper arms by your sides as you curl the bar and lower it back."],
  "bb2-cable-deadlifts": ["Cable Deadlifts", "Face a low pulley with the bar in both hands and hips hinged back.", "Stand by extending the hips and knees together, then hinge back with the bar close."],
  "bb2-rope-straight-arm-pulldown": ["Rope Straight-Arm Pulldown", "Face the high pulley holding both rope ends, arms extended and elbows soft.", "Sweep the rope towards your thighs without changing elbow angle and return slowly."],
  "bb2-cable-incline-triceps-extension": ["Cable Incline Triceps Extension", "Lie back on an incline bench with a low rope behind the head and upper arms raised.", "Straighten the elbows and bring the rope over the shoulders, then bend the elbows slowly."],
};

export function catalogue(base: Exercise[], bundled: Exercise[] = []) {
  const original = new Map(bundled.map(e => [e.exercise_id, e]));
  const map = new Map<string, Exercise>();
  const byName = new Map<string, Exercise>();
  const ids = new Set(base.map((e) => e.exercise_id));
  const baseSet = new Set(base);
  for (const raw of [...base, ...variants, ...additions] as Exercise[]) {
    const id = raw.exercise_id;
    if (!id || !raw.name || map.has(id) || raw.archived || raw.is_archived)
      continue;
    if (ids.has(id) && !baseSet.has(raw)) continue;
    const name = renames[id] || raw.name;
    const steps = instructionsFor(raw.instructions);
    const fallback = original.get(id);
    const e: Exercise = {
      ...raw,
      instructions: steps.length || !fallback || norm(fallback.name) !== norm(raw.name)
        ? steps : instructionsFor(fallback.instructions),
      created_at: raw.created_at || (!baseSet.has(raw) ? "2026-12-24" : undefined),
      name,
      aliases: name === raw.name ? [] : [raw.name],
      goals: goals(name),
    };
    if (specific[id]) e.requiredTools = specific[id];
    if (e.requiredTools?.length) {
      e.equipment = e.requiredTools[0];
      e.checkedKit = true;
    } else if (/smith/i.test(name)) e.equipment = "smith machine";
    else if (/treadmill|stairmaster/i.test(name)) e.equipment = "machine";
    else if (/viking press/i.test(name)) {
      e.equipment = "Viking press";
      e.requiredTools = ["Viking press", "landmine", "barbell"];
    } else if (/landmine|meadows row/i.test(name)) {
      e.equipment = "landmine";
      e.requiredTools = ["landmine", "barbell"];
    } else if (/\bez bar\b/i.test(name)) e.equipment = "EZ bar";
    // Conflicting instructions share the same uploaded media. Suppress until reviewed.
    if (["0798", "1130", "0802", "0813", "0814", "1142"].includes(id)) {
      e.video_path = null;
      e.video_url = null;
      e.has_video = false;
      e.thumbnail_url = null;
    }

    if (id === "home-v5-leg-curl" && map.has("0075"))
      e.name = "Bench attachment leg curl";
    const guide = homeGuides[id];
    if (guide && guide[0] === e.name && !e.instructions?.length) {
      e.instructions = guide.slice(1);
      if (!e.description || e.description.startsWith("Equipment:"))
        e.description = guide[1];
    }
    map.set(id, e);
    const key = norm(name);
    const existing = byName.get(key);
    if (
      existing &&
      ((e.instructions?.length &&
        norm(e.instructions.join(" ")).length >= 60 &&
        norm(e.instructions.join(" ")) ===
          norm((existing.instructions || []).join(" "))) ||
        (e.video_path && e.video_path === existing.video_path) ||
        (e.video_url && e.video_url === existing.video_url)) &&
      e.equipment === existing.equipment &&
      e.target === existing.target
    ) {
      merge(existing, e);
    } else byName.set(key, e);
  }
  function merge(first: Exercise, other: Exercise) {
    if (other === first || first.duplicateOf || other.duplicateOf) return;
    // Preserve the entire family when a previously merged row becomes an alias.
    for (const id of other.previousIds || []) {
      const member = map.get(id);
      if (member?.duplicateOf === other.exercise_id) member.duplicateOf = first.exercise_id;
    }
    other.duplicateOf = first.exercise_id;
    first.previousIds = [...(first.previousIds || []), other.exercise_id, ...(other.previousIds || [])];
    first.aliases = [...first.aliases, other.name, ...other.aliases];
  }
  for (const group of aliases) {
    const records = group.flatMap(([id, name]) => {
      const e = map.get(id);
      return e &&
        !e.duplicateOf &&
        [e.name, ...e.aliases].some((n) => norm(n) === norm(name))
        ? [e]
        : [];
    });
    // Collection labels are a preference signal only. Do not infer the identity of a demonstrator.
    const demos = records.filter((e) => e.video_url || e.video_path);
    const best =
      demos.find(
        (e) =>
          !/female/i.test(
            [e.source_label, e.source_file, e.video_path].join(" "),
          ),
      ) ||
      demos[0] ||
      records[0];
    for (const e of records) merge(best, e);
  }
  // Reviewed against the original descriptions, steps and equipment. Keep
  // alternate IDs resolvable so saved workouts and historical logs still work.
  for (const [id, name, alias, aliasName] of [
    ["0813", "Lying figure four stretch", "1142", "Supine piriformis stretch"],
    ["0210", "box jump", "0570", "jump box 1"],
    ["0995", "cat pose upper back", "0996", "cat pose upper back 1"],
    ["1352", "bicycle crunch", "0135", "bicycle crunches"],
    ["1339", "treadmill run", "0078", "run on treadmill"],
    ["1340", "treadmill walk", "0086", "walk on treadmill"],
    ["0083", "stepmill machine", "0082", "stepmill machine version 1"],
    ["1435", "weighted russian twist", "0007", "russian twist weighted"],
    ["0081", "step-ups (weighted)", "0284", "weighted step-up"],
    ["0236", "resistance band push-up", "0008", "band pushups"],
    ["0783", "child's pose", "0391", "child pose"],
    ["0125", "standard crunch", "1279", "crunches"],
  ]) {
    const preferred = map.get(id), other = map.get(alias);
    if (preferred && other && norm(preferred.name) === norm(name) && norm(other.name) === norm(aliasName))
      merge(preferred, other);
  }
  const pec = map.get("0051") || map.get("0232");
  if (pec && map.has("home-v5-pec-deck"))
    merge(pec, map.get("home-v5-pec-deck"));
  // Resolve a legacy ID with the preferred demo while preserving the original ID for logging.
  for (const item of map.values()) {
    if (!item.duplicateOf) continue;
    const preferred = map.get(item.duplicateOf);
    if (!preferred) continue;
    Object.assign(item, {
      ...preferred,
      exercise_id: item.exercise_id,
      id: item.id,
      duplicateOf: preferred.exercise_id,
      previousIds: [
        preferred.exercise_id,
        ...(preferred.previousIds || []).filter((i) => i !== item.exercise_id),
      ],
    });
  }
  return Array.from(map.values());
}
export function lastPerformed(logs: WorkoutLog[]) {
  const dates = new Map<string, string>();
  for (const l of logs)
    if (
      l.date &&
      (l.completed || l.sets?.some((r) => r.completed)) &&
      l.date > (dates.get(l.exercise_id) || "")
    )
      dates.set(l.exercise_id, l.date.slice(0, 10));
  return dates;
}
export function fresh(e: Exercise, dates: Map<string, string>, cutoff: string) {
  return [e.exercise_id, ...(e.previousIds || [])].every(
    (id) => !dates.has(id) || dates.get(id) < cutoff,
  );
}
export function matchesSearch(e: Exercise, query: string) {
  if (!query.trim()) return true;
  const words = norm(
    [
      e.name,
      e.exercise_id,
      e.target,
      e.body_part,
      e.equipment,
      ...(e.secondary_muscles || []),
      ...(e.aliases || []),
      ...(e.goals || []),
      ...toolsFor(e).flatMap((k) => [k, label(k)]),
    ].join(" "),
  );
  return norm(query)
    .split(" ")
    .every((term) => words.includes(term));
}
export const defaults = {
  station: "",
  goal: "",
  recency: "",
  checked: false,
  animatic: false,
  similar: "",
  exclude: "",
  withDemo: false,
};
export function discover(
  e: Exercise,
  f: typeof defaults,
  gear: string[],
  dates: Map<string, string>,
  cutoff: string,
  home: boolean,
) {
  return (
    !e.duplicateOf &&
    (!f.animatic || e.source_label==="Exercise Animatic") &&
    (!f.withDemo || !!(e.video_url || e.video_path)) &&
    (!f.similar || (e.exercise_id !== f.exclude && e.target === f.similar)) &&
    (!f.station || atStation(e, f.station)) &&
    (!f.checked || e.checkedKit) &&
    (!(home || f.checked || f.station) || fits(e, gear)) &&
    (!f.goal ||
      (f.goal === "Combat Performance"
        ? !!e.goals?.length
        : e.goals?.includes(f.goal))) &&
    (!f.recency || fresh(e, dates, f.recency === "never" ? "" : cutoff))
  );
}

export function promptChoices(
  prompt: string,
  exercises: Exercise[],
  logs: WorkoutLog[],
  today: string,
) {
  const p = prompt.toLowerCase().replace(/[’]/g, "'");
  const never = /never (?:tried|done|logged|performed|used)|new to me/.test(p);
  const avoid =
    /haven't|havent|have not|not (?:done|tried|performed|used|logged)|avoid recent|exclude recent|nothing from|not in the last/.test(
      p,
    );
  const interval = p.match(
    /(\d+|one|two|three|four|five|six|seven|eight)\s+(week|day|month)/,
  );
  const days = interval
    ? (Number(interval[1]) ||
        [
          "",
          "one",
          "two",
          "three",
          "four",
          "five",
          "six",
          "seven",
          "eight",
        ].indexOf(interval[1])) * { week: 7, month: 30, day: 1 }[interval[2]]
    : 21;
  const cutoff = never
    ? ""
    : new Date(
        Date.parse(today + "T00:00:00Z") - Math.min(days, 36500) * 86400000,
      )
        .toISOString()
        .slice(0, 10);
  const dates = lastPerformed(logs);
  return exercises.filter(
    (e) => !e.duplicateOf && (!(never || avoid) || fresh(e, dates, cutoff)),
  );
}
