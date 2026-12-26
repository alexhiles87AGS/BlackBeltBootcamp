import { LoadTool } from "../v6/LoadTool";
import { search as findNames } from "../v6/search";
import { Coach } from "../next/Coach";
import React, { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { storage, setStorage } from "../services/cache";
import { homeKit, plates, records, week } from "./domain";
import { todayISO } from "../services/domain";
import type { Exercise, WorkoutLog, CalendarEvent } from "../types";
import { supabase } from "../supabaseClient";
import {
  atStation,
  groups,
  equipment,
  label,
  upgrade,
  fits,
} from "./inventory";
export const kit = () =>
  storage<string[]>("v5kit2", null) ??
  upgrade(storage<string[]>("v5kit", null));
export const station = () =>
  new URLSearchParams(location.search).get("station");
export function Gym({
  exercises,
  logs,
  events,
  onPlay,
  notes,
}: {
  exercises: Exercise[];
  logs: WorkoutLog[];
  events: CalendarEvent[];
  onPlay: (e: Exercise) => void;
  notes: any[];
}) {
  const [gear, setGear] = useState(kit),
    [place, pick] = useState(station() || "smith machine"),
    [search, Q] = useState("");
  const [query, ask] = useState("");
  const extra = [...new Set([...gear, ...exercises.map(equipment)])].filter(
    (k) => k !== "barbell" && !homeKit.includes(k),
  );
  function change(next: string[]) {
    setGear(next);
    setStorage("v5kit2", next);
  }
  const matches = findNames(
    exercises.filter((e) => atStation(e, place) && fits(e, gear)),
    search,
  ).rows;
  const sorted = [...logs].sort((a, b) => b.date.localeCompare(a.date));
  const history = (l: WorkoutLog) =>
    l.date +
    " · " +
    l.sets
      .filter((s) => s.completed)
      .map((s) =>
        [s.multiGymPin ? "Position "+s.multiGymPin : s.weight ? s.weight + " kg" : "", s.reps].filter(Boolean).join(" × "),
      )
      .join(", ");
  const q = query.toLowerCase();
  return (
    <div className="five">
      <section className="tile5">
        <h3>Training assistant</h3>
        <small>Search your history and exercise library on this device.</small>
        <input
          type="search"
          placeholder="What did I lift for bench press?"
          aria-label="Ask about training"
          value={query}
          onChange={(e) => ask(e.target.value)}
        />
        <div className="line5">
          {["Today", "Last class", "Progress"].map((x) => (
            <button key={x} onClick={() => ask(x)}>
              {x}
            </button>
          ))}
        </div>
        <Coach
          onPlay={onPlay}
          key={query + gear.join()}
          exercises={exercises}
          gear={gear}
          logs={sorted}
          question={query}
        />
        {q && /today|class|bjj journal|last journal|progress|month/.test(q) && (
          <div role="status">
            {q.includes("today")
              ? events
                  .filter((e) => e.date === todayISO())
                  .map((e) => e.title + " · " + e.status)
                  .join(", ") || "No sessions today"
              : /class|bjj|journal/.test(q)
                ? notes.find(
                    (n) =>
                      n.kind === "Journal" &&
                      (!q.includes("bjj") || /bjj/i.test(n.title + n.detail)),
                  )?.detail || "No matching journal entry"
                : /progress|month/.test(q)
                  ? week(events).filter((e) => e.status === "completed")
                      .length +
                    " sessions completed this week. " +
                    (records(logs)[0] || "")
                  : null}
          </div>
        )}
      </section>
      <details className="tile5">
        <summary>Home gym · {gear.length} equipment types</summary>
        <small>
          {gear.length} selected · Changes apply to this profile on this device.
        </small>
        {Object.entries({
          ...groups,
          "Other equipment": Object.fromEntries(extra.map((k) => [k, k])),
        }).map(([group, entries]) => {
          const ids = Object.keys(entries);
          return (
            ids.length > 0 && (
              <details key={group}>
                <summary>
                  {group} · {ids.filter((k) => gear.includes(k)).length}/
                  {ids.length}
                </summary>
                {ids.map((x) => (
                  <label className="line5" key={x}>
                    {label(x)}
                    <input
                      type="checkbox"
                      checked={gear.includes(x)}
                      onChange={() =>
                        change(
                          gear.includes(x)
                            ? gear.filter((y) => y !== x)
                            : [...gear, x],
                        )
                      }
                    />
                  </label>
                ))}
              </details>
            )
          );
        })}
        <button
          onClick={() => {
            if (
              confirm(
                "Restore the home gym equipment list for this profile on this device?",
              )
            )
              change([...homeKit]);
          }}
        >
          Restore home gym defaults
        </button>
        <label>
          Station
          <select
            aria-label="Station"
            value={place}
            onChange={(e) => {
              pick(e.target.value);
              Q("");
            }}
          >
            {[...new Set([place, ...gear])].map((x) => (
              <option key={x} value={x}>
                {label(x)}
              </option>
            ))}
          </select>
        </label>
        <div className="qr5">
          <QRCodeSVG
            value={location.origin + "/?station=" + encodeURIComponent(place)}
            size={112}
            marginSize={4}
          />
          <strong>{label(place)}</strong>
          <button onClick={() => window.print()}>Print station label</button>
        </div>
        {notes
          .filter(
            (n) =>
              n.kind === "Setup" &&
              n.title.toLowerCase().includes(place.toLowerCase()),
          )
          .map((n) => (
            <p key={n.id}>
              {n.detail}{" "}
              {n.link && (
                <a href={n.link} target="_blank" rel="noreferrer">
                  Setup video
                </a>
              )}
            </p>
          ))}
        <input
          type="search"
          aria-label="Station exercises"
          placeholder="Find a movement"
          value={search}
          onChange={(e) => Q(e.target.value)}
        />
        {matches.map((e) => {
          const last = sorted.find(
            (l) =>
              l.exercise_id === e.exercise_id ||
              e.previousIds?.includes(l.exercise_id),
          );
          return (
            <details key={e.exercise_id}>
              <summary>{e.name}</summary>
              {last && <b>{history(last)}</b>}
              <p>{e.instructions?.join(" ") || e.description}</p>
              {(e.video_url || e.video_path) && (
                <button onClick={() => onPlay(e)}>Watch demo</button>
              )}
            </details>
          );
        })}
        {!matches.length && (
          <p>
            No direct matches. For accessories, select the main machine or bar.
          </p>
        )}
      </details>
      <LoadTool />
    </div>
  );
}
export async function assist(body: object) {
  if (!supabase) throw Error("Sign in first");
  const { data, error } = await supabase.functions.invoke(
    "training-assistant",
    { body },
  );
  if (error || !data?.result)
    throw Error(
      "Assistant unavailable. Check the function and model configuration.",
    );
  return data.result;
}
