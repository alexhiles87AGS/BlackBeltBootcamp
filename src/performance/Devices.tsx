import React, { useEffect, useRef, useState } from "react";
import { HeartPulse, Watch, Activity } from "lucide-react";
import {
  getCacheOwner,
  storage,
  setStorage,
  removeStorage,
} from "../services/cache";
import {
  defaults,
  current,
  sample,
  label,
  report,
  fresh,
  zone,
  type Options,
  type Record52,
  type Point,
} from "./metrics";
import { WhoopAccount, WhoopScores } from "./Whoop";
import "./devices.css";
const native = () =>
  !!(window as any).bootcamp52 &&
  !!(window as any).webkit?.messageHandlers?.bootcamp;
const send = (data: object) => {
  if (native())
    (window as any).webkit.messageHandlers.bootcamp.postMessage(data);
};
const settings = () => ({
  ...defaults,
  ...storage<Partial<Options>>("devices52", {}),
});
const history = () => storage<Record52[]>("sessions52", []);
const stamp = (at: number) =>
  new Date(at).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
export function Devices() {
  const [c, set] = useState(settings),
    [clear, cleared] = useState(false);
  function update(change: Partial<Options>) {
    const next = { ...c, ...change };
    setStorage("devices52", next);
    set(next);
  }
  return (
    <section className="five tile5 d52">
      <h3>
        <HeartPulse size={21} /> Connected devices
      </h3>
      <p>
        These settings apply to your account on this device. Start tracking
        inside a workout.
      </p>
      {!native() && (
        <p role="status">
          Live sensors need the BlackBelt 5.2 iPhone app. You can still use
          WHOOP account sync when configured.
        </p>
      )}
      <div className="pair52">
        {(["whoop", "watch"] as const).map((s) => (
          <button
            key={s}
            aria-pressed={c[s]}
            onClick={() => update({ [s]: !c[s] })}
          >
            {s === "watch" ? <Watch /> : <Activity />}
            <strong>{label(s)}</strong>
            <small>{c[s] ? "Enabled" : "Off"}</small>
          </button>
        ))}
      </div>
      {c.whoop && (
        <p>
          On your WHOOP MG, turn on <b>HR Broadcast</b> in WHOOP Device
          Settings. Select your sensor when you start tracking. Keep Bootcamp
          open for live data.
        </p>
      )}
      {c.watch && (
        <p>
          Open BlackBelt on your paired Watch and tap <b>Start strength</b>{" "}
          after starting tracking on iPhone. The Watch saves the workout to
          Health when you end tracking or leave the workout. Check your Watch if
          disconnected.
        </p>
      )}
      {c.watch && c.whoop && (
        <label>
          Preferred heart rate
          <select
            value={c.primary}
            onChange={(e) =>
              update({ primary: e.target.value as Options["primary"] })
            }
          >
            <option value="whoop">WHOOP first</option>
            <option value="watch">Apple Watch first</option>
          </select>
          <small>
            Uses the other sensor after 15 seconds without a reading. Only the
            Watch supplies active calories.
          </small>
        </label>
      )}
      {(c.watch || c.whoop) && (
        <>
          <label>
            Max heart rate for zones (optional)
            <input
              type="number"
              inputMode="numeric"
              min={80}
              max={250}
              placeholder="Enter bpm"
              value={c.max || ""}
              onChange={(e) => update({ max: Number(e.target.value) })}
            />
            <small>
              {c.max && !zone(60, c.max)
                ? "Use 80–250 bpm or leave blank."
                : "Zone boundaries are 60%, 70%, 80% and 90% of your max."}
            </small>
          </label>
          <label className="toggle52">
            <input
              type="checkbox"
              checked={c.history}
              onChange={(e) => update({ history: e.target.checked })}
            />{" "}
            Keep the last 30 workout reports on this device
          </label>
        </>
      )}
      {history().length > 0 && !clear && (
        <button
          onClick={() => {
            if (
              confirm(
                "Erase your saved device reports on this phone? Your training log stays intact.",
              )
            ) {
              removeStorage("sessions52");
              cleared(true);
            }
          }}
        >
          Clear device reports
        </button>
      )}
      <WhoopAccount enabled={c.cloud} change={(cloud) => update({ cloud })} />
    </section>
  );
}
function AppleVitals() {
  const [v, set] = useState<Record<string, number>>({}),
    [busy, wait] = useState(false);
  const request = useRef("");
  useEffect(() => {
    function receive(e: CustomEvent) {
      const d = e.detail;
      if (!request.current || d?.key !== request.current) return;
      if (d.unavailable) {
        set({ rhr: null, hrv: null });
        wait(false);
        return;
      }
      if (["rhr", "hrv"].includes(d.metric)) {
        set((p) => ({
          ...p,
          [d.metric]: Number.isFinite(d.value) ? Math.round(d.value) : null,
        }));
        if (d.metric === "hrv") wait(false);
      }
    }
    window.addEventListener("sensor52", receive);
    return () => window.removeEventListener("sensor52", receive);
  }, []);
  return (
    <div>
      <button
        disabled={busy}
        onClick={() => {
          request.current = crypto.randomUUID();
          wait(true);
          set({});
          send({ sensor: "read", key: request.current });
        }}
      >
        {busy ? "Checking Health…" : "Read Apple Health · past 24h"}
      </button>
      {Object.keys(v).length > 0 && (
        <p>
          Resting HR {v.rhr ?? "—"} bpm · HRV (SDNN) {v.hrv ?? "—"} ms
        </p>
      )}
      {(v.rhr === null || v.hrv === null) && (
        <small>
          Missing readings? Check your Health permissions and recent samples.
        </small>
      )}
    </div>
  );
}
export function Readiness() {
  const c = settings();
  if (!c.cloud && !(c.watch && native())) return null;
  return (
    <section className="five tile5 d52">
      <h3>
        <Activity size={20} /> Recovery &amp; sleep
      </h3>
      {c.cloud && <WhoopScores />}
      {c.watch && native() && <AppleVitals />}
    </section>
  );
}
export function useTracking(
  session: string,
  exercise: string,
  restEnd: number | null,
  allowed: boolean,
) {
  const [c] = useState(settings),
    [owner] = useState(getCacheOwner);
  const track = useRef(fresh()),
    key = useRef(""),
    name = useRef(exercise);
  name.current = exercise;
  const [on, toggle] = useState(false),
    [now, tick] = useState(Date.now);
  const [ble, say] = useState(""),
    [watch, watchSay] = useState(""),
    [devices, list] = useState<Record<string, string>>({});
  const rest = useRef<Point>(null);
  const flag = "watchRecording52:" + session;
  const locked = useRef(storage(flag, false));
  function stop() {
    if (key.current) send({ sensor: "stop", key: key.current });
    key.current = "";
    rest.current = null;
  }
  useEffect(() => {
    function receive(e: CustomEvent) {
      const d = e.detail;
      if (!key.current || d?.key !== key.current || owner !== getCacheOwner())
        return;
      if (d.device) list((old) => ({ ...old, [d.device]: d.name }));
      if (d.ble) say(d.ble);
      if (d.watch) watchSay(d.watch);
      if (
        d.source === "watch" &&
        c.watch &&
        Number.isFinite(d.kcal) &&
        d.kcal >= 0
      )
        track.current.kcal = Math.round(d.kcal);
      if (d.hr)
        sample(
          track.current,
          c,
          {
            source: d.source,
            hr: Math.round(d.hr),
            at: d.at,
            exercise: name.current,
          },
          Date.now(),
        );
      tick(Date.now());
    }
    window.addEventListener("sensor52", receive);
    return () => {
      stop();
      window.removeEventListener("sensor52", receive);
    };
  }, [owner, session]);
  useEffect(() => {
    if (!on) return;
    const id = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(id);
  }, [on]);
  useEffect(() => {
    const point = current(track.current, c, Date.now());
    if (restEnd) rest.current = point;
    else if (rest.current) {
      if (
        point &&
        point.source === rest.current.source &&
        point.at - rest.current.at >= 10000
      )
        track.current.drops.push(rest.current.hr - point.hr);
      rest.current = null;
    }
  }, [restEnd]);
  function finish(title: string, at: number, volume: number) {
    stop();
    if (owner !== getCacheOwner()) return {};
    const data = track.current;
    const record: Record52 = {
      ...report(data, c.max),
      at,
      title,
      volume,
      id: session,
      end: Date.now(),
    };
    const hasData = !!record.peak || record.kcal != null;
    if (hasData && c.history)
      setStorage(
        "sessions52",
        [record, ...history().filter((r) => r.id !== session)].slice(0, 30),
      );
    return {
      watchManaged: locked.current,
      performance: hasData ? record : null,
    };
  }
  const p = on ? current(track.current, c, now) : null,
    z = p ? zone(p.hr, c.max) : 0;
  const [expanded, expand] = useState<boolean | null>(null);
  const needsSetup =
    (c.whoop && ble !== "Connected") ||
    (c.watch &&
      track.current.kcal == null &&
      watch !== "Recording on Watch" &&
      !track.current.last.watch);
  const panel =
    allowed && native() && (c.whoop || c.watch) ? (
      <section className="five tile5 d52 session52">
        {!on ? (
          <button
            className="start52"
            onClick={() => {
              if (owner !== getCacheOwner()) return;
              key.current = crypto.randomUUID();
              expand(null);
              list({});
              say("Scanning…");
              watchSay("Open BlackBelt on Watch and tap Start strength.");
              track.current.last = {};
              rest.current = null;
              if (c.watch) {
                locked.current = true;
                setStorage(flag, true);
              }
              send({
                sensor: "start",
                key: key.current,
                watch: c.watch,
                whoop: c.whoop,
              });
              toggle(true);
            }}
          >
            <HeartPulse size={18} /> Start live tracking ·{" "}
            {c.whoop && c.watch ? "Both" : c.whoop ? "WHOOP" : "Watch"}
          </button>
        ) : (
          <>
            <button
              className="pulse52"
              aria-expanded={expanded ?? needsSetup}
              onClick={() => expand(!(expanded ?? needsSetup))}
            >
              <HeartPulse size={17} />
              <b>{p?.hr ?? "—"} bpm</b>
              <small>
                {p ? label(p.source) : "Waiting"}
                {z ? " · Z" + z : ""}
              </small>
              {c.watch && track.current.kcal != null && (
                <small>{track.current.kcal} kcal</small>
              )}
              {restEnd && p && rest.current?.source === p.source && (
                <small>Δ {p.hr - rest.current.hr}</small>
              )}
              <span aria-hidden="true">
                {(expanded ?? needsSetup) ? "−" : "+"}
              </span>
            </button>
            {(expanded ?? needsSetup) && (
              <>
                {c.whoop && (
                  <>
                    <div className="line52">
                      <small>WHOOP · {ble}</small>
                      <button
                        onClick={() => {
                          list({});
                          say("Scanning…");
                          send({ sensor: "scan", key: key.current });
                        }}
                      >
                        Scan again
                      </button>
                    </div>
                    {Object.entries(devices).map(([device, title]) => (
                      <button
                        key={device}
                        onClick={() => {
                          list({});
                          send({ sensor: "select", key: key.current, device });
                        }}
                      >
                        {title} · {device.slice(-4)}
                      </button>
                    ))}
                  </>
                )}
                {c.watch && <small>Watch · {watch}</small>}
                <button
                  onClick={() => {
                    stop();
                    toggle(false);
                  }}
                >
                  Stop tracking{c.watch ? " & end Watch workout" : ""}
                </button>
              </>
            )}
          </>
        )}
      </section>
    ) : null;
  return { panel, finish };
}
function Report({ r }: { r: Record52 }) {
  const t = r.trace;
  const span = t.length ? t[t.length - 1][0] - t[0][0] : 0;
  const avgDrop = r.drops.length
    ? Math.round(r.drops.reduce((a, b) => a + b, 0) / r.drops.length)
    : null;
  return (
    <div className="five d52">
      <small>
        {r.sources.join(" / ") || "Apple Watch"} · {stamp(r.at)}
      </small>
      <div className="metrics52">
        {[
          ["Avg bpm", r.average],
          ["Peak bpm", r.peak],
          ["Active kcal", r.kcal],
          ["Rest drop", avgDrop],
        ].map(
          ([name, n]) =>
            n != null && (
              <div key={name}>
                <small>{name}</small>
                <b>{n}</b>
              </div>
            ),
        )}
      </div>
      {span > 0 && (
        <svg
          viewBox="0 0 300 66"
          role="img"
          aria-label="Heart rate during tracked sets"
        >
          <polyline
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            points={t
              .map(([at, hr]) =>
                [
                  2 + ((at - t[0][0]) / span) * 296,
                  64 - ((hr - 20) / 230) * 62,
                ].join(","),
              )
              .join(" ")}
          />
        </svg>
      )}
      {r.zones.some(Boolean) && (
        <div className="metrics52">
          {r.zones.map((v, i) => (
            <div key={i}>
              <small>Z{i + 1}</small>
              <strong>
                {Math.floor(v / 60)}:{String(v % 60).padStart(2, "0")}
              </strong>
            </div>
          ))}
        </div>
      )}
      {r.exercises.map((x) => (
        <div key={x.name} className="line52">
          <small>{x.name}</small>
          <strong>
            {x.avg} avg · {x.high} peak
          </strong>
        </div>
      ))}
    </div>
  );
}
export function Results({ summary: s }) {
  return (
    <>
      {s.watchManaged && (
        <p>
          Watch tracking selected. Check Health or end the workout on your
          Watch. Phone export is disabled to avoid a duplicate.
        </p>
      )}
      {s.performance && <Report r={s.performance} />}
    </>
  );
}
export function Trends() {
  const data = history();
  if (!data.length) return null;
  return (
    <section className="five tile5 d52">
      <h3>
        <HeartPulse size={19} /> Training history
      </h3>
      {data.map((r) => (
        <details key={r.id}>
          <summary>
            {r.title} · {stamp(r.at)} · {r.volume.toLocaleString()} kg
          </summary>
          <Report r={r} />
        </details>
      ))}
    </section>
  );
}
