import React, { useState } from "react";
import { fits } from "./inventory";
import { assist, kit } from "./Gym";
import { getCacheOwner } from "../services/cache";
import { todayISO } from "../services/domain";
import { days, dates, split } from "../next/split";
import { prescription } from "../next/split";
import type { ProgrammeExercise, Exercise } from "../types";
type Day = {
  day: string;
  focus: string;
  items: ProgrammeExercise[];
  missing: string[];
};
export function WeekDraft({
  exercises,
  recipient,
  profileKey,
  picker,
  occupied,
  expanded,
  schedule,
  coach,
}: {
  exercises: Exercise[];
  recipient?: string;
  profileKey: string;
  picker?: React.ReactNode;
  expanded: boolean;
  occupied: (date: string, time: string) => string | undefined;
  coach: boolean;
  schedule: (rows: (Day & { date: string })[], time: string) => Promise<string>;
}) {
  const key = "week54:" + getCacheOwner() + ":" + profileKey;
  const cache = React.useMemo(() => {
    try {
      return JSON.parse(sessionStorage.getItem(key) || "null");
    } catch {
      return null;
    }
  }, [key]);
  const [editing, edit] = useState("");
  const [selected, choose] = useState<string[]>(
    cache?.selected ?? ["Monday", "Tuesday", "Thursday", "Saturday"],
  );
  const [prompt, set] = useState<string>(
    cache?.prompt ?? "Strength using home equipment",
  );
  const [week, show] = useState<Day[]>(cache?.week ?? []);
  const [start, from] = useState<string>(cache?.start ?? todayISO()),
    [time, at] = useState<string>(cache?.time ?? "18:00"),
    [weeks, repeat] = useState<number>(cache?.weeks ?? 1);
  const [busy, wait] = useState(false),
    [message, say] = useState("");
  const owner = getCacheOwner();
  React.useEffect(() => {
    if (owner === getCacheOwner())
      try {
        sessionStorage.setItem(
          key,
          JSON.stringify({ selected, prompt, week, start, time, weeks }),
        );
      } catch {}
  }, [key, owner, selected, prompt, week, start, time, weeks]);
  React.useEffect(() => {
    say("");
  }, [recipient, time, weeks, start, prompt, selected]);
  function revise(day: string, items: ProgrammeExercise[]) {
    say("");
    show((prev) => prev.map((d) => (d.day === day ? { ...d, items } : d)));
  }
  const calendar = start ? dates(start, selected, weeks) : [];
  async function prepare(ai: boolean) {
    if (week.length && !confirm("Replace the current week and its edits?"))
      return;
    edit("");
    wait(true);
    say("");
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
          items: d.moves.map((id) =>
            prescription(pool.find((e) => e.exercise_id === id)!),
          ),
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
          " sessions for " +
          (recipient || "my calendar") +
          " at " +
          time +
          "? Occupied slots will be skipped.",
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
    <details open={expanded || undefined} className="five tile5 next53">
      <summary>Draft a training week</summary>
      <p>
        Adult strength template · choose 2–4 days. Two or three use full body
        sessions. Four alternate upper and lower. Leave recovery time between
        similar sessions.
      </p>
      <fieldset disabled={busy} style={{ border: 0, padding: 0, minWidth: 0 }}>
        {picker}
        <div className="duo5">
          {days.map((d) => (
            <button
              key={d}
              aria-pressed={selected.includes(d)}
              onClick={() => {
                if (
                  week.length &&
                  !confirm(
                    "Changing training days clears the current week. Continue?",
                  )
                )
                  return;
                show([]);
                edit("");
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
          {week.length
            ? "Brief for the next draft"
            : "Prefer these exercises or equipment"}
          <input
            aria-label="Training brief"
            maxLength={500}
            value={prompt}
            onChange={(e) => {
              set(e.target.value);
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
              {coach
                ? "Check equipment, loads and recovery before assigning."
                : "Check loads and hold times with your coach."}{" "}
              Edits apply to each repeat.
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
                  aria-expanded={editing === d.day}
                  onClick={() => edit(editing === d.day ? "" : d.day)}
                >
                  {editing === d.day ? "Done · " : "Review "}
                  {d.day}
                </button>
                {editing === d.day && (
                  <div className="dayEditor">
                    {d.items.map((item, i) => (
                      <div key={item.exercise_id}>
                        <b>{item.name}</b>
                        <div className="duo5">
                          <label>
                            Sets
                            <input
                              type="number"
                              min={1}
                              max={20}
                              value={item.planned_sets || ""}
                              onChange={(e) =>
                                revise(
                                  d.day,
                                  d.items.map((r, n) =>
                                    n === i
                                      ? {
                                          ...r,
                                          planned_sets: Number(e.target.value),
                                        }
                                      : r,
                                  ),
                                )
                              }
                            />
                          </label>
                          <label>
                            Reps or time
                            <input
                              maxLength={40}
                              value={item.planned_reps || ""}
                              onChange={(e) =>
                                revise(
                                  d.day,
                                  d.items.map((r, n) =>
                                    n === i
                                      ? { ...r, planned_reps: e.target.value }
                                      : r,
                                  ),
                                )
                              }
                            />
                          </label>
                          <button
                            disabled={!i}
                            onClick={() => {
                              const next = [...d.items];
                              next.splice(i, 1);
                              next.splice(i - 1, 0, item);
                              revise(d.day, next);
                            }}
                          >
                            Move up
                          </button>
                          <button
                            onClick={() =>
                              revise(
                                d.day,
                                d.items.filter((_, n) => n !== i),
                              )
                            }
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ))}
                    <label>
                      Add exercise
                      <select
                        value=""
                        onChange={(e) => {
                          const move = exercises.find(
                            (x) => x.exercise_id === e.target.value,
                          );
                          if (move)
                            revise(d.day, [...d.items, prescription(move)]);
                        }}
                      >
                        <option value="">Choose exercise</option>
                        {exercises
                          .filter(
                            (e) =>
                              !e.archived &&
                              !e.is_archived &&
                              !d.items.some(
                                (x) => x.exercise_id === e.exercise_id,
                              ),
                          )
                          .map((e) => (
                            <option key={e.exercise_id} value={e.exercise_id}>
                              {e.name}
                            </option>
                          ))}
                      </select>
                    </label>
                  </div>
                )}
              </div>
            ))}
            <details open>
              <summary>
                {calendar.length} planned dates · {recipient || "My calendar"}
              </summary>
              {calendar.map((x) => (
                <p key={x.date}>
                  {x.day} · {x.date} · {time}{" "}
                  {occupied(x.date, time)
                    ? " · Occupied · " + occupied(x.date, time)
                    : " · Available"}
                </p>
              ))}
            </details>
            <button
              className="hot5"
              disabled={
                !time ||
                start < todayISO() ||
                (!!picker && !recipient) ||
                week.some(
                  (d) =>
                    !d.items.length ||
                    d.items.some(
                      (i) =>
                        !Number.isInteger(i.planned_sets) ||
                        Number(i.planned_sets) < 1 ||
                        Number(i.planned_sets) > 20,
                    ),
                )
              }
              onClick={save}
            >
              {recipient
                ? "Assign schedule to " + recipient
                : "Add full schedule to my calendar"}
            </button>
          </>
        )}
      </fieldset>
      <p role="status">{busy ? "Working…" : message}</p>
    </details>
  );
}
