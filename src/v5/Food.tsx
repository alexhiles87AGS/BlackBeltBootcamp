import React, { useState } from "react";
import { assist } from "./Gym";
export function Food({ fill }: { fill: (v: Record<string, string>) => void }) {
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
      say(
        "Could not identify this food. Enter the details below or try again.",
      );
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
    fill({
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
      fill({ name: names.join(", ") });
      say("Suggested names only. Check ingredients and add quantities.");
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  return (
    <details id="scan53" className="five">
      <summary>Barcode or food photo</summary>
      <label>
        Scan a barcode on this device
        <input
          type="file"
          accept="image/*"
          capture="environment"
          disabled={busy}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void run(() => photo(f, true));
          }}
        />
      </label>
      <label>
        Barcode
        <input
          inputMode="numeric"
          value={code}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <label>
        Portion in grams
        <input
          type="number"
          min="1"
          value={grams}
          onChange={(e) => portion(e.target.value)}
        />
      </label>
      <button disabled={busy} onClick={() => run(lookup)}>
        Look up on Open Food Facts
      </button>
      <a
        href="https://world.openfoodfacts.org/"
        rel="noreferrer"
        target="_blank"
      >
        Open Food Facts · ODbL
      </a>
      <label>
        Suggest names from a meal photo · optional AI
        <input
          type="file"
          accept="image/*"
          disabled={busy}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void run(() => photo(f, false));
          }}
        />
      </label>
      <p role="status">{msg}</p>
    </details>
  );
}
