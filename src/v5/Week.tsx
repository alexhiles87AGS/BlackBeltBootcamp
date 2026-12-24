import { fits } from "../v5/inventory";
import React, { useState } from "react";
import { kit, assist } from "./Gym";
import { getCacheOwner, storage, setStorage } from "../services/cache";
import type { Exercise } from "../types";
const days = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];
type DraftDay = { day: string; moves: string[] };
export function WeekDraft({
  exercises,
  open,
}: {
  exercises: Exercise[];
  open: (label: string, items: Exercise[]) => void;
}) {
  const [selected, choose] = useState([
    "Monday",
    "Tuesday",
    "Thursday",
    "Saturday",
  ]);
  const [prompt, set] = useState("Strength using home equipment");
  const [week, show] = useState<DraftDay[]>(() => storage("draft_week", []));
  const [busy, wait] = useState(false),
    [message, say] = useState("");
  const owner = getCacheOwner();
  async function prepare(ai: boolean) {
    wait(true);
    say("");
    try {
      const gear = kit();
      const pool = exercises.filter(
        (e) => fits(e, gear) && !e.archived && !e.is_archived,
      );
      const terms = prompt
        .toLowerCase()
        .split(/\W+/)
        .filter((x) => x.length > 2);
      const score = (e: Exercise) =>
        terms.filter((t) =>
          (e.name + " " + e.body_part + " " + e.target)
            .toLowerCase()
            .includes(t),
        ).length;
      const byTarget = new Map<string, Exercise[]>();
      for (const e of pool.sort((a, b) => score(b) - score(a)))
        byTarget.set(e.target, [...(byTarget.get(e.target) || []), e]);
      const items = Array.from({ length: 10 }, (_, i) =>
        [...byTarget.values()].map((g) => g[i]).filter(Boolean),
      )
        .flat()
        .slice(0, 90);
      if (!items.length) throw Error("Check the home equipment selection.");
      const schedule = days.filter((d) => selected.includes(d));
      const groups = ai
        ? await assist({
            mode: "plan",
            prompt,
            days: schedule,
            items: items.map((e) => e.name),
          })
        : schedule.map((_, i) =>
            Array.from({ length: 5 }, (_, j) => (i * 5 + j) % items.length),
          );
      if (getCacheOwner() !== owner) return;
      const result = schedule.map((day, i) => ({
        day,
        moves: [
          ...new Set<string>(
            groups[i]
              ?.map((n: number) => items[n]?.exercise_id)
              .filter(Boolean) || [],
          ),
        ],
      }));
      if (result.some((d) => !d.moves.length))
        throw Error("No full draft available. Try a different brief.");
      show(result);
      setStorage("draft_week", result);
    } catch (e) {
      say(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <details className="five tile5">
      <summary>Draft a training week</summary>
      <p>
        Choose training days. Local suggestions use equipment and keyword
        matches. AI sends only the brief, selected days and exercise names.
        Leave out personal details.
      </p>
      <div className="duo5">
        {days.map((d) => (
          <button
            key={d}
            aria-pressed={selected.includes(d)}
            onClick={() =>
              choose(
                selected.includes(d)
                  ? selected.filter((x) => x !== d)
                  : [...selected, d],
              )
            }
          >
            {d}
          </button>
        ))}
      </div>
      <input
        maxLength={500}
        aria-label="Training brief"
        value={prompt}
        onChange={(e) => set(e.target.value)}
      />
      <div className="duo5">
        <button
          disabled={!selected.length || busy}
          onClick={() => prepare(false)}
        >
          Local draft
        </button>
        <button
          disabled={!selected.length || busy || !prompt.trim()}
          onClick={() => prepare(true)}
        >
          Draft with AI
        </button>
      </div>
      <p role="status">
        {busy
          ? "Preparing draft…"
          : message ||
            "Check each exercise, set the loads and approve each workout before assignment."}
      </p>
      {week.map((d) => {
        const items = d.moves
          .map((id) => exercises.find((e) => e.exercise_id === id))
          .filter(Boolean);
        return (
          <div key={d.day}>
            <strong>{d.day}</strong>
            <p>{items.map((e) => e.name).join(" · ")}</p>
            <button
              disabled={items.length !== d.moves.length}
              onClick={() => open(d.day, items)}
            >
              Review {d.day}
            </button>
          </div>
        );
      })}
    </details>
  );
}
