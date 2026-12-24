import { attendance, workFor } from "./adherence";
import {Check as DailyCheck} from "./Insight"
import React, { useEffect, useState } from "react";
import {
  ArrowRight,
  CalendarPlus,
  Check,
  Flame,
  Shield,
  ChevronRight,
  Trophy,
  Dumbbell,
  MessageCircle,
} from "lucide-react";
import { supabase } from "../supabaseClient";
import { getCacheOwner, storage, setStorage } from "../services/cache";
import { dayLabel, todayISO, weekDates, iso } from "../services/domain";
import { week, awards, records, reminder } from "./domain";
import type {
  CalendarEvent,
  AthleteProfile,
  WorkoutPlan,
  WorkoutLog,
} from "../types";
type Activity = {
  id: string;
  author: string;
  athlete_id: string;
  kind: string;
  title: string;
  detail: string;
  link?: string;
  session_id?: string;
  created_at: string;
};
const key = "v5_activity";
export function useActivity() {
  const [rows, setRows] = useState<Activity[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const generation = React.useRef(0);
  function reset() {
    generation.current++;
    setRows(storage(key, []));
    setError("");
    setBusy(false);
  }
  async function read() {
    const id = getCacheOwner(),
      rev = ++generation.current;
    if (!id || !supabase) return;
    const { data, error } = await supabase
      .from("athlete_activity")
      .select("*")
      .order("created_at", { ascending: false });
    if (id !== getCacheOwner() || rev !== generation.current) return;
    if (error) {
      setError(
        "Journal unavailable. Showing the last saved copy. Try Sync when online.",
      );
      return;
    }
    setRows(data);
    setStorage(key, data);
    setError("");
  }
  async function change(item: Partial<Activity>, remove = false) {
    const owner = getCacheOwner();
    if (!owner || busy || !supabase) return false;
    setBusy(true);
    try {
      const req = supabase.from("athlete_activity");
      const { data, error } = await (
        remove
          ? req.delete().eq("id", item.id)
          : req.insert({ ...item, id: crypto.randomUUID() })
      )
        .select()
        .single();
      if (owner !== getCacheOwner()) return false;
      if (error || !data) {
        setError(
          "Change not saved. Check your connection and athlete access, then retry.",
        );
        return false;
      }
      generation.current++;
      const next = remove
        ? rows.filter((r) => r.id !== item.id)
        : [data, ...rows];
      setRows(next);
      setStorage(key, next);
      setError("");
      return true;
    } finally {
      if (owner === getCacheOwner()) setBusy(false);
    }
  }
  return { rows, error, read, reset, change, busy };
}
type Feed = ReturnType<typeof useActivity>;
type Shared = {
  events: CalendarEvent[];
  logs: WorkoutLog[];
  profile: AthleteProfile;
  feed: Feed;
  go: (p: any, day?:string) => void;
};
const belongs = (p: AthleteProfile, id: string) =>
  id === p.id || (!!p.remote_id && id === p.remote_id);
export function AthleteHome({
  profile,
  events,
  logs,
  plans,
  go,
  open,
  feed,
  quick,
}: {
  plans: WorkoutPlan[];
  open: (s: CalendarEvent) => void;
  quick: (type: string) => Promise<void>;
} & Shared) {
  const today = todayISO(),
    sessions = week(events),
    count = sessions.filter((e) => e.status === "completed").length;
  const scheduled = events
    .filter((e) => e.status === "planned")
    .sort((a, b) =>
      (a.date + (a.time || "")).localeCompare(b.date + (b.time || "")),
    );
  const active = storage("bbb_active_workout", "");
  const next =
    scheduled.find((e) => e.id === active) ||
    scheduled.find((e) => e.date === today);
  const later = scheduled.find((e) => e.date > today && e !== next);
  const plan =
    next &&
    plans.find(
      (p) =>
        p.id === next.workout_plan_id ||
        (!!next.remote_plan_id && p.remote_id === next.remote_plan_id),
    );
  const resume =
    next && (active === next.id || logs.some((l) => l.session_id === next.id));
  const done = events.some((e) => e.date === today && e.status === "completed");
  const todayDone=events.filter(e=>e.date===today && e.status==="completed");
  const partial=todayDone.find(e=>workFor(e,logs,plans).partial);
  const detail=attendance(sessions,logs,plans);
  const notes = feed.rows.filter((r) => belongs(profile, r.athlete_id));
  const note = notes.find(
    (r) =>
      r.kind === "Coach" &&
      (!r.session_id || r.session_id === (next?.remote_id || next?.id)),
  );
  const record = records(logs)[0];
  const [busy, setBusy] = useState(false);
  const [discipline, setDiscipline] = useState("BJJ");
  return (
    <div className="five home5">
      <div className="athleteDate">
        <time>{new Date().toLocaleDateString("en-GB",{weekday:"short",day:"numeric",month:"short",timeZone:"UTC"})}</time>
        <h1>{profile.name.split(" ")[0]}</h1>
        {profile.belt_rank && <button onClick={()=>go("profile")}>{profile.belt_rank}</button>}
      </div>
      <section className="tile5 weekLedger">
        <div className="line5">
          <h3>This week</h3>
          <strong>
            {count} / {sessions.length} attended
          </strong>
        </div>
        <div className="days5">
          {weekDates().map((date, i) => {
            const day = iso(date),
              list = sessions.filter((e) => e.date === day),
              finished =
                list.length && list.every((e) => e.status === "completed");
            return (
              <button
                key={day}
                aria-label={date.toLocaleDateString("en-GB",{weekday:"long",day:"numeric",month:"long",timeZone:"UTC"})+", "+list.length+(list.length===1?" session":" sessions")+(finished?(list.some(e=>workFor(e,logs,plans).partial)?", partial":", complete"):"")}
                className={day === today ? "now" : ""}
                onClick={() => go("calendar",day)}
              >
                {"MTWTFSS"[i]}
                <b className={finished ? "hit" : list.length ? "due" : ""}>
                  {date.getUTCDate()}
                </b>
              </button>
            );
          })}
        </div>
        {detail && (!done || !!next || detail!==attendance(todayDone,logs,plans)) && <small>{detail}</small>}
      </section>
      <div className="rankBelt" aria-hidden="true"/>
      <section className="hero5">
        <small>
          <Flame size={16} />
          {resume
            ? "In progress"
            : next
              ? "Today’s session"
              : done
                ? (partial ? "Partial session" : "Training complete")
                : "Recovery day"}
        </small>
        <h2>
          {next?.title || (done ? (partial||todayDone[0]).title : "Time to recharge")}
        </h2>
        <p>
          {next
            ? [
                next.date !== today
                  ? dayLabel(next.date)
                  : next.time?.slice(0, 5),
                plan?.location || next.type,
                plan && plan.exercises.length + " exercises",
              ]
                .filter(Boolean)
                .join(" · ")
            : done && attendance(todayDone,logs,plans) ? attendance(todayDone,logs,plans) : later
              ? "Next up · " + later.title + " · " + dayLabel(later.date)
              : "No upcoming sessions scheduled"}
        </p>
        {next && !next.class_name && !!plan?.exercises.length &&
          <ol className="trainingList">{plan.exercises.slice(0,3).map((e,i)=>
            <li key={i}><span>{String(i+1).padStart(2,"0")}</span><b>{e.name}</b><span>{e.planned_sets||3} × {e.planned_reps||"–"}</span></li>)}
            {plan.exercises.length>3 && <li>+ {plan.exercises.length-3} more</li>}</ol>}
        <button
          onClick={() => (next ? open(next) : go(done ? "stats" : "builder"))}
        >
          {next
            ? next.class_name
              ? "Open class"
              : resume
                ? "Resume workout"
                : "Start workout"
            : done
              ? "See progress"
              : "Build a workout"}
          <ArrowRight />
        </button>
      </section>
      {note && (
        <button className="strip5" onClick={() => go("journal")}>
          <MessageCircle />
          {note.title}
          <ChevronRight />
        </button>
      )}
      <DailyCheck/>
      <div className="duo5">
        <button onClick={() => go("journal")}>
          <Shield />
          Fight journal
        </button>
        <button onClick={() => go("gym")}>
          <Dumbbell />
          My gym
        </button>
      </div>
      <section className="tile5">
        <h3>Just finished class?</h3>
        <div className="line5">
          <select
            aria-label="Log a finished class"
            value={discipline}
            onChange={(e) => setDiscipline(e.target.value)}
          >
            {["BJJ", "MMA", "Boxing", "Kickboxing", "Wrestling", "FMA"].map(
              (x) => (
                <option key={x}>{x}</option>
              ),
            )}
          </select>
          <button
            className="hot5"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await quick(discipline);
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? "Saving…" : "Log attendance"}
          </button>
        </div>
      </section>
      {record && (
        <button className="strip5" onClick={() => go("stats")}>
          <Trophy />
          {record}
        </button>
      )}
      {[next, later].filter(Boolean).map((e) => (
        <section key={e.id} className="tile5">
          <small>
            {dayLabel(e.date)} ·{" "}
            {e.time?.slice(0, 5) || "Reminder defaults to 09:00"}
          </small>
          <h3>{e.title}</h3>
          <a download="training.ics" href={reminder(e)}>
            <CalendarPlus size={18} /> Add 15-minute calendar reminder
          </a>
          {!!e.workout_plan_id && (
            <p>
              {[
                ...new Set(
                  plans
                    .find((p) => p.id === e.workout_plan_id)
                    ?.exercises.map((x) => x.name),
                ),
              ].join(" · ")}
            </p>
          )}
        </section>
      ))}
    </div>
  );
}
export function Milestones({ events, feed, profile, go, logs }: Shared) {
  const goals = feed.rows.filter(
    (r) => belongs(profile, r.athlete_id) && r.kind === "Achieved",
  );
  const prizes = awards(events, goals.length);
  return (
    <section className="five tile5">
      <div className="line5">
        <h3>Milestones</h3>
        <button onClick={() => go("badges")}>All badges</button>
      </div>
      {records(logs)
        .slice(0, 3)
        .map((r) => (
          <strong key={r}>Personal best · {r}</strong>
        ))}
      <details>
        <summary>
          {prizes.filter((x) => x[1]).length} of {prizes.length} unlocked
        </summary>
        {prizes.map(([name, hit]) => (
          <p key={name}>
            {hit ? "🏆" : "○"} {name}
          </p>
        ))}
      </details>
      <button onClick={() => go("journal")}>
        My goals &amp; technique log <ArrowRight />
      </button>
    </section>
  );
}
export function Journal({
  feed,
  profile,
  coach,
  athletes,
  events,
  logs,
  go,
}: Shared & { coach: boolean; athletes: AthleteProfile[] }) {
  const [id, pick] = useState(""),
    [kind, choose] = useState(coach ? "Coach" : "Journal"),
    [filter, show] = useState("All");
  const [msg, say] = useState("");
  const [expand, toggle] = useState(false);
  const people = athletes.filter((p) => p.role === "athlete" && p.remote_id);
  const person = coach ? people.find((p) => p.id === id) || people[0] : profile;
  if (!person?.remote_id)
    return (
      <p className="panel">
        Sync your linked athlete profile to open the journal.
      </p>
    );
  const list = feed.rows.filter((r) => belongs(person, r.athlete_id));
  const sessions = events
    .filter((e) => belongs(person, e.athlete_id))
    .sort((a, b) => b.date.localeCompare(a.date));
  const kinds = [
    "Journal",
    "Technique",
    "Goal",
    "Grading",
    "Competition",
    "Request",
    ...(coach ? ["Coach", "Setup"] : []),
  ];
  return (
    <div className="five">
      {coach && (
        <label>
          Athlete
          <select
            value={person.id}
            onChange={(e) => {
              pick(e.target.value);
              say("");
            }}
          >
            {people.map((p) => (
              <option value={p.id} key={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="duo5">
        <button onClick={() => go("gym")}>My gym</button>
        <button onClick={() => go("stats")}>Progress</button>
      </div>
      {msg && <strong role="status">{msg}</strong>}
      <button
        className="hot5"
        aria-expanded={expand}
        onClick={() => {
          toggle(!expand);
          say("");
        }}
      >
        {expand
          ? "Close entry"
          : coach
            ? "Add coach note or goal"
            : "Add entry or goal"}
      </button>
      {expand && (
        <form
          key={person.id + kind}
          className="tile5"
          onSubmit={async (e) => {
            e.preventDefault();
            const el = e.currentTarget,
              f = new FormData(el),
              value = (s: string) => String(f.get(s) || "").trim();
            const detail = [
              value("discipline"),
              value("duration") && value("duration") + " min",
              value("stage"),
              value("detail"),
            ]
              .filter(Boolean)
              .join(" · ");
            if (
              await feed.change({
                athlete_id: person.remote_id,
                kind,
                title: value("title"),
                detail,
                link: value("link") || null,
                session_id: value("session") || null,
              })
            ) {
              el.reset();
              show("All");
              toggle(false);
              say("Saved to the shared journal.");
            }
          }}
        >
          <h3>{coach ? "Coaching notebook" : "My fight journal"}</h3>
          <small>
            Shared with your coach · Use keyboard dictation for voice notes.
          </small>
          <select
            aria-label="Entry type"
            value={kind}
            onChange={(e) => {
              choose(e.target.value);
              say("");
            }}
          >
            {kinds.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
          <input
            name="title"
            required
            maxLength={180}
            aria-label="Title"
            placeholder={
              kind === "Request"
                ? "What should change?"
                : kind === "Coach"
                  ? "Message for athlete"
                  : kind === "Goal"
                    ? "What do you want to achieve?"
                    : "Title or technique"
            }
          />
          <select name="session" aria-label="Link session">
            <option value="">No linked session</option>
            {sessions
              .filter((e) => e.remote_id)
              .map((e) => (
                <option value={e.remote_id} key={e.id}>
                  {e.date} · {e.title}
                </option>
              ))}
          </select>
          {["Journal", "Technique", "Competition", "Grading"].includes(
            kind,
          ) && (
            <input
              name="discipline"
              aria-label="Discipline"
              placeholder="Discipline"
              maxLength={60}
            />
          )}
          {kind === "Journal" && (
            <>
              <input
                type="number"
                name="duration"
                aria-label="Duration in minutes"
                min="1"
                max="1440"
                placeholder="Minutes"
              />
              <select name="stage" aria-label="Difficulty">
                <option value="">Difficulty</option>
                <option>Easy</option>
                <option>Just right</option>
                <option>Hard</option>
              </select>
            </>
          )}
          {kind === "Technique" && (
            <select name="stage" aria-label="Stage">
              <option>Learning</option>
              <option>Practising</option>
              <option>Confident</option>
            </select>
          )}
          <textarea
            name="detail"
            maxLength={1800}
            aria-label="Notes"
            placeholder="What went well? What’s next?"
          />
          {coach && (
            <input
              name="link"
              type="url"
              pattern="https://.*"
              placeholder="Approved demo URL"
              aria-label="Demo link"
            />
          )}
          <button className="hot5" disabled={feed.busy}>
            Save {kind.toLowerCase()}
          </button>
        </form>
      )}
      {feed.error && <p role="alert">{feed.error}</p>}
      <select
        value={filter}
        aria-label="Filter journal"
        onChange={(e) => show(e.target.value)}
      >
        {["All", ...new Set(list.map((r) => r.kind))].map((k) => (
          <option key={k}>{k}</option>
        ))}
      </select>
      {!list.length && (
        <section className="tile5">
          <h3>Your first entry</h3>
          <p>
            Record a technique, a grading or a goal. You and your coach can both
            see entries here.
          </p>
        </section>
      )}
      {list
        .filter((r) => filter === "All" || r.kind === filter)
        .map((r) => (
          <article className="tile5" key={r.id}>
            <small>
              {r.kind} · {r.created_at.slice(0, 10)}{" "}
              {sessions.find((e) => e.remote_id === r.session_id)?.title}
            </small>
            <h3>{r.title}</h3>
            <p>{r.kind === "Achieved" ? "Goal reached" : r.detail}</p>
            {r.link?.startsWith("https://") && (
              <a href={r.link} target="_blank" rel="noreferrer">
                Watch demo
              </a>
            )}
            {r.kind === "Goal" &&
              !list.some((x) => x.kind === "Achieved" && x.detail === r.id) && (
                <button
                  disabled={feed.busy}
                  onClick={() =>
                    feed.change({
                      kind: "Achieved",
                      title: r.title,
                      athlete_id: r.athlete_id,
                      detail: r.id,
                    })
                  }
                >
                  Mark achieved
                </button>
              )}
            {r.author === getCacheOwner() && (
              <button
                disabled={feed.busy}
                onClick={() =>
                  confirm("Delete this entry?") && feed.change(r, true)
                }
              >
                Delete entry
              </button>
            )}
          </article>
        ))}
    </div>
  );
}
