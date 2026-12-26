// Centi-kilograms avoid accumulating rounding errors. A state owns matching pairs only.
export function loadOptions(
  target: number,
  bar: number,
  stock: Record<string, number>,
) {
  const valid = (n: number) =>
    Number.isFinite(n) &&
    n >= 0 &&
    Math.abs(n * 100 - Math.round(n * 100)) < 1e-6;
  if (!valid(target) || !target || !valid(bar)) return null;
  const sums = new Map<number, number[]>([[0, []]]);
  for (const weight of Object.keys(stock)
    .map(Number)
    .sort((a, b) => b - a)) {
    if (
      !valid(weight) ||
      !weight ||
      weight > 100 ||
      !Number.isInteger(stock[weight]) ||
      stock[weight] < 0 ||
      stock[weight] > 40
    )
      return null;
    for (let k = 0; k < Math.floor(stock[weight] / 2); k++) {
      for (const [s, plates] of Array.from(sums)) {
        const next = s + Math.round(200 * weight);
        const current = sums.get(next),
          option = [...plates, weight];
        const first = current
          ? option.findIndex((p, i) => current[i] !== p)
          : -1;
        if (
          next <= 20000 &&
          (!current ||
            current.length > option.length ||
            (current.length === option.length &&
              first >= 0 &&
              option[first] > current[first]))
        )
          sums.set(next, option);
      }
    }
  }
  const diff = Math.round(100 * (target - bar));
  const sorted = Array.from(sums.keys()).sort((a, b) => a - b);
  return {
    exact: sums.get(diff),
    nearest: [
      sorted.filter((x) => x < diff).pop(),
      sorted.find((x) => x > diff),
    ]
      .filter((x) => x != null && x + bar * 100 > 0)
      .map((x) => +(bar + x / 100).toFixed(2)),
  };
}
export const nominal = Array.from({ length: 16 }, (_, i) => (30 + 57 * i) / 10);
export const extendedPositions = Array.from({ length: 18 }, (_, i) => i + 1);
export function extendedLoads(raw: string) {
  if (!raw.trim())
    return extendedPositions.map((n) => (30 + 57 * (n - 1)) / 10);
  const list = pinList(raw);
  return list.length === extendedPositions.length ? list : [];
}
export function pinList(text: string) {
  const values = text.split(/[,\n]/).map((x) => x.trim());
  if (
    values.length > 64 ||
    values.some(
      (x, i) =>
        !/^\d+(\.\d{1,3})?$/.test(x) ||
        +x <= 0 ||
        (i > 0 && +x <= +values[i - 1]),
    )
  )
    return [];
  return values.map(Number);
}
export const homePlates: Record<string, number> = {
  20: 2,
  15: 2,
  10: 4,
  5: 4,
  2.5: 2,
};
export const emptyBars: Record<string, string> = {
  "7 ft Olympic": "20",
  "6 ft Olympic": "15",
  "EZ bar": "8",
  "Hammer bar": "10",
  "Smith bar": "",
};
