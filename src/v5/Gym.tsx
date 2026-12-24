import React, { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { storage, setStorage } from "../services/cache";
import { homeKit, plates, records, week } from "./domain";
import { todayISO } from "../services/domain";
import type { Exercise, WorkoutLog, CalendarEvent } from "../types";
import { supabase } from "../supabaseClient";
export const equipment = (e: Exercise) =>
  (e.equipment || "body weight").toLowerCase();
export const kit = () => storage("v5kit", homeKit);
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
    [place, pick] = useState(station() || "barbell"),
    [total, T] = useState("60"),
    [bar, B] = useState("20");
  const [stock, S] = useState(() => storage("pairs", "20,15,10,5,2.5,1.25"));
  const [stack, C] = useState(() => storage("v5stack", "")),
    [search, Q] = useState("");
  const [query, ask] = useState("");
  const pairs = plates(+total, +bar, stock);
  const matches = exercises.filter(
    (e) =>
      equipment(e) === place &&
      e.name.toLowerCase().includes(search.toLowerCase()),
  );
  const sorted = [...logs].sort((a, b) => b.date.localeCompare(a.date));
  const q = query.toLowerCase(),
    found = exercises.filter((e) =>
      q
        .split(/\s+/)
        .filter(
          (x) =>
            x.length > 2 &&
            ![
              "what",
              "can",
              "last",
              "time",
              "the",
              "did",
              "how",
              "for",
              "use",
              "lift",
              "instead",
              "swap",
              "with",
              "does",
              "work",
              "muscles",
              "are",
              "this",
              "exercise",
            ].includes(x),
        )
        .every((x) => e.name.toLowerCase().includes(x.replace(/[^a-z]/g, ""))),
    );
  const recent = sorted.find((l) =>
      found.some((e) => e.exercise_id === l.exercise_id),
    ),
    ex = found.find((e) => e.exercise_id === recent?.exercise_id) || found[0];
  const history = (l: WorkoutLog) =>
    l.date +
    " · " +
    (l.sets
      .filter((s) => s.completed)
      .map((s) => (s.weight ? s.weight + " kg × " : "") + (s.reps || "—"))
      .join(", ") || "No numbers");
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
        {q && (
          <div role="status">
            {q.includes("today") ? (
              events
                .filter((e) => e.date === todayISO())
                .map((e) => e.title + " · " + e.status)
                .join(", ") || "No sessions today"
            ) : /class|bjj|journal/.test(q) ? (
              notes.find(
                (n) =>
                  n.kind === "Journal" &&
                  (!q.includes("bjj") || /bjj/i.test(n.title + n.detail)),
              )?.detail || "No matching journal entry"
            ) : /progress|month/.test(q) ? (
              week(events).filter((e) => e.status === "completed").length +
              " sessions completed this week. " +
              (records(logs)[0] || "")
            ) : ex ? (
              <>
                <b>{ex.name}</b>
                <p>
                  {recent ? history(recent) : "No previous log"} · {ex.target}
                </p>
                <p>{ex.instructions?.join(" ") || ex.description}</p>Available
                alternatives ·{" "}
                {exercises
                  .filter(
                    (e) =>
                      e.target === ex.target &&
                      e !== ex &&
                      gear.includes(equipment(e)),
                  )
                  .slice(0, 3)
                  .map((e) => e.name)
                  .join(", ") || "None found"}
              </>
            ) : (
              "Try the exercise name alone."
            )}
          </div>
        )}
      </section>
      <section className="tile5">
        <h3>Home gym</h3>
        <details>
          <summary>Equipment available · {gear.length}</summary>
          {[...new Set([...homeKit, ...exercises.map(equipment)])].map((x) => (
            <label className="line5" key={x}>
              {x}
              <input
                type="checkbox"
                checked={gear.includes(x)}
                onChange={() => {
                  const g = gear.includes(x)
                    ? gear.filter((y) => y !== x)
                    : [...gear, x];
                  setGear(g);
                  setStorage("v5kit", g);
                }}
              />
            </label>
          ))}
        </details>
        <label>
          Station
          <select
            value={place}
            onChange={(e) => {
              pick(e.target.value);
              Q("");
            }}
          >
            {[...new Set([place, ...gear])].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <div className="qr5">
          <QRCodeSVG
            value={location.origin + "/?station=" + encodeURIComponent(place)}
            size={112}
            marginSize={4}
          />
          <strong>{place}</strong>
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
        {matches.slice(0, 10).map((e) => {
          const last = sorted.find((l) => l.exercise_id === e.exercise_id);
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
      </section>
      <section className="tile5">
        <h3>Plate calculator</h3>
        <div className="duo5">
          <label>
            Total kg
            <input
              type="number"
              value={total}
              onChange={(e) => T(e.target.value)}
            />
          </label>
          <label>
            Bar kg
            <input
              type="number"
              value={bar}
              onChange={(e) => B(e.target.value)}
            />
          </label>
        </div>
        <label>
          Available pairs in kg · enter each pair once
          <input
            value={stock}
            onChange={(e) => {
              S(e.target.value);
              setStorage("pairs", e.target.value);
            }}
          />
        </label>
        <strong>
          {bar && total && pairs
            ? pairs.length
              ? "Each side · " + pairs.join(" + ") + " kg"
              : "Empty bar"
            : "No exact combination"}
        </strong>
        <h3>Cable stack</h3>
        <label>
          Verified kg at each pin, separated by commas
          <input
            placeholder="Enter your machine’s values"
            value={stack}
            onChange={(e) => {
              C(e.target.value);
              setStorage("v5stack", e.target.value);
            }}
          />
        </label>
        <p>
          {stack && +total > 0 && stack.split(",").some((x) => +x === +total)
            ? "For " +
              total +
              " kg use pin " +
              (1 + stack.split(",").findIndex((x) => +x === +total))
            : "No verified pin for this total."}
        </p>
      </section>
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
