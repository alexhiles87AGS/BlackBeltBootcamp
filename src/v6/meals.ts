import table from "./cofid.json";
// CoFID 2021 Proximates, complete per-100 g entries only. Trace amounts rounded to zero.
export const foods = table as [string, number, number, number, number][];
export type Portion = { q: string; index: number; g: string };
export function total(items: Portion[]) {
  if (
    !items.length ||
    items.some((x) => !foods[x.index] || !(+x.g > 0 && +x.g <= 10000))
  )
    return null;
  return [1, 2, 3, 4].map(
    (n) =>
      Math.round(
        items.reduce(
          (sum, x) => sum + (Number(foods[x.index][n]) * Number(x.g)) / 100,
          0,
        ) * 10,
      ) / 10,
  );
}
export function options(q: string) {
  const terms = q
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
  if (!terms.length) return [];
  return foods
    .map(([n], i) => ({ n, i }))
    .filter(({ n }) => terms.every((t) => n.toLowerCase().includes(t)))
    .sort((a, b) => a.n.length - b.n.length)
    .slice(0, 30);
}
