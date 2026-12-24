import React, { useEffect, useRef, useState } from "react";
import { supabase } from "../supabaseClient";
import { getCacheOwner, storage } from "../services/cache";
import type { Record52 } from "./metrics";

async function api(action: string, owner: string, pin?: string) {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session || session.user.id !== owner || owner !== getCacheOwner())
    throw Error("Sign in again to continue.");
  const response = await fetch("/.netlify/functions/whoop", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + session.access_token,
      "Content-Type": "application/json",
    },
    cache: "no-store",
    redirect: "error",
    body: JSON.stringify({ action, pin }),
  });
  const result = await response.json();
  if (!response.ok) throw Error(result.error || "WHOOP is unavailable.");
  return result;
}
export function WhoopAccount({
  enabled,
  change,
}: {
  enabled: boolean;
  change: (v: boolean) => void;
}) {
  const [owner] = useState(getCacheOwner);
  const [url, link] = useState(""),
    [busy, wait] = useState(false),
    [pin, enter] = useState(""),
    [message, say] = useState("");
  async function run(action: string) {
    if (busy) return;
    wait(true);
    say("");
    try {
      let result = await api(action, owner, pin.trim().toLowerCase());
      if (owner !== getCacheOwner()) return;
      if (action === "status" && !result.linked)
        result = await api("start", owner);
      if (owner !== getCacheOwner()) return;
      if (
        result.url?.startsWith("https://api.prod.whoop.com/oauth/oauth2/auth?")
      ) {
        link(result.url);
        return;
      }
      link("");
      enter("");
      change(!!result.linked);
      if (!result.linked) window.dispatchEvent(new CustomEvent("steps53"));
      say(
        result.linked
          ? "Linked. Open Home for your latest scores."
          : result.revocationPending
            ? "Local link removed. Revoke BlackBelt access in the WHOOP app too."
            : "WHOOP disconnected.",
      );
    } catch (e) {
      if (owner === getCacheOwner())
        say(
          action === "disconnect"
            ? "Could not confirm disconnection. Check connected apps in WHOOP."
            : e.message,
        );
    } finally {
      wait(false);
    }
  }
  return (
    <details>
      <summary>WHOOP account · {enabled ? "Sync enabled" : "Optional"}</summary>
      <p>
        Separately from Bluetooth, allow BlackBelt to fetch recovery, sleep,
        strain, cycle steps and workout scores on Home. Tokens are stored
        encrypted on the server. Only an optional widget snapshot of steps is
        saved on this phone.
      </p>
      {enabled ? (
        <button
          disabled={busy}
          onClick={() => {
            if (
              confirm(
                "Disconnect WHOOP account sync on all devices for your Bootcamp account? Bluetooth stays available.",
              )
            )
              void run("disconnect");
          }}
        >
          Disconnect WHOOP
        </button>
      ) : (
        <>
          <button disabled={busy} onClick={() => run("status")}>
            {busy ? "Checking…" : url ? "Restart connection" : "Connect WHOOP"}
          </button>
          {url && (
            <a href={url} target="_blank" rel="noreferrer">
              Authorise on WHOOP ↗
            </a>
          )}
          <label>
            One-time code from WHOOP connection
            <input
              autoCapitalize="none"
              autoComplete="off"
              value={pin}
              maxLength={12}
              placeholder="12 characters"
              onChange={(e) => enter(e.target.value)}
            />
          </label>
          <button
            disabled={busy || pin.trim().length !== 12}
            onClick={() => run("finish")}
          >
            Finish linking
          </button>
        </>
      )}
      <p role="status">{message}</p>
    </details>
  );
}
const date = (s: string) =>
  s
    ? new Date(s).toLocaleString("en-GB", {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "Pending";
const value = (n: number, suffix = "") =>
  Number.isFinite(n) ? Number(n.toFixed(1)) + suffix : "—";
export function WhoopScores() {
  const [owner] = useState(getCacheOwner),
    [scores, set] = useState<any>(),
    [message, say] = useState(""),
    [busy, wait] = useState(false);
  const live = useRef(true);
  async function sync() {
    wait(true);
    say("");
    try {
      const data = await api("sync", owner);
      if (live.current && getCacheOwner() === owner) {
        set(data.scores);
        window.dispatchEvent(
          new CustomEvent("steps53", { detail: data.scores }),
        );
      }
    } catch (e) {
      if (live.current) {
        set(null);
        say(e.message);
      }
    } finally {
      if (live.current) wait(false);
    }
  }
  useEffect(() => {
    live.current = true;
    void sync();
    return () => {
      live.current = false;
    };
  }, []);
  const s = scores,
    history = storage<Record52[]>("sessions52", []);
  return (
    <>
      <div className="line52">
        <strong>WHOOP</strong>
        <button disabled={busy} onClick={sync}>
          {busy ? "Syncing…" : "Sync WHOOP"}
        </button>
      </div>
      {message && <small role="status">{message}</small>}
      {s && (
        <>
          <p>
            WHOOP cycle steps ·{" "}
            <b>{s.steps?.toLocaleString("en-GB") ?? "Unavailable"}</b>
          </p>
          <small>Latest sleep · {date(s.date)}</small>
          <div className="metrics52">
            {[
              ["Recovery", value(s.recovery, "%")],
              ["Sleep", value(s.sleep, "%")],
              ["Strain", value(s.strain)],
            ].map(([k, v]) => (
              <div key={k}>
                <small>{k}</small>
                <b>{v}</b>
              </div>
            ))}
          </div>
          <small>
            Cycle started {date(s.cycle)} · Sleep{" "}
            {s.minutes != null
              ? Math.floor(s.minutes / 60) + "h " + (s.minutes % 60) + "m"
              : "—"}
          </small>
          <p>
            Resting HR {value(s.rhr)} bpm · HRV (RMSSD) {value(s.hrv)} ms ·
            Breaths/min {value(s.resp)}
          </p>
          <details>
            <summary>Recent WHOOP workouts</summary>
            {!s.workouts.length && <p>No scored workouts yet.</p>}
            {s.workouts.map((w) => {
              const matches = history.filter(
                (h) =>
                  Math.min(h.end, Date.parse(w.end)) -
                    Math.max(h.at, Date.parse(w.start)) >
                  0,
              );
              return (
                <div key={w.start}>
                  <strong>
                    {date(w.start)} · {value(w.strain)} strain
                  </strong>
                  <p>
                    {value(w.avg)} avg · {value(w.peak)} peak bpm
                  </p>
                  {matches.length === 1 && (
                    <small>
                      Overlaps {matches[0].title} · {matches[0].volume} kg
                    </small>
                  )}
                </div>
              );
            })}
          </details>
        </>
      )}
    </>
  );
}
