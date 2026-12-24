export type Source = "whoop" | "watch";
export type Options = {
  whoop: boolean;
  watch: boolean;
  primary: Source;
  max: number;
  history: boolean;
  cloud: boolean;
};
export const defaults: Options = {
  whoop: false,
  watch: false,
  primary: "whoop",
  max: 0,
  history: false,
  cloud: false,
};
export type Point = {
  source: Source;
  hr: number;
  at: number;
  exercise: string;
};
export type Track = {
  points: Point[];
  kcal?: number;
  last: Partial<Record<Source, Point>>;
  drops: number[];
};
export const fresh = (): Track => ({
  points: [],
  last: {},
  drops: [],
});
export const label = (s: Source) => (s === "watch" ? "Apple Watch" : "WHOOP");
export function current(t: Track, c: Options, now: number) {
  const order: Source[] =
    c.primary === "watch" ? ["watch", "whoop"] : ["whoop", "watch"];
  for (const s of order) {
    const p = t.last[s];
    if (c[s] && p && now - p.at < 15000 && now - p.at >= -1000) return p;
  }
}
export function sample(t: Track, c: Options, p: Point, now: number) {
  if (
    !["whoop", "watch"].includes(p.source) ||
    !c[p.source] ||
    !Number.isFinite(p.at) ||
    !Number.isFinite(p.hr) ||
    p.hr < 25 ||
    p.hr > 250 ||
    p.at > now + 1000 ||
    now - p.at >= 15000 ||
    p.at <= (t.last[p.source]?.at ?? 0)
  )
    return;
  t.last[p.source] = p;
  const last = t.points[t.points.length - 1];
  if (current(t, c, now) === p && (!last || p.at - last.at >= 1000))
    t.points.push(p);
}
export const zone = (bpm: number, max: number) =>
  max >= 80 && max <= 250
    ? [0.6, 0.7, 0.8, 0.9].filter((n) => bpm >= n * max).length + 1
    : 0;
export function report(t: Track, max: number) {
  const points = t.points,
    zones = [0, 0, 0, 0, 0],
    groups = new Map<string, number[]>();
  let total = 0,
    seconds = 0,
    peak = 0;
  points.forEach((p, i) => {
    const duration = Math.max(
      0,
      Math.min(10, ((points[i + 1]?.at ?? p.at) - p.at) / 1000),
    );
    const z = zone(p.hr, max);
    if (z) zones[z - 1] += duration;
    seconds += duration;
    total += duration * p.hr;
    peak = Math.max(peak, p.hr);
    const g = groups.get(p.exercise) ?? [0, 0, 0];
    g[0] += p.hr;
    g[1]++;
    g[2] = Math.max(g[2], p.hr);
    groups.set(p.exercise, g);
  });
  return {
    average: seconds ? Math.round(total / seconds) : points[0]?.hr,
    peak: peak || undefined,
    kcal: t.kcal,
    zones: zones.map(Math.round),
    drops: t.drops,
    exercises: Array.from(groups, ([name, [sum, count, high]]) => ({
      name,
      avg: Math.round(sum / count),
      high,
    })),
    trace: points
      .filter((_, i) => i % Math.max(1, Math.ceil(points.length / 150)) === 0)
      .map((p) => [p.at, p.hr]),
    sources: [...new Set(points.map((p) => label(p.source)))],
  };
}
export type Record52 = ReturnType<typeof report> & {
  id: string;
  title: string;
  at: number;
  end: number;
  volume: number;
};
