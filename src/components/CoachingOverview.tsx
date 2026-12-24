import React, { useState } from "react";
import type { AthleteProfile, CalendarEvent, WorkoutLog } from "../types";
import {
  todayISO,
  startOfWeek,
  iso,
  addDays,
  dayLabel,
} from "../services/domain";
export const Coaching = React.createContext({
  athleteId: "",
  setAthleteId: (_id: string) => {},
  coaching: false,
  weekOpen: false,
  initialTab: "overview" as "overview" | "assignment" | "athlete",
});
export function CoachingOverview({
  athletes,
  events,
  logs,
  hidePicker,
}: {
  hidePicker?: boolean;
  athletes: AthleteProfile[];
  events: CalendarEvent[];
  logs: WorkoutLog[];
}) {
  const { athleteId, setAthleteId } = React.useContext(Coaching);
  const [filter, setFilter] = useState("week");
  const athlete = athletes.find((a) => a.id === athleteId);
  const start = iso(startOfWeek());
  const end = iso(addDays(start, 6));
  const scoped = !athlete
    ? []
    : events.filter(
        (e) =>
          e.athlete_id === athlete?.id ||
          (!!athlete?.remote_id && e.athlete_id === athlete.remote_id) ||
          (!!e.athlete_email && e.athlete_email === athlete?.email),
      );
  const thisWeek = scoped.filter((e) => e.date >= start && e.date <= end);
  const shown = scoped
    .filter((e) =>
      filter === "week"
        ? e.date >= start && e.date <= end
        : filter === "completed"
          ? e.status === "completed"
          : filter === "missed"
            ? e.status === "missed"
            : e.status === "planned",
    )
    .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`));
  return (
    <section className="panel">
      <div className="row between coachingHeader">
        <div>
          <h2>Training diary</h2>
          <p className="muted">
            Completion, unfinished work and athlete feedback together.
          </p>
        </div>
        {!hidePicker && (
          <label>
            Athlete
            <select
              value={athleteId}
              onChange={(e) => setAthleteId(e.target.value)}
            >
              {athletes.map((a) => (
                <option value={a.id} key={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <div className="grid three">
        <div className="kpi">
          <span>This week</span>
          <b>
            {thisWeek.filter((e) => e.status === "completed").length}/
            {thisWeek.length}
          </b>
        </div>
        <div className="kpi">
          <span>Missed</span>
          <b>{thisWeek.filter((e) => e.status === "missed").length}</b>
        </div>
        <div className="kpi">
          <span>Planned</span>
          <b>{thisWeek.filter((e) => e.status === "planned").length}</b>
        </div>
      </div>
      <div className="coachingFilters">
        {[
          ["week", "This week"],
          ["completed", "Completed"],
          ["missed", "Missed"],
          ["unfinished", "Unfinished"],
        ].map(([id, label]) => (
          <button
            key={id}
            aria-pressed={filter === id}
            className={filter === id ? "active" : ""}
            onClick={() => setFilter(id)}
          >
            {label}
          </button>
        ))}
      </div>
      {!shown.length && <p className="muted">No matching sessions.</p>}
      {shown.slice(0, 30).map((e) => {
        const own = logs.filter(
          (l) =>
            l.session_id === e.id ||
            (!!e.remote_id && l.session_id === e.remote_id),
        );
        const incomplete = own
          .flatMap((l) => l.sets || [])
          .filter((s) => !s.completed).length;
        return (
          <article className="coachSession" key={e.id}>
            <span className="eyebrow">
              {dayLabel(e.date)} ·{" "}
              {e.status === "planned" && e.date < todayISO()
                ? "Overdue"
                : e.status}
            </span>
            <h3>{e.title}</h3>
            <p>
              {own.length} exercises logged · {incomplete} unfinished sets ·{" "}
              {(e.skipped_exercises || []).length} skipped exercises
              {e.effort_rating ? ` · Effort ${e.effort_rating}/10` : ""}
            </p>
            {e.athlete_notes && <blockquote>{e.athlete_notes}</blockquote>}
          </article>
        );
      })}
    </section>
  );
}
