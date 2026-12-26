import { rankLocal } from "../v6/semantic";
import { search, questionTerms, timed, inStyle, styles } from "../v6/search";
import { fits } from "./inventory";
import { label as labelForKit } from "./inventory";
import React, { useState } from "react";
import { Sparkles } from "lucide-react";
import { kit } from "./Gym";
import { candidates, selectDraft } from "./planner";
import { promptChoices } from "./discovery";
import { todayISO } from "../services/domain";
import type { WorkoutLog, Exercise, ProgrammeExercise } from "../types";
import { getCacheOwner } from "../services/cache";
const examples = [
  "Chest at home, 4 exercises",
  "Back and biceps, dumbbells only",
  "Legs and core, 30 minutes",
  "MMA upper body using Viking press, cables and dumbbells I haven’t used in three weeks",
];
export function Prompt({
  exercises,
  logs,
  open,
}: {
  exercises: Exercise[];
  logs: WorkoutLog[];
  open: (name: string, selected: ProgrammeExercise[]) => void;
}) {
  const [prompt, set] = useState(""),
    [busy, wait] = useState(false),
    [message, say] = useState(""),
    [draft, show] = useState<ProgrammeExercise[]>([]),
    [title, label] = useState("");
  const [swaps, offer] = useState<ProgrammeExercise[]>([]);
  const inventory = kit();
  function swap(row: ProgrammeExercise) {
    const target = (id: string) =>
      exercises.find((e) => e.exercise_id === id)?.target;
    const next = swaps.find(
      (s) =>
        target(s.exercise_id) &&
        target(s.exercise_id) === target(row.exercise_id),
    );
    if (!next) {
      say(
        "No more matching alternatives for " +
          row.name +
          ". Try a wider brief.",
      );
      return;
    }
    show(draft.map((d) => (d === row ? next : d)));
    offer([...swaps.filter((s) => s !== next), row]);
    say(
      "Swapped " +
        row.name +
        " for " +
        next.name +
        " · " +
        target(next.exercise_id),
    );
  }
  function edit(value: string) {
    set(value);
    show([]);
    say("");
  }
  const [ai, setAI] = useState(false);
  async function build() {
    const owner = getCacheOwner();
    const brief = prompt
      .toLowerCase()
      .replace(
        /\b(one|two|three|four|five|six|seven|eight) (?=exercises|movements)/g,
        (_, n) =>
          String(
            "one two three four five six seven eight".split(" ").indexOf(n) + 1,
          ) + " ",
      );
    const style = styles
      .slice(1)
      .find(
        (x) =>
          brief.includes(x.toLowerCase()) ||
          (x === "Stretching" && brief.includes("stretch")),
      );
    const plan = candidates(
      brief,
      promptChoices(prompt, exercises, logs, todayISO()),
      inventory,
      style ? (e) => inStyle(e, style) : undefined,
    );
    show([]);
    say("");
    if (style) plan.title = style;
    else if (!plan.pool.length && !plan.missing.length) {
      const available = promptChoices(
        prompt,
        exercises,
        logs,
        todayISO(),
      ).filter((e) => fits(e, inventory));
      const rows = search(available, questionTerms(brief)).rows;
      plan.pool = rows.slice(0, 32);
      plan.title = style || prompt.trim();
      plan.targets = [];
      plan.matchKeys = [];
      plan.missing = [];
    }
    if (!plan.pool.length || plan.missing.length) {
      say(
        "No matching exercises for " +
          (plan.missing.join(", ") || "that brief") +
          ". Try a muscle group or check My gym.",
      );
      return;
    }
    wait(true);
    let order: number[] = [],
      source = "Local draft";
    try {
      if (ai) {
        say("Ranking on this device…");
        order = await rankLocal(prompt, plan.pool);
        source = "On-device AI draft";
      }
    } catch {
      source = "Local draft · model download failed";
    } finally {
      wait(false);
    }
    if (owner !== getCacheOwner()) return;
    function details(x: ProgrammeExercise) {
      const item = plan.pool.find((e) => e.exercise_id === x.exercise_id)!;
      return timed(item)
        ? { ...x, planned_reps: "20 sec", planned_sets: 1 }
        : { ...x, notes: "Rest 60 s" };
    }
    const selected = selectDraft(plan, order).map(details);
    offer(
      selectDraft({ ...plan, count: plan.pool.length }, order)
        .map(details)
        .filter((x) => !selected.some((y) => y.exercise_id === x.exercise_id)),
    );
    show(selected);
    label(plan.title);
    say(
      source +
        " · " +
        selected.length +
        " exercises" +
        (selected.length < plan.count ? " (all available matches)" : "") +
        ". Review the movements and suggested sets and reps. Choose your own weights.",
    );
  }
  return (
    <section className="five tile5 prompt5">
      <h3>
        <Sparkles size={19} /> Session brief
      </h3>
      <textarea
        rows={2}
        maxLength={500}
        disabled={busy}
        aria-label="Describe your workout"
        placeholder="Build me a chest workout using my home gym…"
        value={prompt}
        onChange={(e) => edit(e.target.value)}
      />
      {!draft.length && (
        <div className="ideas5">
          {examples.map((x) => (
            <button disabled={busy} key={x} onClick={() => edit(x)}>
              {x}
            </button>
          ))}
        </div>
      )}
      <details>
        <summary>Home gym · {inventory.length} equipment types</summary>
        <p>
          {inventory.map(labelForKit).join(", ")}. Edit in My gym. Check any
          extra accessories before training.
        </p>
      </details>
      <label>
        <input
          type="checkbox"
          style={{ width: 20 }}
          checked={ai}
          disabled={busy}
          onChange={(e) => setAI(e.target.checked)}
        />{" "}
        Rank with on-device AI · optional first-use model download over Wi-Fi
      </label>
      <button
        className="hot5"
        disabled={!prompt.trim() || busy}
        onClick={build}
      >
        {busy ? "Building workout…" : "Build my workout"}
      </button>
      <small role="status">
        {message || "Uses your equipment and training history on this device."}
      </small>
      {draft.length > 0 && (
        <>
          <strong>{title}</strong>
          {draft.map((e) => (
            <div className="line5" key={e.exercise_id}>
              <span>
                {e.name}
                <small>
                  {
                    exercises.find((x) => x.exercise_id === e.exercise_id)
                      ?.equipment
                  }
                </small>
                <small>
                  {(() => {
                    const last = logs
                      .filter(
                        (l) => l.completed && l.exercise_id === e.exercise_id,
                      )
                      .sort((a, b) => b.date.localeCompare(a.date))[0];
                    return last
                      ? "Last logged · " + last.date
                      : "New to your log";
                  })()}
                </small>
              </span>
              <b style={{ whiteSpace: "nowrap" }}>
                {e.planned_sets} × {e.planned_reps || "set time"}
              </b>
              {swaps.length > 0 && (
                <button aria-label={"Swap " + e.name} onClick={() => swap(e)}>
                  Swap
                </button>
              )}
            </div>
          ))}
          <button className="hot5" onClick={() => open(title, draft)}>
            Review &amp; edit workout
          </button>
        </>
      )}
    </section>
  );
}
