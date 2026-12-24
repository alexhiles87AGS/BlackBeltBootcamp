import React, { useState, useEffect } from "react";
import { storage, setStorage } from "../services/cache";
import type { CalendarEvent } from "../types";
import { todayISO } from "../services/domain";
const send = (data: object) =>
  (window as any).webkit?.messageHandlers?.bootcamp?.postMessage(data);
const enabled = () => !!(window as any).bootcamp53;
const options = () => storage("home53", { training: false, steps: false });
export function Shortcuts({
  profile,
  events,
  open,
  go,
}: {
  profile: string;
  events: CalendarEvent[];
  open: (e: CalendarEvent) => void;
  go: (page: "nutrition" | "today" | "run") => void;
}) {
  useEffect(() => {
    if (!enabled()) return;
    const next = () =>
      events
        .filter((e) => e.date >= todayISO() && e.status === "planned")
        .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))[0];
    function update() {
      const prefs = options(),
        e = next();
      send({
        widget: profile,
        allowSteps: prefs.steps,
        next:
          prefs.training && e
            ? (e.date + " · " + (e.time || "") + " " + e.title).slice(0, 120)
            : "",
        showPlan: prefs.training,
      });
    }
    const steps = (event: CustomEvent) => {
      const s = event.detail;
      send({
        cycleOwner: profile,
        steps: options().steps && Number.isSafeInteger(s?.steps) ? s.steps : -1,
      });
    };
    function action(event: CustomEvent) {
      const key = event.detail?.shortcut;
      if (key === "workout") {
        const e = next();
        if (e) open(e);
        else go("today");
      }
      if (key === "run") go("run");
      if (key === "scan" || key === "water") {
        go("nutrition");
        let tries = 0;
        const timer = setInterval(() => {
          const el = document.getElementById(
            key === "scan" ? "scan53" : "water53",
          );
          if (el || ++tries > 40) clearInterval(timer);
          if (el) {
            if (el instanceof HTMLDetailsElement) el.open = true;
            el.scrollIntoView({ block: "center" });
            el.querySelector<HTMLElement>("button,input")?.focus({
              preventScroll: true,
            });
          }
        }, 75);
      }
    }
    window.addEventListener("phone51", action);
    window.addEventListener("steps53", steps);
    window.addEventListener("widget53", update);
    update();
    return () => {
      window.removeEventListener("phone51", action);
      window.removeEventListener("steps53", steps);
      window.removeEventListener("widget53", update);
    };
  }, [profile, events]);
  return null;
}
export function WidgetOptions() {
  const [prefs, set] = useState(options);
  if (!enabled()) return null;
  return (
    <details className="five tile5">
      <summary>Home Screen widget</summary>
      <p>
        Long press your Home Screen and add the BlackBelt widget. Shortcuts are
        always available. Choose what else is visible even when the app is
        locked.
      </p>
      {(["training", "steps"] as const).map((k) => (
        <button
          key={k}
          aria-pressed={prefs[k]}
          onClick={() => {
            const next = { ...prefs, [k]: !prefs[k] };
            setStorage("home53", next);
            set(next);
            window.dispatchEvent(new Event("widget53"));
          }}
        >
          {k === "steps" ? "WHOOP cycle steps" : "Next workout"} ·{" "}
          {prefs[k] ? "On" : "Off"}
        </button>
      ))}
      <small>
        Open Home to refresh WHOOP. Widget values are snapshots and may take
        time to update.
      </small>
    </details>
  );
}
export function Running() {
  const outdoors = !!(window as any).outdoors54;
  return (
    <section className="five tile5">
      <h3>{outdoors ? "Outdoor activities" : "Outdoor run"}</h3>
      <p>
        {outdoors ? "Track a run, walk or round of golf with GPS and optional live heart rate." : "Record your route, elapsed time and kilometre splits."} Routes stay on
        this iPhone under your account. Location is used during recording,
        including when the screen locks.
      </p>
      {enabled() ? (
        <button className="hot5" onClick={() => send({ run53: true })}>
          {outdoors ? "Open outdoor tracker" : "Open run tracker"}
        </button>
      ) : (
        <p>Open BlackBelt 5.4 on iPhone to record runs, walks and golf.</p>
      )}
    </section>
  );
}
