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
    [total, T] = useState(() => storage<string>("plateTotal", "60")),
    [bar, B] = useState(() => storage<string>("plateBar", ""));
  const [stock, S] = useState(() => storage("pairs", ""));
  const [stack, C] = useState(() => storage("v5stack", "")),
    [search, Q] = useState("");
  const [query, ask] = useState("");
  const [saved, report] = useState("");
  const pairs =
    bar && +total - +bar <= 200 ? plates(+total, +bar, stock) : null;
  const extra = [...new Set([...gear, ...exercises.map(equipment)])].filter(
    (k) => k !== "barbell" && !homeKit.includes(k),
  );
  function change(next: string[]) {
    setGear(next);
    setStorage("v5kit2", next);
  }
  const [stackName, selectStack] = useState("v5stack");
  const matches = exercises.filter(
    (e) =>
      atStation(e, place) &&
      fits(e, gear) &&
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
      found.some(
        (e) =>
          e.exercise_id === l.exercise_id ||
          e.previousIds?.includes(l.exercise_id),
      ),
    ),
    ex =
      found.find(
        (e) =>
          e.exercise_id === recent?.exercise_id ||
          e.previousIds?.includes(recent?.exercise_id),
      ) || found[0];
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
        <Coach
          key={query + gear.join()}
          exercises={exercises}
          gear={gear}
          logs={sorted}
          question={query}
        />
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
                    (e) => e.target === ex.target && e !== ex && fits(e, gear),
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
      <section className="tile5">
        <h3>Plate calculator</h3>
        <p>
          Enter the total including the bar. For 60 kg with a 20 kg bar, load 20
          kg on each side. Include a pair twice if you own four of that plate.
        </p>
        <div className="duo5">
          <label>
            Total kg
            <input
              type="number"
              value={total}
              onChange={(e) => {
                T(e.target.value);
                report("");
              }}
            />
          </label>
          <label>
            Bar kg
            <input
              type="number"
              value={bar}
              onChange={(e) => {
                B(e.target.value);
                report("");
              }}
            />
          </label>
        </div>
        <label>
          Plates & bumpers · 200 kg combined maximum. Enter each available pair
          once in kg, separated by commas.
          <input
            value={stock}
            onChange={(e) => {
              S(e.target.value);
              report("");
            }}
          />
        </label>
        <strong>
          {!bar
            ? "Enter the actual bar weight"
            : +total - +bar > 200
              ? "Exceeds 200 kg of plates"
              : bar && total && pairs
                ? pairs.length
                  ? "Each side · " + pairs.join(" + ") + " kg"
                  : "Empty bar"
                : "No exact combination"}
        </strong>
        <button
          onClick={() => {
            if (
              !bar ||
              +bar < 0 ||
              !total ||
              +total < +bar ||
              +total <= 0 ||
              (stock.trim() &&
                (stock.split(",").length > 60 ||
                  stock
                    .split(",")
                    .some((n) => !(+n > 0 && Number.isInteger(+n * 100)))))
            )
              return report(
                "Check weights and enter one positive weight per pair.",
              );
            setStorage("plateBar", bar);
            setStorage("plateTotal", total);
            setStorage("pairs", stock);
            report(
              storage("plateBar", null) === bar &&
                storage("plateTotal", null) === total &&
                storage("pairs", null) === stock
                ? "Saved for this account on this device"
                : "Unable to save on this device",
            );
          }}
        >
          Save plate setup
        </button>
        <small role="status">{saved}</small>
        <h3>Cable stack</h3>
        <select
          aria-label="Cable stack"
          value={stackName}
          onChange={(e) => {
            selectStack(e.target.value);
            C(storage(e.target.value, ""));
          }}
        >
          <option value="v5stack">Original pin settings</option>
          <option value="smithLeft">Smith · left</option>
          <option value="smithCentre">Smith · centre</option>
          <option value="smithRight">Smith · right</option>
          <option value="multiExtended">Multi gym · extended stack</option>
        </select>
        <label>
          Verified kg at each pin, separated by commas
          <input
            placeholder="Enter your machine’s values"
            value={stack}
            onChange={(e) => {
              C(e.target.value);
              setStorage(stackName, e.target.value);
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
