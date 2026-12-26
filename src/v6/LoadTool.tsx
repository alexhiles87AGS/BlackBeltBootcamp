import React, { useState } from "react";
import { storage, setStorage } from "../services/cache";
import {
  loadOptions,
  nominal,
  extendedLoads,
  extendedPositions,
  pinList,
  emptyBars,
  homePlates,
} from "./load";
const bars = [
  "7 ft Olympic",
  "6 ft Olympic",
  "EZ bar",
  "Hammer bar",
  "Smith bar",
  "Custom bar",
];
const stacks = {
  smithLeft: "Smith · left",
  smithRight: "Smith · right",
  smithCentre: "Smith · rear",
  multiExtended: "Multi gym · extended 100 kg",
  v5stack: "Original settings",
};
function initial() {
  const stock: Record<string, number> = Object.fromEntries(
    [25, 20, 15, 10, 5, 2.5, 1.25].map((x) => [x, 0]),
  );
  for (const w of storage<string>("pairs", "").split(",").map(Number))
    if (w > 0 && w <= 100) stock[w] = (stock[w] || 0) + 2;
  return { mass: storage<string>("plateBar", ""), stock };
}
export function LoadTool() {
  const [stack, mode] = useState(false),
    [bar, select] = useState("7 ft Olympic"),
    [total, set] = useState(() => storage<string>("plateTotal", "75"));
  const [kit, save] = useState<Record<string, ReturnType<typeof initial>>>(() =>
    storage("v6bars", { "Custom bar": initial() }),
  );
  const [weight, add] = useState(""),
    [station, pick] = useState("smithLeft"),
    [msg, say] = useState("");
  const [custom, edit] = useState<Record<string, string>>(() =>
    storage(
      "v6pins",
      Object.fromEntries(Object.keys(stacks).map((k) => [k, storage(k, "")])),
    ),
  );
  const [pin, choose] = useState(0);
  const { stock, mass } = kit[bar] || {
    mass: emptyBars[bar] ?? "",
    stock: homePlates,
  };
  const preset = !custom[station]?.trim() && station.startsWith("smith");
  const ratio = station === "smithCentre" ? 1 : 2;
  const extended = station === "multiExtended";
  const pins = extended
    ? extendedLoads(custom[station] || "")
    : preset
      ? nominal.map((n) => n / ratio)
      : pinList(custom[station] || "");
  const positions = extended ? extendedPositions : pins.map((_, i) => i + 1);
  const idx = Math.max(0, Math.min(pin, positions.length - 1));
  function update(mass: string, stock: Record<string, number>) {
    const next = { ...kit, [bar]: { mass, stock } };
    save(next);
    setStorage("v6bars", next);
    say(
      JSON.stringify(storage("v6bars", null)) === JSON.stringify(next)
        ? "Saved on this device"
        : "Could not save on this device",
    );
  }
  const result =
    /^\d+(\.\d{1,2})?$/.test(mass.trim()) &&
    /^\d+(\.\d{1,2})?$/.test(total.trim())
      ? loadOptions(+total, +mass, stock)
      : null;
  const pairs = Object.values(stock).some((n) => n >= 2);
  return (
    <section className="tile5 v6">
      <h3>My weights</h3>
      <div className="switch6">
        {["Bar & plates", "Cable stack"].map((x, i) => (
          <button
            key={x}
            aria-pressed={stack === !!i}
            onClick={() => {
              mode(!!i);
              say("");
            }}
          >
            {x}
          </button>
        ))}
      </div>
      {stack ? (
        <>
          <select
            aria-label="Cable station"
            value={station}
            onChange={(e) => {
              pick(e.target.value);
              choose(
                e.target.value === "multiExtended"
                  ? storage<number>("v6LastPosition", 0)
                  : 0,
              );
              say("");
            }}
          >
            {Object.entries(stacks).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          {preset && (
            <small>
              Confirmed October chart · 16 positions · {ratio} to 1 pulley. The
              top block may have no pin hole.
            </small>
          )}
          {station === "multiExtended" && (
            <small>
              18 positions · 100 kg capacity.{" "}
              {!custom[station]?.trim() &&
                "Estimated using a 3 kg top block and 17 plates of 5.7 kg."}{" "}
              Handle resistance depends on the pulleys.
            </small>
          )}
          {positions.length > 0 ? (
            <>
              <div className="hero6">
                {extended && !pins.length ? (
                  <>
                    <span>Extended multi-gym</span>
                    <strong>Position {idx + 1}</strong>Enter 18 increasing stack
                    weights
                  </>
                ) : (
                  <>
                    {extended
                      ? custom[station]?.trim()
                        ? "Recorded stack weight"
                        : "Estimated stack weight"
                      : preset
                        ? "Nominal cable load"
                        : "Recorded load"}
                    <strong>{pins[idx]} kg</strong>Position {idx + 1}{" "}
                  </>
                )}
                {preset && "· " + nominal[idx] + " kg on the stack"}
              </div>
              <div className="pins6">
                {positions.map((v, i) => (
                  <button
                    key={i}
                    aria-pressed={idx === i}
                    onClick={() => {
                      choose(i);
                      if (extended) setStorage("v6LastPosition", i);
                    }}
                  >
                    {v}
                    {pins.length > 0 && <span>{pins[i]} kg</span>}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <small>
              Add increasing weights for this station, one per position.
            </small>
          )}
          <details key={station} open={!positions.length}>
            <summary>Edit cable loads</summary>
            <label>
              Actual kg per position, lightest first. Separate with commas.{" "}
              {extended &&
                "Enter all 18 stack weights or clear the list to restore the estimates."}
              <textarea
                value={custom[station] || ""}
                onChange={(e) => {
                  edit({ ...custom, [station]: e.target.value });
                  choose(0);
                  say("Unsaved changes");
                }}
              />
            </label>
            <button
              disabled={
                !preset &&
                !pins.length &&
                (!extended || !!custom[station]?.trim())
              }
              onClick={() => {
                const saved = {
                  ...storage<Record<string, string>>("v6pins", {}),
                  [station]: custom[station] || "",
                };
                setStorage("v6pins", saved);
                say(
                  JSON.stringify(storage("v6pins", null)) ===
                    JSON.stringify(saved)
                    ? "Saved on this device"
                    : "Check device storage",
                );
              }}
            >
              Save station settings
            </button>
          </details>
        </>
      ) : (
        <>
          <select
            aria-label="Choose bar"
            value={bar}
            onChange={(e) => {
              select(e.target.value);
              say("");
            }}
          >
            {bars.map((b) => (
              <option key={b}>{b}</option>
            ))}
          </select>
          <small>
            Home inventory · 100 kg bumpers plus 35 kg plates. Check which
            plates fit this bar and edit below.
          </small>
          {bar === "Smith bar" && !mass && (
            <small>
              Starting resistance unknown. Enter the verified starting
              resistance to calculate the total.
            </small>
          )}
          <div className="two6">
            <label>
              Total kg
              <input
                inputMode="decimal"
                value={total}
                onChange={(e) => {
                  set(e.target.value);
                  setStorage("plateTotal", e.target.value);
                }}
              />
            </label>
            <label>
              Empty bar kg
              <input
                inputMode="decimal"
                placeholder="Enter weight"
                value={mass}
                onChange={(e) => update(e.target.value, stock)}
              />
            </label>
          </div>
          <div className="panel6" aria-live="polite">
            {!result ? (
              "Enter the target including the bar and the starting weight of this bar."
            ) : result.exact ? (
              <>
                <b>
                  {result.exact.length ? "Load on each side" : "Empty bar only"}
                </b>
                <strong>{+((+total - +mass) / 2).toFixed(2)} kg</strong>
                {!!result.exact.length && (
                  <div className="plates6">
                    {result.exact.map((w, i) => (
                      <b key={i} style={{ height: 40 + Math.min(w * 2, 55) }}>
                        {w}
                      </b>
                    ))}
                  </div>
                )}
                {result.exact.length > 0 && (
                  <b>{result.exact.join(" + ")} kg per side</b>
                )}{" "}
                {mass} kg bar + 2 × {+((+total - +mass) / 2).toFixed(2)} kg ={" "}
                {total} kg
              </>
            ) : !pairs ? (
              "Add matching plates below. Count each plate separately."
            ) : (
              <>
                Choose a nearby total
                <div className="two6">
                  {result.nearest.map((n) => (
                    <button
                      key={n}
                      onClick={() => {
                        set(String(n));
                        setStorage("plateTotal", String(n));
                      }}
                    >
                      {n} kg
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
          <details key={bar}>
            <summary>Plates that fit this bar</summary>
            <small>
              Home kit includes two bumpers each of 20, 15, 10 and 5 kg and two
              plates each of 10, 5 and 2.5 kg. Adjust the individual counts for
              this bar. Matching pairs only · 200 kg plate limit.
            </small>
            {Object.keys(stock)
              .map(Number)
              .sort((a, b) => b - a)
              .map((w) => (
                <div className="row6" key={w}>
                  <b style={{ flex: 1 }}>{w} kg</b>
                  {[-1, 1].map((d) => (
                    <React.Fragment key={d}>
                      {d === 1 && <b>{stock[w]}</b>}
                      <button
                        aria-label={
                          (d < 0 ? "Remove " : "Add ") + w + " kg plate"
                        }
                        disabled={stock[w] + d < 0 || stock[w] + d > 40}
                        onClick={() =>
                          update(mass, { ...stock, [w]: stock[w] + d })
                        }
                      >
                        {d < 0 ? "−" : "+"}
                      </button>
                    </React.Fragment>
                  ))}
                </div>
              ))}
            <div className="two6">
              <input
                aria-label="Extra plate weight"
                inputMode="decimal"
                value={weight}
                placeholder="Other kg"
                onChange={(e) => add(e.target.value)}
              />
              <button
                disabled={
                  !/^\d+(\.\d{1,2})?$/.test(weight) ||
                  +weight <= 0 ||
                  +weight > 100 ||
                  (+weight) in stock
                }
                onClick={() => {
                  update(mass, { ...stock, [+weight]: 0 });
                  add("");
                }}
              >
                Add size
              </button>
            </div>
          </details>
        </>
      )}
      <small role="status">{msg}</small>
    </section>
  );
}
