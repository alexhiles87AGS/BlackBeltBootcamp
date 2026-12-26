import React, { useState } from "react";
import { foods, total, options, Portion } from "../v6/meals";
import {
  ScanBarcode,
  Camera,
  Pencil,
  ChevronRight,
  Search,
} from "lucide-react";
import { assist } from "./Gym";
export function Food({ fill }: { fill: (v: Record<string, string>) => void }) {
  const [mode, setMode] = useState(-1);
  const blank = (): Portion => ({ q: "", index: -1, g: "" });
  const [items, change] = useState<Portion[]>([blank()]);
  const sum = total(items);
  function focusMeal() {
    document.getElementById("food-name")?.focus();
  }
  function apply(v: Record<string, string>) {
    fill(v);
    setMode(-1);
    change([blank()]);
    requestAnimationFrame(focusMeal);
  }
  const [code, set] = useState(""),
    [msg, say] = useState(""),
    [busy, wait] = useState(false);
  const [grams, portion] = useState("100");
  async function run(action: () => Promise<void>) {
    wait(true);
    say("Working…");
    try {
      await action();
    } catch {
      say("No result. Check your barcode or search UK foods manually.");
    } finally {
      wait(false);
    }
  }
  async function lookup() {
    if (!/^([0-9]{8}|[0-9]{12,14})$/.test(code) || !(+grams > 0)) throw Error();
    const r = await fetch(
      "https://world.openfoodfacts.org/api/v2/product/" +
        code +
        ".json?fields=product_name,nutriments",
    );
    const { product: p } = await r.json();
    if (!p?.product_name) throw Error();
    const amount = (key: string) =>
      p.nutriments?.[key + "_100g"] == null
        ? ""
        : String(
            Math.round((p.nutriments[key + "_100g"] * Number(grams)) / 10) / 10,
          );
    apply({
      name: p.product_name,
      serving: grams + " g",
      protein_g: amount("proteins"),
      carbs_g: amount("carbohydrates"),
      calories: amount("energy-kcal"),
      fats_g: amount("fat"),
    });
    say(
      "Check the serving and missing values against the packet before saving.",
    );
  }
  async function photo(file: File, barcode: boolean) {
    const url = URL.createObjectURL(file);
    try {
      if (barcode) {
        const { BrowserMultiFormatReader } = await import("@zxing/browser");
        const res = await new BrowserMultiFormatReader().decodeFromImageUrl(
          url,
        );
        set(res.getText());
        say("Check the barcode and portion, then look up.");
        return;
      }
      if (
        !confirm(
          "Send a resized photo to the AI service for food suggestions? Choose food only, with no people or personal information.",
        )
      ) {
        say("Cancelled");
        return;
      }
      const img = new Image();
      img.src = url;
      await img.decode();
      const scale = Math.min(1, 768 / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = img.width * scale;
      canvas.height = img.height * scale;
      canvas
        .getContext("2d")!
        .drawImage(img, 0, 0, canvas.width, canvas.height);
      const names = await assist({
        mode: "food",
        image: canvas.toDataURL("image/jpeg", 0.8),
      });
      if (!names.length) throw Error();
      change(names.map((q: string) => ({ ...blank(), q })));
      say(
        "Review each suggested food. Choose the correct preparation and enter grams.",
      );
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  return (
    <div className="v6" id="meal6">
      {mode === -1 ? (
        <>
          {[
            "Scan barcode",
            "Take a food photo",
            "Search UK foods",
            "Enter manually",
          ].map((x, i) => (
            <button
              className="action6"
              key={x}
              onClick={() => {
                say("");
                if (i === 3) focusMeal();
                else setMode(i);
              }}
            >
              {[<ScanBarcode />, <Camera />, <Search />, <Pencil />][i]}
              <b>{x}</b>
              <ChevronRight />
            </button>
          ))}
        </>
      ) : (
        <>
          <div className="row6">
            <h4>{["Barcode", "Meal photo", "UK food database"][mode]}</h4>
            <button
              className="link6"
              disabled={busy}
              onClick={() => {
                setMode(-1);
                say("");
              }}
            >
              Back
            </button>
          </div>
          {mode < 2 && (
            <label className="take6">
              <Camera /> {mode === 0 ? "Scan packaging" : "Photograph meal"}
              <input
                disabled={busy}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) void run(() => photo(file, mode === 0));
                }}
              />
            </label>
          )}
          {mode === 0 ? (
            <>
              <label>
                Barcode
                <input
                  value={code}
                  inputMode="numeric"
                  onChange={(e) => set(e.target.value)}
                />
              </label>
              <label>
                Portion (g)
                <input
                  type="number"
                  min="1"
                  value={grams}
                  onChange={(e) => portion(e.target.value)}
                />
              </label>
              <button disabled={busy} onClick={() => run(lookup)}>
                Look up product
              </button>
              <a
                target="_blank"
                rel="noreferrer"
                href="https://world.openfoodfacts.org/"
              >
                Open Food Facts · ODbL
              </a>
            </>
          ) : (
            <>
              <small>
                {mode === 1
                  ? "Choosing a photo sends it to the food recognition service for name suggestions. "
                  : ""}
                Check preparation, portions, oils and sauces. Choose cooked or
                raw values to match the weight.
              </small>
              {items.map((item, i) => {
                function update(v: Partial<Portion>) {
                  change((prev) =>
                    prev.map((x, j) => (i === j ? { ...x, ...v } : x)),
                  );
                }
                const results = options(item.q);
                return (
                  <div key={i} className="panel6">
                    <label>
                      Food {i + 1}
                      <input
                        type="search"
                        placeholder="e.g. rice, boiled"
                        value={item.q}
                        onChange={(e) =>
                          update({ q: e.target.value, index: -1 })
                        }
                      />
                    </label>
                    {item.q && (
                      <label>
                        Confirm food
                        <select
                          value={item.index}
                          onChange={(e) => update({ index: +e.target.value })}
                        >
                          <option value="-1">
                            {results.length
                              ? "Choose a match"
                              : "Try fewer words"}
                          </option>
                          {results.map(({ n, i }) => (
                            <option key={i} value={i}>
                              {n}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    {item.index >= 0 && <small>{foods[item.index][0]}</small>}
                    <div className="two6">
                      <label>
                        Grams
                        <input
                          inputMode="decimal"
                          value={item.g}
                          onChange={(e) => update({ g: e.target.value })}
                        />
                      </label>
                      <button
                        onClick={() =>
                          change(
                            items.length === 1
                              ? [blank()]
                              : items.filter((_, j) => i !== j),
                          )
                        }
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                );
              })}
              <button
                disabled={busy}
                onClick={() => change([...items, blank()])}
              >
                + Add food
              </button>
              {sum && (
                <div className="hero6">
                  Estimated meal<strong>{sum[0]} kcal</strong>
                  {sum[1]} g protein · {sum[2]} g carbs · {sum[3]} g fat
                </div>
              )}
              <button
                disabled={!sum || busy}
                onClick={() =>
                  apply({
                    name: items
                      .map((x) => foods[x.index][0].split(",")[0])
                      .join(" + "),
                    serving: items
                      .map((x) => x.g + " g " + foods[x.index][0])
                      .join(" · "),
                    calories: String(sum[0]),
                    protein_g: String(sum[1]),
                    carbs_g: String(sum[2]),
                    fats_g: String(sum[3]),
                  })
                }
              >
                Review before logging
              </button>
              <small>
                <a
                  href="https://www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid"
                  target="_blank"
                  rel="noreferrer"
                >
                  UK CoFID 2021
                </a>{" "}
                · Contains public sector information licensed under the{" "}
                <a
                  href="https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/"
                  target="_blank"
                  rel="noreferrer"
                >
                  Open Government Licence v3.0
                </a>
                . Trace values count as zero.
              </small>
            </>
          )}
        </>
      )}
      <small role="status">{busy ? "Checking…" : msg}</small>
    </div>
  );
}
