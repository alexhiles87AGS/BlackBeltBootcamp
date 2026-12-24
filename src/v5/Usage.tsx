import React, { useState } from "react";
import { storage, setStorage, removeStorage } from "../services/cache";
const key = "v5counts";
export function track(page: string) {
  if (!storage("v5optIn", false)) return;
  const counts = storage<Record<string, number>>(key, {});
  setStorage(key, { ...counts, [page]: (counts[page] || 0) + 1 });
}
export function Usage() {
  const [enabled, toggle] = useState(() => storage("v5optIn", false));
  return (
    <details>
      <summary>My usage · {enabled ? "On" : "Off"}</summary>
      <p>
        Count screen visits on this device only. Turning it off clears the
        counts.
      </p>
      <button
        onClick={() => {
          if (enabled) removeStorage(key);
          setStorage("v5optIn", !enabled);
          toggle(!enabled);
        }}
      >
        {enabled ? "Clear and turn off" : "Enable counts"}
      </button>
      {enabled &&
        Object.entries(storage<Record<string, number>>(key, {})).map(
          ([name, count]) => (
            <p key={name}>
              {name} · {count}
            </p>
          ),
        )}
    </details>
  );
}
