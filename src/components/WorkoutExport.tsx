import { useRef, useState, useMemo } from "react";
import { Copy, Check } from "lucide-react";
import type { CalendarEvent, WorkoutLog } from "../types";
import { workoutExports } from "../services/workoutText";
import "./WorkoutExport.css";

export function WorkoutExport({ text }: { text: string }) {
  const preview = useRef<HTMLDetailsElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const [result, show] = useState<"copied" | "manual" | "">("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      show("copied");
    } catch {
      preview.current.open = true;
      field.current.focus();
      field.current.select();
      field.current.setSelectionRange(0, text.length);
      show("manual");
    }
  }
  if (!text) return null;
  return (
    <div className="workoutExport">
      <button type="button" onClick={copy}>
        {result === "copied" ? <Check size={18} /> : <Copy size={18} />} Copy
        for WHOOP
      </button>
      <div role="status">
        {result === "copied"
          ? "Copied. Paste into WHOOP."
          : result === "manual"
            ? "Use Copy on the selected text, then paste into WHOOP."
            : ""}
      </div>
      <details
        ref={preview}
        onToggle={(event) => {
          if (event.currentTarget.open)
            event.currentTarget.scrollIntoView({ block: "center" });
        }}
      >
        <summary>Preview workout text</summary>
        <textarea
          ref={field}
          readOnly
          aria-label="Workout text"
          rows={Math.min(10, text.split("\n").length + 1)}
          value={text}
        />
      </details>
    </div>
  );
}

export function ExportHistory({
  events,
  logs,
}: {
  events: CalendarEvent[];
  logs: WorkoutLog[];
}) {
  const entries = useMemo(() => workoutExports(events, logs), [events, logs]);
  const [id, choose] = useState("");
  const selected = entries.find((entry) => entry.id === id) || entries[0];
  if (!selected) return null;
  return (
    <details className="panel workoutExports">
      <summary>Export a workout for WHOOP</summary>
      <select
        aria-label="Completed workout"
        value={selected.id}
        onChange={(event) => choose(event.target.value)}
      >
        {entries.map((entry) => (
          <option key={entry.id} value={entry.id}>
            {entry.label}
          </option>
        ))}
      </select>
      <WorkoutExport key={selected.text} text={selected.text} />
    </details>
  );
}
