import React, { useMemo, useState } from "react";
import type { Exercise, WorkoutLog } from "../types";
import { search, questionTerms } from "../v6/search";
import { fits } from "../v5/inventory";
import { Thumb, KitNote } from "../v5/DiscoveryPanel";
import { candidates } from "../v5/planner";
import { promptChoices } from "../v5/discovery";
import { todayISO } from "../services/domain";
import { rankLocal } from "../v6/semantic";
export function Coach({
  exercises,
  gear,
  logs,
  question,
  onPlay,
}: {
  exercises: Exercise[];
  gear: string[];
  logs: WorkoutLog[];
  question: string;
  onPlay: (e: Exercise) => void;
}) {
  const [home, setHome] = useState(true),
    [limit, more] = useState(15),
    [busy, wait] = useState(false),
    [ranked, set] = useState<Exercise[]>([]),
    [status, say] = useState("");
  const q = questionTerms(question);
  const scope = useMemo(
    () => promptChoices(question, exercises, logs, todayISO()),
    [question, exercises, logs],
  );
  const match = useMemo(() => search(scope, q), [scope, q]);
  if (
    !q ||
    /today|class|bjj journal|last journal|progress|month/i.test(question)
  )
    return null;
  const local = match.rows.filter((e) => fits(e, gear));
  const base = home ? local : match.rows;
  const plan = !match.rows.length ? candidates(question, scope, gear) : null;
  const list = ranked.length ? ranked : base.length ? base : plan?.pool || [];
  async function refine() {
    wait(true);
    say("Loading the model and ranking on this device…");
    try {
      const pool = base.length
        ? base
        : plan?.pool.length
          ? plan.pool
          : scope.filter((e) => !home || fits(e, gear));
      if (!pool.length) {
        say("No matches with these filters.");
        return;
      }
      const wide = pool.length > 64 && !base.length;
      const first = wide
        ? Array.from(
            { length: 64 },
            (_, i) => pool[Math.floor((i * pool.length) / 64)],
          )
        : pool.slice(0, 64);
      const order = await rankLocal(question, first);
      set([
        ...order.map((i) => first[i]),
        ...(wide ? [] : pool.slice(first.length)),
      ]);
      say(
        "Ranked " +
          first.length +
          (wide ? " sample movements" : " matches") +
          " by meaning. Check equipment before adding.",
      );
    } catch {
      say("Model could not load. Local search is still working.");
    } finally {
      wait(false);
    }
  }
  return (
    <div className="v6">
      <div className="switch6">
        {["All " + match.rows.length, "Home gym " + local.length].map(
          (x, i) => (
            <button
              key={i}
              disabled={busy}
              aria-pressed={home === !!i}
              onClick={() => {
                setHome(!!i);
                set([]);
                say("");
                more(15);
              }}
            >
              {x}
            </button>
          ),
        )}
      </div>
      <small role="status">
        {status ||
          (match.correction
            ? "Showing matches for " + match.correction
            : plan?.pool.length
              ? "Related home exercises"
              : list.length
                ? list.length + " matches"
                : match.rows.length
                  ? "Try All or update your kit."
                  : "Try a movement, muscle or piece of equipment.")}
      </small>
      <details>
        <summary>Optional AI search</summary>
        <p>
          Downloads a language model the first time. Use Wi-Fi. Your question
          stays on this device. Close matches are ranked first.
        </p>
        <button disabled={busy} onClick={refine}>
          Rank by meaning
        </button>
      </details>
      {list.slice(0, limit).map((e) => (
        <details key={e.exercise_id}>
          <summary>
            <span className="row6">
              <Thumb e={e} />
              <b>
                {e.name}
                <small>
                  {e.target} · {e.equipment}
                </small>
              </b>
            </span>
          </summary>
          <KitNote e={e} />
          <p>{e.description || e.instructions?.join(" ")}</p>
          {(e.video_url || e.video_path) && (
            <button onClick={() => onPlay(e)}>Watch demo</button>
          )}
          {logs
            .filter(
              (l) =>
                l.completed &&
                (l.exercise_id === e.exercise_id ||
                  e.previousIds?.includes(l.exercise_id)),
            )
            .slice(0, 3)
            .map((l) => (
              <p key={l.id}>
                {l.date} ·{" "}
                {l.sets
                  .filter((s) => s.completed)
                  .map((s) =>
                    [s.multiGymPin ? "Position "+s.multiGymPin : s.weight ? s.weight + " kg" : "", s.reps]
                      .filter(Boolean)
                      .join(" × "),
                  )
                  .join(", ") || "Session logged"}
              </p>
            ))}
        </details>
      ))}
      {list.length > limit && (
        <button onClick={() => more(limit + 25)}>
          Show more · {list.length - limit} remaining
        </button>
      )}
    </div>
  );
}
