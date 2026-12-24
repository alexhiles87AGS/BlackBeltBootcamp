import { MuscleMap } from "./MuscleMap";
import React, { useMemo, useState } from "react";
import { Activity, ChevronLeft, ChevronRight, Trophy } from "lucide-react";
import { storage, setStorage } from "../services/cache";
import { todayISO, addDays, dayLabel, iso } from "../services/domain";
import { report, readiness, cues, type CheckIn } from "./intelligence";
import type { Exercise, CalendarEvent, WorkoutLog } from "../types";
import "./insight.css";
export const todayCheck = () => storage<CheckIn>("daily51", null);
export function Check() {
  const day = todayISO();
  const [c, set] = useState(todayCheck);
  const [open, show] = useState(false);
  const [draft, edit] = useState<CheckIn>(
    c?.day === day ? c : { day, energy: null, soreness: null, sleep: null },
  );
  const mode = readiness(c);
  return (
    <section className="five tile5 insight">
      <button aria-expanded={open} onClick={() => show(!open)}>
        <Activity size={18} />
        {mode === "unknown"
          ? "Daily check-in"
          : mode === "ready"
            ? "Ready to train"
            : mode === "steady"
              ? "Steady session"
              : "Recovery focus"}
        <ChevronRight size={18} />
      </button>
      {mode !== "unknown" && <p role="status">{cues[mode]}</p>}
      {open && (
        <>
          <p>How do you feel today? Only saved on this device.</p>
          {(["energy", "sleep", "soreness"] as const).map((key) => (
            <div key={key} role="group" aria-label={key}>
              <strong>{key[0].toUpperCase() + key.slice(1)}</strong>
              <div className="choices51">
                {(key === "soreness"
                  ? ["None", "Mild", "High"]
                  : key === "sleep"
                    ? ["Poor", "Fair", "Good"]
                    : ["Low", "Okay", "High"]
                ).map((v, i) => (
                  <button
                    key={v}
                    aria-pressed={draft[key] === i}
                    onClick={() => edit({ ...draft, [key]: i })}
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <button
            className="hot5"
            disabled={[draft.energy, draft.sleep, draft.soreness].includes(
              null,
            )}
            onClick={() => {
              const next = { ...draft, day };
              setStorage("daily51", next);
              set(next);
              show(false);
            }}
          >
            Save check-in
          </button>
        </>
      )}
    </section>
  );
}
export function Insight({
  events,
  logs,
  catalogue = [],
  name = "Your",
}: {
  events: CalendarEvent[];
  logs: WorkoutLog[];
  catalogue?: Exercise[];
  name?: string;
}) {
  const [offset, set] = useState(0),
    day = todayISO();
  const r = useMemo(
    () => report(events, logs, catalogue, iso(addDays(day, 7 * offset)), day),
    [events, logs, catalogue, offset, day],
  );
  const [selected, pick] = useState(""),
    [copied, copy] = useState(false);
  const summary = [
    name + " training week · " + r.start + " – " + r.end,
    r.done +
      " of " +
      r.total +
      " sessions · " +
      r.days +
      " active days · " +
      r.sets +
      " sets",
    ...Object.entries(r.disciplines).map(([k, v]) => k + " · " + v),
    ...r.wins,
  ].join("\n");
  return (
    <section className="five tile5 insight">
      <div className="line5">
        <button
          aria-label="Previous training report"
          onClick={() => {
            set(offset - 1);
            copy(false);
          }}
        >
          <ChevronLeft />
        </button>
        <div>
          <h3>{name} training week</h3>
          <small>
            {dayLabel(r.start)} – {dayLabel(r.end)}
          </small>
        </div>
        <button
          disabled={!offset}
          aria-label="Next training report"
          onClick={() => {
            set(offset + 1);
            copy(false);
          }}
        >
          <ChevronRight />
        </button>
      </div>
      <div className="choices51 metrics51">
        {[
          [r.done + "/" + r.total, "Attended"],
          [r.days, "Active days"],
          [r.sets, "Sets"],
        ].map(([v, k]) => (
          <div key={k}>
            <b>{v}</b>
            <small>{k}</small>
          </div>
        ))}
      </div>
      <h3>Fight & fitness balance</h3>
      {Object.entries(r.disciplines).map(([k, v]) => (
        <div className="split51" key={k}>
          <span>{k}</span>
          <progress aria-label={k} max={r.done || 1} value={v} />
          <b>{v}</b>
        </div>
      ))}
      {!!r.wins.length && (
        <div>
          <h3>
            <Trophy size={17} /> Personal bests
          </h3>
          {r.wins.map((w, i) => (
            <p key={i}>{w}</p>
          ))}
        </div>
      )}
      <h3>Days since training each muscle</h3>
      <p>
        Days since the last logged exercise for each area, as of{" "}
        {dayLabel(r.until)}. Training recency can’t tell you whether you’ve
        recovered.
      </p>
      <MuscleMap zones={r.zones} selected={selected} pick={pick} />
      <div className="choices51">
        {r.zones.map(({ label, age }) => (
          <button
            key={label}
            data-recent={age !== null && age < 2}
            aria-pressed={selected === label}
            onClick={() => pick(selected === label ? "" : label)}
          >
            {label}
            <small>
              {age === null ? "No log" : age === 0 ? "Same day" : age + "d ago"}
            </small>
          </button>
        ))}
      </div>
      {selected && (
        <p>
          {selected} ·{" "}
          {r.zones.find((z) => z.label === selected)?.age === null
            ? "Log a matching exercise to start tracking."
            : r.zones.find((z) => z.label === selected)?.age < 2
              ? "Recently trained. Consider another area if sore."
              : "Check how you feel before training this area."}
        </p>
      )}
      <details>
        <summary>Share weekly report</summary>
        <textarea
          aria-label="Weekly report"
          readOnly
          value={summary}
          rows={6}
          onFocus={(e) => e.target.select()}
        />
        <button
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(summary);
              copy(true);
            } catch {
              copy(false);
              alert("Select the report text and choose Copy.");
            }
          }}
        >
          {copied ? "Report copied" : "Copy weekly report"}
        </button>
      </details>
    </section>
  );
}
