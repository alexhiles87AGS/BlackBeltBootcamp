import type { CalendarEvent, WorkoutLog } from "../types";

type Entry = Pick<WorkoutLog, "exercise_name" | "sets" | "completed">;

// Never substitute planned or previous performance for a missing entry.
export function workoutText(
  session: Pick<CalendarEvent, "title" | "date">,
  entries: Entry[],
) {
  const blocks = entries.flatMap((entry) => {
    const rows = (entry.sets ?? [])
      .filter((set) => set.completed)
      .map((set, index) => {
        const kg = String(set.weight ?? "").trim();
        const reps = String(set.reps ?? "").trim();
        const numbers = [
          set.multiGymPin ? "Multi-gym position " + set.multiGymPin : kg && kg + " kg",
          reps && reps + (reps === "1" ? " rep" : " reps"),
        ].filter(Boolean);
        return (
          "Set " +
          (set.set_number || index + 1) +
          " - " +
          (numbers.join(" x ") || "Completed without numbers")
        );
      });
    if (!rows.length && !entry.completed) return [];
    return [
      [
        entry.exercise_name,
        ...(rows.length ? rows : ["Completed without numbers"]),
      ].join("\n"),
    ];
  });
  return blocks.length
    ? [session.title + " - " + session.date, ...blocks].join("\n\n")
    : "";
}

export function workoutExports(events: CalendarEvent[], logs: WorkoutLog[]) {
  const bySession = new Map<string, WorkoutLog[]>();
  for (const log of logs) {
    if (!log.session_id) continue;
    if (!bySession.has(log.session_id)) bySession.set(log.session_id, []);
    bySession.get(log.session_id).push(log);
  }
  return events
    .filter((e) => e.status === "completed")
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) ||
        (b.time || "").localeCompare(a.time || ""),
    )
    .flatMap((e) => {
      const entries = [...new Set([e.id, e.remote_id].filter(Boolean))].flatMap(
        (id) => bySession.get(id) || [],
      );
      const text = workoutText(e, entries);
      return text
        ? [
            {
              id: e.id,
              label: [e.date, e.time, e.title].filter(Boolean).join(" · "),
              text,
            },
          ]
        : [];
    });
}
