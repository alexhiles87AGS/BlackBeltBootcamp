import type { CalendarEvent, WorkoutLog } from "../types";
import { iso, weekDates, startOfWeek, addDays } from "../services/domain";
export const homeKit = [
  "body weight",
  "smith machine",
  "barbell",
  "dumbbell",
  "cable",
  "plate",
  "bench",
  "EZ bar",
  "hammer bar",
  "rack",
  "punch bag",
];
export function week(events: CalendarEvent[]) {
  const days = weekDates().map(iso);
  return events.filter((e) => days.includes(e.date));
}
export function awards(events: CalendarEvent[], goals: number) {
  const done = events.filter((e) => e.status === "completed");
  const buckets = new Map<string, CalendarEvent[]>();
  for (const e of events) {
    const day = iso(startOfWeek(e.date));
    buckets.set(day, [...(buckets.get(day) || []), e]);
  }
  const consistent = [...buckets.keys()].some((d) =>
    [0, 7, 14, 21].every((offset) =>
      buckets
        .get(iso(addDays(startOfWeek(d), offset)))
        ?.every((e) => e.status === "completed"),
    ),
  );
  const dates = done.map((e) => e.date).sort();
  return [
    ["First session", done.length > 0],
    ["Century club", done.length >= 100],
    [
      "Mat time · 25 BJJ classes",
      done.filter((e) => /bjj|jiu.jitsu/i.test(e.class_name || e.type))
        .length >= 25,
    ],
    [
      "All rounder · 3 disciplines",
      [...buckets.values()].some(
        (es) =>
          new Set(
            es
              .filter((e) => e.status === "completed")
              .map((e) => e.class_name || e.type),
          ).size >= 3,
      ),
    ],
    ["Four complete weeks", consistent],
    [
      "Comeback · after 7 days away",
      dates.some(
        (d, i) => i && Date.parse(d) - Date.parse(dates[i - 1]) >= 8 * 86400000,
      ),
    ],
    ["Goal getter", goals > 0],
  ] as const;
}
export function records(logs: WorkoutLog[]) {
  const best = new Map<string, number>(),
    out: string[] = [];
  for (const log of [...logs].sort((a, b) => a.date.localeCompare(b.date))) {
    const weight = Math.max(
      0,
      ...(log.sets || [])
        .filter((s) => s.completed)
        .map((s) => Number(s.weight) || 0),
    );
    const old = best.get(log.exercise_id) || 0;
    if (weight > old) {
      if (old)
        out.unshift(log.exercise_name + " · " + old + " → " + weight + " kg");
      best.set(log.exercise_id, weight);
    }
  }
  return out;
}
export function plates(total: number, bar: number, stock: string) {
  const delta = (total - bar) * 50;
  if (!Number.isInteger(delta) || delta < 0 || total > 1000 || bar < 0)
    return null;
  const paths = new Map<number, number[]>([[0, []]]);
  for (const p of stock
    .split(",")
    .slice(0, 60)
    .map(Number)
    .filter((n) => n > 0 && Number.isInteger(n * 100))
    .sort((a, b) => b - a))
    for (const [w, list] of [...paths]) {
      const k = w + p * 100;
      if (
        k <= delta &&
        (!paths.has(k) || paths.get(k)!.length > list.length + 1)
      )
        paths.set(k, [...list, p]);
    }
  return paths.get(delta) || null;
}
export function reminder(e: CalendarEvent) {
  const date =
    e.date.replace(/-/g, "") +
    "T" +
    (e.time || "09:00").slice(0, 5).replace(":", "") +
    "00";
  const title = e.title.replace(/[\r\n,;\\]/g, " ");
  const data = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//BBB//Sessions//EN",
    "BEGIN:VEVENT",
    "UID:" + e.id + "@blackbeltbootcamp",
    "DTSTAMP:" +
      new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) +
      "Z",
    "DTSTART:" + date,
    "DURATION:PT1H",
    "SUMMARY:" + title,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    "DESCRIPTION:Training",
    "TRIGGER:-PT15M",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
  return "data:text/calendar;charset=utf-8," + encodeURIComponent(data);
}
