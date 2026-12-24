import React, { useEffect, useState } from "react";
import { supabase } from "../supabaseClient";
import { getCacheOwner, storage, setStorage } from "../services/cache";
import { todayISO, startOfWeek, iso } from "../services/domain";
type Score = {
  code: string;
  joined: boolean;
  days: number;
  last: number;
  partner: number;
  previous: number;
};
export function Pair() {
  const [score, set] = useState<Score>(),
    [code, enter] = useState(""),
    [busy, wait] = useState(false),
    [message, say] = useState("");
  async function run(action: string) {
    const owner = getCacheOwner();
    if (!owner || busy) return;
    wait(true);
    say("");
    try {
      const { data, error } = await supabase.rpc("bbb_pair", {
        action,
        invite: action === "join" ? code.trim() : null,
      });
      if (getCacheOwner() !== owner) return;
      if (error) throw error;
      set(data);
      enter("");
      if (!data)
        say(
          action === "leave"
            ? "Challenge closed."
            : "No challenge yet this week.",
        );
    } catch (e: any) {
      if (owner === getCacheOwner())
        say(
          e.message?.includes("Invalid invite")
            ? "Check the code. It must be unused and from this week."
            : "Challenge unavailable. Check your connection and server setup.",
        );
    } finally {
      if (owner === getCacheOwner()) wait(false);
    }
  }
  return (
    <details
      className="five tile5 insight"
      onToggle={(e) => {
        if (e.currentTarget.open) void run("read");
      }}
    >
      <summary>Family challenge · active days</summary>
      <p>
        Week of {iso(startOfWeek(todayISO()))}. Aim for three training days
        together. One point per day, regardless of weight or number of sessions.
        Rest when needed.
      </p>
      <p>
        Joining shares only this week’s and last week’s active-day totals with
        one partner. A code is valid once, through Sunday.
      </p>
      {score ? (
        <>
          {!score.joined ? (
            <>
              <label>
                Share this code privately
                <input
                  readOnly
                  value={score.code}
                  onFocus={(e) => e.target.select()}
                />
              </label>
              <button
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(score.code);
                    say("Invite copied");
                  } catch {
                    say("Select and copy the code above.");
                  }
                }}
              >
                Copy invite
              </button>
            </>
          ) : (
            <>
              {(
                [
                  ["You", score.days, score.last],
                  ["Partner", score.partner, score.previous],
                ] as const
              ).map(([name, n, last]) => (
                <div className="split51" key={name}>
                  <strong>
                    {name} · {n}d
                  </strong>
                  <progress aria-label={name} value={Math.min(n, 3)} max={3} />
                  <span>
                    {n > last ? "+" : ""}
                    {n - last}
                  </span>
                </div>
              ))}
              <small>
                Change compared with all of last week.{" "}
                {score.days >= 3 && score.partner >= 3
                  ? "You both hit your goal!"
                  : "Every day counts once."}
              </small>
            </>
          )}
          <button disabled={busy} onClick={() => void run("read")}>
            Refresh scores
          </button>
          <button
            disabled={busy}
            onClick={() => {
              if (confirm("End this week’s challenge for both of you?"))
                void run("leave");
            }}
          >
            End challenge
          </button>
        </>
      ) : (
        <>
          <button disabled={busy} onClick={() => void run("create")}>
            Create invite
          </button>
          <input
            aria-label="Challenge code"
            placeholder="Partner’s invite code"
            value={code}
            onChange={(e) => enter(e.target.value)}
          />
          <button
            disabled={busy || !code.trim()}
            onClick={() => void run("join")}
          >
            Join challenge
          </button>
        </>
      )}
      <small role="status">{busy ? "Checking…" : message}</small>
    </details>
  );
}
const phone = (window as any).webkit?.messageHandlers?.bootcamp;
export function PhoneSettings() {
  const [status, show] = useState(""),
    [locked, lock] = useState(false),
    [enabled, set] = useState(() => storage("alerts51", false));
  useEffect(() => {
    if (!phone) return;
    const owner = getCacheOwner();
    async function response(e: CustomEvent) {
      if (owner !== getCacheOwner()) return;
      const { token, error, locked } = e.detail;
      if (typeof locked === "boolean") lock(locked);
      if (error) show(error);
      if (token) {
        const { error } = await supabase.rpc("bbb_device", {
          device: token,
          enabled: true,
        });
        if (owner !== getCacheOwner()) return;
        if (!error) {
          setStorage("alerts51", true);
          set(true);
        }
        show(
          error
            ? "Could not register alerts. Try again after server setup."
            : "Workout assignment alerts enabled.",
        );
      }
    }
    window.addEventListener("phone51", response);
    phone.postMessage({ settings: true });
    return () => window.removeEventListener("phone51", response);
  }, []);
  if (!phone) return null;
  return (
    <section className="five tile5 insight">
      <h3>iPhone settings</h3>
      <button
        aria-pressed={locked}
        onClick={() => phone.postMessage({ lock: !locked })}
      >
        Face ID or passcode lock · {locked ? "On" : "Off"}
      </button>
      <p>
        Protect this app when returning from the background. Your training
        account stays signed in.
      </p>
      <button
        aria-pressed={enabled}
        onClick={async () => {
          if (!enabled) {
            show("Waiting for notification access…");
            phone.postMessage({ alerts: true });
            return;
          }
          const owner = getCacheOwner();
          const { error } = await supabase.rpc("bbb_device", {
            device: "",
            enabled: false,
          });
          if (owner !== getCacheOwner()) return;
          if (!error) {
            setStorage("alerts51", false);
            set(false);
            phone.postMessage({ alerts: false });
          }
          show(
            error
              ? "Could not disable alerts. Retry when connected."
              : "Assignment alerts off.",
          );
        }}
      >
        {enabled ? "Disable assignment alerts" : "Enable assignment alerts"}
      </button>
      <small role="status">{status}</small>
    </section>
  );
}
