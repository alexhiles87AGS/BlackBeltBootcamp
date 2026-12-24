import { Food } from "../v5/Food";
import React, { useEffect, useState } from "react";
import {
  Plus,
  Droplets,
  Target,
  Utensils,
  Star,
  Edit3,
  Trash2,
  X,
} from "lucide-react";
import type {
  AthleteProfile,
  MealType,
  NutritionEntry,
  NutritionTarget,
} from "../types";
import {
  storage,
  setStorage,
  getCacheOwner,
  mergeById,
  removeExact,
} from "../services/cache";
import { syncMessage } from "../services/cloud";
type Props = {
  profile: AthleteProfile;
  target: NutritionTarget;
  entries: NutritionEntry[];
  allEntries: NutritionEntry[];
  allTargets: NutritionTarget[];
  setEntries: React.Dispatch<React.SetStateAction<NutritionEntry[]>>;
  setTargets: React.Dispatch<React.SetStateAction<NutritionTarget[]>>;
  saveEntry: (e: NutritionEntry, p: AthleteProfile) => Promise<NutritionEntry>;
  saveTarget: (
    t: NutritionTarget,
    p: AthleteProfile,
  ) => Promise<NutritionTarget>;
  deleteEntry: (e: NutritionEntry) => Promise<boolean>;
  today: () => string;
  previousDay: (d: string) => string;
};
const numericKeys = [
  "calories",
  "protein_g",
  "carbs_g",
  "fats_g",
  "water_ml",
] as const;
const empty = {
  name: "",
  serving: "",
  calories: "",
  protein_g: "",
  carbs_g: "",
  fats_g: "",
  water_ml: "",
};
export function NutritionScreen({
  profile,
  target,
  entries,
  allEntries,
  allTargets,
  setEntries,
  setTargets,
  saveEntry,
  saveTarget,
  deleteEntry,
  today,
  previousDay,
}: Props) {
  const cacheOwner = getCacheOwner();
  const [date, setDate] = useState(today);
  const [mealType, setMealType] = useState<MealType>("Breakfast");
  const [form, setForm] = useState(empty);
  const [editing, setEditing] = useState<NutritionEntry | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [showTargets, setShowTargets] = useState(false);
  const [targetDraft, setTargetDraft] = useState(target);
  const [savedMeals, setSavedMeals] = useState<NutritionEntry[]>(() =>
    storage("bbb_saved_meals", []),
  );
  const [showYesterday, setShowYesterday] = useState(false);
  useEffect(() => setTargetDraft(target), [target]);
  useEffect(() => {
    if (getCacheOwner() === cacheOwner)
      setStorage("bbb_saved_meals", savedMeals);
  }, [savedMeals, cacheOwner]);
  const dayEntries = entries.filter((e) => e.entry_date === date);
  const yesterday = entries.filter(
    (e) => e.entry_date === previousDay(date) && e.meal_type !== "Hydration",
  );
  const recent = Array.from(
    new Map(
      entries
        .filter((e) => e.meal_type !== "Hydration")
        .map((e) => [e.name.toLowerCase(), e]),
    ).values(),
  ).slice(0, 6);
  const totals = Object.fromEntries(
    numericKeys.map((k) => [
      k,
      dayEntries.reduce((sum, e) => sum + Number(e[k] || 0), 0),
    ]),
  ) as Record<(typeof numericKeys)[number], number>;
  function announce(message: string) {
    setStatus(message);
    window.dispatchEvent(new CustomEvent("bbb-notice", { detail: message }));
  }
  function fill(entry: NutritionEntry, edit = false) {
    setMealType(entry.meal_type);
    setEditing(edit ? entry : null);
    setForm({
      name: entry.name,
      serving: entry.serving || "",
      ...Object.fromEntries(
        numericKeys.map((k) => [k, String(entry[k] || "")]),
      ),
    } as typeof empty);
    document
      .getElementById("meal-logger")
      ?.scrollIntoView({ behavior: "smooth" });
  }
  function reset() {
    setEditing(null);
    setForm(empty);
  }
  async function save() {
    if (busy) return;
    if (!form.name.trim() && mealType !== "Hydration") {
      announce("Add a food or meal name.");
      return;
    }
    if (
      numericKeys.some(
        (k) => !Number.isFinite(Number(form[k] || 0)) || Number(form[k]) < 0,
      )
    ) {
      announce("Enter nutrition values of zero or more.");
      return;
    }
    setBusy(true);
    try {
      const entry: NutritionEntry = {
        ...editing,
        id: editing?.id || crypto.randomUUID(),
        athlete_id: profile.remote_id || profile.id,
        entry_date: date,
        meal_type: mealType,
        name: form.name.trim() || "Water",
        serving: form.serving || undefined,
        ...Object.fromEntries(
          numericKeys.map((k) => [k, Number(form[k] || 0)]),
        ),
        sync_state: "pending",
      } as NutritionEntry;
      setEntries((prev) => mergeById(prev, entry));
      const saved = await saveEntry(entry, profile);
      setEntries((prev) => mergeById(prev, saved));
      announce(syncMessage(saved, editing ? "Meal changes" : "Meal"));
      if (saved.sync_state !== "failed") reset();
    } catch (e: any) {
      announce(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function repeat(e: NutritionEntry) {
    if (busy) return;
    setBusy(true);
    try {
      const {
        id,
        remote_id,
        sync_version,
        sync_state,
        sync_error,
        last_mutation_id,
        ...meal
      } = e;
      const entry = {
        ...meal,
        id: crypto.randomUUID(),
        athlete_id: profile.remote_id || profile.id,
        entry_date: date,
      };
      const saved = await saveEntry(entry, profile);
      setEntries((prev) => mergeById(prev, saved));
      announce(syncMessage(saved, e.name));
    } catch (err) {
      announce("Unable to repeat meal. Try again.");
    } finally {
      setBusy(false);
    }
  }
  async function water(amount: number) {
    if (busy) return;
    setBusy(true);
    try {
      const entry: NutritionEntry = {
        id: crypto.randomUUID(),
        athlete_id: profile.remote_id || profile.id,
        entry_date: date,
        meal_type: "Hydration",
        name: "Water",
        calories: 0,
        protein_g: 0,
        carbs_g: 0,
        fats_g: 0,
        water_ml: amount,
        sync_state: "pending",
      };
      setEntries((prev) => mergeById(prev, entry));
      const saved = await saveEntry(entry, profile);
      setEntries((prev) => mergeById(prev, saved));
      announce(syncMessage(saved, `${amount} ml water`));
    } finally {
      setBusy(false);
    }
  }
  async function remove(entry: NutritionEntry) {
    if (busy) return;
    setBusy(true);
    try {
      if (await deleteEntry(entry)) {
        setEntries((prev) => removeExact(prev, entry));
        announce(`${entry.name} deleted.`);
      }
    } finally {
      setBusy(false);
    }
  }
  function favourite(entry: NutritionEntry) {
    const exists = savedMeals.some(
      (e) => e.name.toLowerCase() === entry.name.toLowerCase(),
    );
    setSavedMeals((prev) =>
      exists
        ? prev.filter((e) => e.name.toLowerCase() !== entry.name.toLowerCase())
        : [entry, ...prev],
    );
    announce(
      exists
        ? "Meal removed from favourites."
        : "Meal saved to favourites on this device.",
    );
  }
  async function saveTargets() {
    if (busy) return;
    if (
      numericKeys.some(
        (k) =>
          !Number.isFinite(Number(targetDraft[k])) ||
          Number(targetDraft[k]) < 0,
      )
    ) {
      announce("Targets must be zero or more.");
      return;
    }
    setBusy(true);
    try {
      const saved = await saveTarget(
        {
          ...targetDraft,
          athlete_id: profile.remote_id || profile.id,
          effective_date: date,
        },
        profile,
      );
      setTargets((prev) =>
        mergeById(
          prev.filter(
            (t) => t.athlete_id !== saved.athlete_id || t.id === saved.id,
          ),
          saved,
        ),
      );
      announce(syncMessage(saved, "Targets"));
      if (saved.sync_state !== "failed") setShowTargets(false);
    } finally {
      setBusy(false);
    }
  }
  const bars = [
    ["Protein", "protein_g", "g"],
    ["Calories", "calories", "kcal"],
    ["Carbs", "carbs_g", "g"],
    ["Fats", "fats_g", "g"],
    ["Water", "water_ml", "ml"],
  ] as const;
  return (
    <div className="nutritionV4 compactNutrition">
      <section className="featureCard nutritionTodayCompact">
        <div className="row between">
          <div>
            <h3>{date === today() ? "Today" : "Food diary"}</h3>
            <p className="muted">
              {dayEntries.length
                ? "Food and hydration against your targets."
                : "Nothing logged yet."}
            </p>
          </div>
          <input
            aria-label="Food diary date"
            type="date"
            value={date}
            onChange={(e) => {
              setDate(e.target.value);
              reset();
            }}
          />
        </div>
        <div className="nutritionBars">
          {bars.map(([label, key, unit]) => (
            <div className="nutritionBar" key={key}>
              <div>
                <b>{label}</b>
                <span>
                  {totals[key]} / {target[key]} {unit}
                </span>
              </div>
              <div className="progress">
                <i
                  style={{
                    width: `${Math.min(100, (totals[key] / Math.max(1, target[key])) * 100)}%`,
                  }}
                />
              </div>
            </div>
          ))}
        </div>
        <div className="nutritionTopActions">
          <button
            className="primary"
            onClick={() => {
              document
                .getElementById("meal-logger")
                ?.scrollIntoView({ behavior: "smooth" });
              document
                .getElementById("food-name")
                ?.focus({ preventScroll: true });
            }}
          >
            <Plus />
            Add meal
          </button>
          <button id="water53" disabled={busy} onClick={() => water(250)}>
            <Droplets />
            250 ml
          </button>
          <button disabled={busy} onClick={() => water(500)}>
            <Droplets />
            500 ml
          </button>
          <button onClick={() => setShowTargets((v) => !v)}>
            <Target />
            Edit targets
          </button>
        </div>
      </section>
      <section id="meal-logger" className="panel mealLogger">
        <div className="row between">
          <h3>{editing ? "Edit entry" : "Add meal"}</h3>
          {editing ? (
            <button
              className="iconButton"
              aria-label="Cancel meal edit"
              onClick={reset}
            >
              <X />
            </button>
          ) : (
            <Utensils />
          )}
        </div>
        {!editing && <Food fill={(v) => setForm({ ...empty, ...v })} />}
        {savedMeals.length > 0 && (
          <div className="recentMeals">
            <span>Favourites · tap to log</span>
            {savedMeals.map((e) => (
              <button key={e.name} disabled={busy} onClick={() => repeat(e)}>
                <Star size={13} />
                {e.name}
              </button>
            ))}
          </div>
        )}
        {recent.length > 0 && (
          <div className="recentMeals">
            <span>Recent</span>
            {recent.map((e) => (
              <button key={e.id} onClick={() => fill(e)}>
                {e.name}
              </button>
            ))}
          </div>
        )}
        <button
          className="textButton"
          onClick={() => setShowYesterday((v) => !v)}
        >
          Repeat a meal from the previous day
        </button>
        {showYesterday && (
          <div className="recentMeals">
            {yesterday.length ? (
              yesterday.map((e) => (
                <button key={e.id} onClick={() => fill(e)}>
                  {e.name}
                </button>
              ))
            ) : (
              <p className="muted">No meals logged on the previous day.</p>
            )}
          </div>
        )}
        <div className="mealTypeGrid">
          {(["Breakfast", "Lunch", "Dinner", "Snack"] as MealType[]).map(
            (type) => (
              <button
                key={type}
                className={mealType === type ? "active" : ""}
                onClick={() => setMealType(type)}
              >
                {type}
              </button>
            ),
          )}
        </div>
        <div className="grid three">
          <label className="fullSpan">
            Food / Meal Name
            <input
              id="food-name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. Chicken rice bowl"
            />
          </label>
          <label>
            Serving
            <input
              value={form.serving}
              onChange={(e) => setForm({ ...form, serving: e.target.value })}
            />
          </label>
          {numericKeys
            .filter((k) =>
              mealType === "Hydration" ? k === "water_ml" : k !== "water_ml",
            )
            .map((k) => (
              <label key={k}>
                {k === "calories"
                  ? "Calories"
                  : k === "water_ml"
                    ? "Water (ml)"
                    : k === "protein_g"
                      ? "Protein (g)"
                      : k === "carbs_g"
                        ? "Carbs (g)"
                        : "Fats (g)"}
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  value={form[k]}
                  onChange={(e) => setForm({ ...form, [k]: e.target.value })}
                />
              </label>
            ))}
        </div>
        <button className="primary wide" disabled={busy} onClick={save}>
          {busy ? "Saving…" : editing ? "Save changes" : "Log meal"}
          <Plus />
        </button>
        {status && (
          <p className="status" role="status">
            {status}
          </p>
        )}
      </section>
      <section className="panel mealHistory">
        <h3>{date === today() ? "Today’s entries" : "Entries"}</h3>
        {!dayEntries.length && (
          <div className="emptyDraft">
            <Utensils />
            <h4>Nothing logged yet</h4>
            <p>Add a meal or water entry above.</p>
          </div>
        )}
        {dayEntries.map((entry) => (
          <article className="nutritionEntryRow" key={entry.id}>
            <div>
              <b>{entry.name}</b>
              <span>
                {entry.meal_type} · {entry.serving || "Entry"} ·{" "}
                {entry.calories} kcal
                {entry.water_ml ? ` · ${entry.water_ml} ml` : ""}
              </span>
              <small>
                {entry.sync_state === "pending"
                  ? "Upload pending"
                  : entry.sync_state === "failed"
                    ? "Upload needs attention"
                    : ""}
              </small>
            </div>
            <div className="macroMini">
              <span>{entry.protein_g}g P</span>
              <span>{entry.carbs_g}g C</span>
              <span>{entry.fats_g}g F</span>
            </div>
            <div className="entryActions">
              <button
                className="iconButton"
                aria-label={`Edit ${entry.name}`}
                onClick={() => fill(entry, true)}
                disabled={busy}
              >
                <Edit3 size={16} />
              </button>
              {entry.meal_type !== "Hydration" && (
                <button
                  className="iconButton"
                  aria-label={`Favourite ${entry.name}`}
                  onClick={() => favourite(entry)}
                >
                  <Star size={16} />
                </button>
              )}
              <button
                className="dangerIcon"
                aria-label={`Delete ${entry.name}`}
                disabled={busy}
                onClick={() => remove(entry)}
              >
                <Trash2 size={16} />
              </button>
            </div>
          </article>
        ))}
      </section>
      {showTargets && (
        <section className="panel targetEditor">
          <div className="row between">
            <h3>Daily targets</h3>
            <button
              className="iconButton"
              aria-label="Close target editor"
              onClick={() => setShowTargets(false)}
            >
              <X />
            </button>
          </div>
          <div className="grid three">
            {bars.map(([label, k, unit]) => (
              <label key={k}>
                {label} ({unit})
                <input
                  type="number"
                  min="0"
                  value={targetDraft[k]}
                  onChange={(e) =>
                    setTargetDraft({
                      ...targetDraft,
                      [k]: Number(e.target.value),
                    })
                  }
                />
              </label>
            ))}
          </div>
          <button className="primary" disabled={busy} onClick={saveTargets}>
            Save targets
          </button>
        </section>
      )}
    </div>
  );
}
