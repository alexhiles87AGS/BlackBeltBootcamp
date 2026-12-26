import type { Exercise } from "../types";
export const groups: Record<string, Record<string, string>> = {
  "Machines & stations": {
    "smith machine": "Strongway Smith machine · 3 cable stacks",
    cable: "Cable pulleys",
    "multi gym": "Strongway multi gym · extended stack",
    rack: "Rack & J-hooks",
    landmine: "Landmine station",
    "pull up bar": "Pull-up bar",
    "dip station": "Dip station",
    "U-Clips": "U-Clips",
    "Viking press": "Viking press attachment",
  },
  "Free weights & bars": {
    dumbbell: "Dumbbells · full range",
    "6 ft bar": "6 ft Olympic bar",
    "7 ft bar": "7 ft Olympic bar",
    "EZ bar": "EZ bar",
    "hammer bar": "Hammer bar",
    plate: "Plates & bumpers · 135 kg combined",
  },
  "Bench & accessories": {
    bench: "Adjustable bench",
    "leg curl attachment": "Leg curl attachment",
    "preacher attachment": "Preacher curl attachment",
    "resistance band": "Resistance bands",
    "medicine ball": "Medicine ball · 10 kg",
    "wooden balance ball": "Wooden balance ball",
    "punch bag": "Freestanding punch bag",
    "body weight": "Bodyweight exercises",
  },
  "Cable attachments": {
    "straight bar": "Straight bar",
    "V bar": "V-bar",
    "wide lat bar": "Wide lat pulldown bar",
    "row handle": "Seated row handle",
    "stirrup handles": "Stirrup handles",
    "stirrup attachments": "Stirrup cable attachments",
    "triceps rope": "Triceps rope",
    "supinated wide": "Supinated wide-grip bar",
    "supinated narrow": "Supinated narrow-grip bar",
    "ankle cuff": "Ankle bracelet",
  },
};
const labels: Record<string, string> = Object.assign(
  {},
  ...Object.values(groups),
);
export const label = (id: string) => labels[id] || id;
export const homeKit = Object.keys(labels);
const oldDefaults = [
  "body weight",
  "smith machine",
  "barbell",
  "dumbbell",
  "cable",
  "plate",
  "bench",
  "EZ bar",
  "hammer bar",
  "rack",
  "punch bag",
];
export function upgrade(legacy: string[] | null) {
  if (!legacy) return [...homeKit];
  const added = homeKit.filter(
    (k) =>
      !oldDefaults.includes(k) &&
      (!k.endsWith("ft bar") || legacy.includes("barbell")),
  );
  return [
    ...new Set([
      ...legacy.filter((k) => k !== "barbell").map(canonical),
      ...added,
    ]),
  ];
}
export function canonical(value: string) {
  const key = value.toLowerCase().replace(/[-_]/g, " ").trim();
  return (
    (
      {
        band: "resistance band",
        bands: "resistance band",
        "resistance bands": "resistance band",
        "ez bar": "EZ bar",
        "ez curl bar": "EZ bar",
        "viking press": "Viking press",
        "u clips": "U-Clips",
        "v bar": "V bar",
        "tricep rope": "triceps rope",
        "ankle bracelet": "ankle cuff",
        "lat pulldown bar": "wide lat bar",
        "seated row handle": "row handle",
        "multi gym": "multi gym",
        dumbbells: "dumbbell",
        bodyweight: "body weight",
      } as Record<string, string>
    )[key] || key
  );
}
export const equipment = (e: Exercise) =>
  canonical(e.equipment || "body weight");
export const olympic = (id: string) =>
  ["barbell", "6 ft bar", "7 ft bar"].includes(id);
export function toolsFor(e: Exercise) {
  if (e.requiredTools?.length) return e.requiredTools;
  const n = e.name.toLowerCase().replace(/[-_]/g, " ");
  let base = equipment(e);
  if (/\bez (curl )?bar/.test(n)) base = "EZ bar";
  else if (/hammer bar/.test(n)) base = "hammer bar";
  else if (/smith/.test(n)) base = "smith machine";
  else if (["machine", "leverage machine"].includes(base)) {
    if (
      /^(seated |machine )?(leg press|chest press|pec deck|butterfly press|leg extension)$/.test(
        n,
      )
    )
      base = "multi gym";
    if (n === "lying leg curl") base = "leg curl attachment";
  }
  const tools = new Set([base]);
  if (/barbell/.test(n) && base !== "EZ bar" && base !== "hammer bar")
    tools.add("barbell");
  if (/dumbbell/.test(n)) tools.add("dumbbell");
  if (/kettlebell/.test(n)) tools.add("kettlebell");
  if (/viking press/.test(n) || base === "Viking press")
    tools.add("Viking press");
  if (/landmine/.test(n) || tools.has("Viking press")) {
    tools.add("landmine");
    tools.add("barbell");
  }
  if (/preacher/.test(n) && base !== "machine")
    tools.add("preacher attachment");
  if (tools.has("leg curl attachment") || tools.has("preacher attachment"))
    tools.add("bench");
  if (/pull ?up|chin ?up/.test(n) && base === "body weight")
    tools.add("pull up bar");
  if (/dip station|parallel bars|^dips$/.test(n)) tools.add("dip station");
  if (/bosu/.test(n)) tools.add("bosu ball");
  if (/stability ball|swiss ball|exercise ball/.test(n))
    tools.add("exercise ball");
  if (
    /trx|sled|ab wheel|foam roll|box jump|battle rope|jump rope|step platform|rope wave/.test(
      n,
    ) &&
    base === "body weight"
  )
    tools.add("special equipment");
  if (/wooden balance ball/.test(n)) tools.add("wooden balance ball");
  if (/medicine ball|med ball/.test(n)) tools.add("medicine ball");
  if (/punch(ing)? bag|heavy bag/.test(n)) tools.add("punch bag");
  if (/resistance band|\bband(ed)?\b/.test(n)) tools.add("resistance band");
  if (
    /bench|incline push|decline push/.test(n) ||
    (["dumbbell", "barbell", "smith machine"].includes(base) &&
      /seated|lying|incline|decline|chest press|hammer press|flys/.test(n))
  )
    tools.add("bench");
  if (base === "cable" || groups["Cable attachments"][base]) {
    tools.add("cable");
    const handle = [
      [
        /supinated.*(narrow|close)|(narrow|close).*supinated/,
        "supinated narrow",
      ],
      [/supinated.*wide|wide.*supinated/, "supinated wide"],
      [/rope|face pull|crunch/, "triceps rope"],
      [/\bv ?bar\b/, "V bar"],
      [/straight bar/, "straight bar"],
      [
        /ankle|hip (abduction|adduction)|glute kickback|leg kickback/,
        "ankle cuff",
      ],
      [
        /one arm|single arm|lateral raise|cross ?over|standing chest press/,
        "stirrup handles",
      ],
      [/wide grip|lat pull ?down/, "wide lat bar"],
      [/seated.*row/, "row handle"],
      [/stirrup cable/, "stirrup attachments"],
      [/stirrup/, "stirrup handles"],
    ] as const;
    const match = handle.find(([re]) => re.test(n));
    if (match) tools.add(match[1]);
  }
  return [...tools];
}
export function fits(e: Exercise, gear: string[]) {
  if (e.archived || e.is_archived || e.setupReview) return false;
  const keys = toolsFor(e);
  if (
    keys.includes("medicine ball") &&
    /slam|throw|wall ball|pilates ball/i.test(e.name)
  )
    return false;
  return keys.every((k) =>
    k === "barbell" ? gear.some(olympic) : gear.includes(k),
  );
}
export function atStation(e: Exercise, id: string) {
  const keys = toolsFor(e);
  return (
    keys.includes(id) ||
    (olympic(id) && keys.includes("barbell")) ||
    (id === "smith machine" && keys.includes("cable")) ||
    (id === "multi gym" &&
      keys.includes("cable") &&
      !/cross.?over|cross lat|standing chest press|dual |alternating cable|incline cable chest|low pulley rear delt|flat bench cable fly|incline bench low pulley|incline bench dual|seated cable shoulder|single arm flat bench/i.test(
        e.name,
      ))
  );
}

// Stable local IDs allow saved plans to resolve the same variants across devices.
export const variants: Exercise[] = [
  [
    "viking-press",
    "Viking press · landmine",
    "Viking press",
    "shoulders",
    "delts",
  ],
  ["hammer-curl", "Hammer bar curl", "hammer bar", "upper arms", "biceps"],
  [
    "bag-round",
    "Freestanding punch bag round",
    "punch bag",
    "cardio",
    "cardio",
  ],
  ["lat-wide", "Supinated wide-grip lat pulldown", "cable", "back", "lats"],
  ["lat-narrow", "Supinated narrow-grip lat pulldown", "cable", "back", "lats"],
  ["stirrup-curl", "Stirrup cable curl", "cable", "upper arms", "biceps"],
  ["pec-deck", "Pec deck", "multi gym", "chest", "pectorals"],
  ["chest-press", "Multi gym chest press", "multi gym", "chest", "pectorals"],
  [
    "leg-curl",
    "Bench leg curl",
    "leg curl attachment",
    "upper legs",
    "hamstrings",
  ],
].map(([key, name, equipment, body_part, target]) => ({
  exercise_id: "home-v5-" + key,
  name,
  equipment,
  body_part,
  target,
  has_video: false,
  source_label: "Home gym",
}));
