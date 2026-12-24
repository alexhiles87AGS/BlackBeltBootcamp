import React, { useState } from "react";
import { fits } from "./inventory";
import { assist, kit } from "./Gym";
import { getCacheOwner } from "../services/cache";
import { todayISO } from "../services/domain";
import { days, dates, split } from "../next/split";
import type { Exercise } from "../types";
type Day = { day: string; focus: string; items: Exercise[]; missing: string[] };
export function WeekDraft({
  exercises,
  open,
  schedule,
  coach,
}: {
  exercises: Exercise[];
  open: (label: string, items: Exercise[]) => void;
  coach: boolean;
  schedule: (rows: (Day & { date: string })[], time: string) => Promise<string>;
}) {
  const [selected, choose] = useState([
    "Monday",
    "Tuesday",
    "Thursday",
    "Saturday",
  ]);
  const [prompt, set] = useState("Strength using home equipment");
  const [week, show] = useState<Day[]>([]);
  const [start, from] = useState(todayISO()),
    [time, at] = useState("18:00"),
    [weeks, repeat] = useState(1);
  const [busy, wait] = useState(false),
    [message, say] = useState("");
  const owner = getCacheOwner();
  const calendar = start ? dates(start, selected, weeks) : [];
  async function prepare(ai: boolean) {
    wait(true);
    say("");
    show([]);
    try {
      const gear = kit();
      const pool = exercises.filter(
        (e) => fits(e, gear) && !e.archived && !e.is_archived,
      );
      const order = calendar.slice(0, selected.length).map((d) => d.day);
      const base = split(pool, order.length, prompt);
      const ids = [...new Set(base.flatMap((x) => x.moves))];
      const options = [
        ...ids.map((id) => pool.find((e) => e.exercise_id === id)!),
        ...pool.filter(
          (e) =>
            !ids.includes(e.exercise_id) &&
            /squat|press|row|plank|deadlift|curl|pulldown|lunge|raise/i.test(
              e.name,
            ),
        ),
      ].slice(0, 90);
      let preferred: string[][] = [];
      if (ai)
        try {
          const result = await Promise.race([
            assist({
              mode: "plan",
              days: order,
              prompt,
              items: options.map((e) => e.name.slice(0, 190)),
            }),
            new Promise((_, reject) => setTimeout(reject, 15000)),
          ]);
          preferred = order.map((_, i) =>
            Array.isArray(result?.[i])
              ? result[i]
                  .filter(Number.isInteger)
                  .map((n) => options[n]?.exercise_id)
                  .filter(Boolean)
              : [],
          );
        } catch {
          preferred = [];
        }
      if (owner !== getCacheOwner()) return;
      const plan = split(pool, order.length, prompt, preferred);
      const applied = plan.some((d, i) =>
        d.moves.some((id) => preferred[i]?.includes(id)),
      );
      say(
        ai
          ? applied
            ? "AI selections with local movement checks."
            : "Local draft · no usable AI selection."
          : "Local draft",
      );
      show(
        plan.map((d, i) => ({
          ...d,
          day: order[i],
          items: d.moves.map((id) => pool.find((e) => e.exercise_id === id)!),
        })),
      );
    } finally {
      wait(false);
    }
  }
  async function save() {
    if (
      !confirm(
        "Add " +
          calendar.length +
          " sessions to your calendar? Existing time slots will be skipped.",
      )
    )
      return;
    wait(true);
    try {
      say(
        await schedule(
          calendar.map((d) => ({
            ...week.find((x) => x.day === d.day)!,
            ...d,
          })),
          time,
        ),
      );
    } catch {
      say("Interrupted. Check your calendar and Sync before retrying.");
    } finally {
      wait(false);
    }
  }
  return (
    <details className="five tile5 next53">
      <summary>Draft a training week</summary>
      <p>
        Adult strength template · choose 2–4 days. Two or three use full body
        sessions. Four alternate upper and lower. Leave recovery time between
        similar sessions.
      </p>
      <fieldset disabled={busy} style={{ border: 0, padding: 0, minWidth: 0 }}>
        <div className="duo5">
          {days.map((d) => (
            <button
              key={d}
              aria-pressed={selected.includes(d)}
              onClick={() => {
                show([]);
                say("");
                choose(
                  selected.includes(d)
                    ? selected.filter((x) => x !== d)
                    : [...selected, d],
                );
              }}
            >
              {d}
            </button>
          ))}
        </div>
        <div className="duo5">
          <label>
            Starting on
            <input
              type="date"
              min={todayISO()}
              value={start}
              onChange={(e) => {
                from(e.target.value);
                show([]);
              }}
            />
          </label>
          <label>
            Time
            <input
              type="time"
              value={time}
              onChange={(e) => at(e.target.value)}
            />
          </label>
        </div>
        <label>
          Repeat
          <select value={weeks} onChange={(e) => repeat(+e.target.value)}>
            {[1, 2, 3, 4].map((n) => (
              <option key={n} value={n}>
                {n} week{n > 1 ? "s" : ""}
              </option>
            ))}
          </select>
        </label>
        <label>
          Prefer these exercises or equipment
          <input
            aria-label="Training brief"
            maxLength={500}
            value={prompt}
            onChange={(e) => {
              set(e.target.value);
              show([]);
            }}
          />
        </label>
        {coach && (
          <small>
            AI receives your brief, days and exercise names only. Leave out
            personal details.
          </small>
        )}
        <div className="duo5">
          {(coach ? [false, true] : [false]).map((ai) => (
            <button
              key={String(ai)}
              disabled={
                selected.length < 2 ||
                selected.length > 4 ||
                !start ||
                start < todayISO() ||
                !prompt.trim()
              }
              onClick={() => prepare(ai)}
            >
              {ai ? "Draft with AI" : "Local draft"}
            </button>
          ))}
        </div>
        {week.length > 0 && (
          <>
            <p>
              Two sets of 8–12 reps per lift. Choose hold times and loads
              yourself. Review with your coach before training. Editing an
              individual day opens a separate workout.
            </p>
            {week.map((d) => (
              <div key={d.day}>
                <strong>
                  {d.day} · {d.focus}
                </strong>
                <p>{d.items.map((e) => e.name).join(" · ")}</p>
                {!!d.missing.length && (
                  <small>
                    Missing movements · {d.missing.join(", ")}. Check your
                    equipment.
                  </small>
                )}
                <button
                  disabled={!d.items.length}
                  onClick={() => open(d.day, d.items)}
                >
                  Review {d.day}
                </button>
              </div>
            ))}
            <details>
              <summary>{calendar.length} planned dates</summary>
              {calendar.map((x) => (
                <p key={x.date}>
                  {x.day} · {x.date} · {time}
                </p>
              ))}
            </details>
            <button
              className="hot5"
              disabled={!time || week.some((d) => d.items.length < 3)}
              onClick={save}
            >
              Add full schedule to my calendar
            </button>
          </>
        )}
      </fieldset>
      <p role="status">{busy ? "Working…" : message}</p>
    </details>
  );
}
