import React, { useState } from "react";
import type { Exercise, WorkoutLog } from "../types";
import { candidates } from "../v5/planner";
import { fits } from "../v5/inventory";
import { assist } from "../v5/Gym";
import { getCacheOwner } from "../services/cache";
export function Coach({
  exercises,
  logs,
  gear,
  question,
}: {
  exercises: Exercise[];
  logs: WorkoutLog[];
  gear: string[];
  question: string;
}) {
  const [busy, wait] = useState(false),
    [message, say] = useState(""),
    [results, show] = useState<Exercise[]>([]);
  async function find() {
    const owner = getCacheOwner();
    const plan = candidates(question, exercises, gear);
    const pool = plan.pool.length
      ? plan.pool
      : exercises
          .filter(
            (e) =>
              fits(e, gear) &&
              question
                .toLowerCase()
                .split(/\W+/)
                .some((w) => w.length >= 4 && e.name.toLowerCase().includes(w)),
          )
          .slice(0, 16);
    if (!pool.length || plan.missing.length) {
      say("Try a muscle group and equipment you have selected.");
      return;
    }
    wait(true);
    try {
      const order = await Promise.race([
        assist({
          mode: "rank",
          prompt: question,
          items: pool.map((e) =>
            [e.name, e.target, e.equipment].join(" · ").slice(0, 190),
          ),
        }),
        new Promise((_, reject) => setTimeout(reject, 12000)),
      ]);
      if (owner !== getCacheOwner()) return;
      const ranked = order
        .filter((n) => Number.isInteger(n) && pool[n])
        .map((n) => pool[n]);
      if (!ranked.length) throw Error();
      show(ranked.slice(0, 3));
      say("AI matches · recent training added on this device");
    } catch {
      show(pool.slice(0, 3));
      say("AI unavailable · local suggestions");
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <button
        disabled={busy || !question.trim() || question.length > 500}
        onClick={find}
      >
        {busy ? "Finding matches…" : "Find exercises with AI"}
      </button>
      <small>
        Only your question and matching exercise descriptions are sent. Leave
        out personal details. Your history stays here.
      </small>
      <strong role="status">{message}</strong>
      {results.map((e) => {
        const recent = logs
          .filter(
            (l) =>
              l.completed &&
              (l.exercise_id === e.exercise_id ||
                e.previousIds?.includes(l.exercise_id)),
          )
          .slice(0, 2);
        return (
          <details key={e.exercise_id}>
            <summary>{e.name}</summary>
            <p>
              {e.target} · {e.equipment}
            </p>
            {recent.length
              ? recent.map((l) => (
                  <p key={l.id}>
                    {l.date} ·{" "}
                    {l.sets
                      .filter((s) => s.completed)
                      .map(
                        (s) => (s.weight || "–") + " kg × " + (s.reps || "–"),
                      )
                      .join(", ") || "Session logged"}
                  </p>
                ))
              : "No recent completed sets"}
            <p>{e.instructions?.join(" ") || e.description}</p>
          </details>
        );
      })}
    </>
  );
}
