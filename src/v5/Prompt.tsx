import { label as labelForKit } from "./inventory";
import React, { useState } from "react";
import { Sparkles } from "lucide-react";
import { assist, kit } from "./Gym";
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
  const inventory = kit();
  function edit(value: string) {
    set(value);
    show([]);
    say("");
  }
  async function build() {
    const owner = getCacheOwner();
    const plan = candidates(
      prompt,
      promptChoices(prompt, exercises, logs, todayISO()),
      inventory,
    );
    show([]);
    say("");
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
      source = "Local draft · AI unavailable";
    try {
      const ranked = await Promise.race([
        assist({
          mode: "rank",
          prompt: prompt.trim(),
          items: plan.pool.map((e) =>
            [e.name, e.target, e.equipment]
              .filter(Boolean)
              .join(" · ")
              .slice(0, 195),
          ),
        }),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error("Timeout")), 12000),
        ),
      ]);
      if (
        Array.isArray(ranked) &&
        ranked.some((n) => Number.isInteger(n) && plan.pool[n])
      ) {
        order = ranked;
        source = "AI-ranked draft";
      }
    } catch {
      /* Keep the equipment-filtered recommendations available offline. */
    } finally {
      wait(false);
    }
    if (owner !== getCacheOwner()) return;
    const selected = selectDraft(plan, order);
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
        <Sparkles size={19} /> AI workout builder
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
      <button
        className="hot5"
        disabled={!prompt.trim() || busy}
        onClick={build}
      >
        {busy ? "Building workout…" : "Build my workout"}
      </button>
      <small role="status">
        {message ||
          "Only your prompt and matching exercise descriptions go to the AI service. Leave out personal details."}
      </small>
      {draft.length > 0 && (
        <>
          <strong>{title}</strong>
          {draft.map((e) => (
            <div className="line5" key={e.exercise_id}>
              <span>{e.name}</span>
              <b style={{ whiteSpace: "nowrap" }}>
                {e.planned_sets} × {e.planned_reps || "set time"}
              </b>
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
