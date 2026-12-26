import React, { useState } from "react";
import { ChevronRight, Search, SlidersHorizontal, X } from "lucide-react";
import { parts, styles, primary } from "./search";
import type { Exercise } from "../types";
import { Thumb } from "../v5/DiscoveryPanel";
import { MuscleMap } from "../v5/MuscleMap";
const samples = [
  "0042",
  "0037",
  "0054",
  "1635",
  "0015",
  "1411",
  "0057",
  "0256",
  "bb2-smith-machine-calf-raise",
  "0250",
  "0117",
  "0998",
];
export function Browse({
  rows,
  pick,
}: {
  rows: Exercise[];
  pick: (g: string) => void;
}) {
  const [map, set] = useState(false);
  const groups = parts
    .map((name, i) => {
      const items = rows.filter((e) => primary(e) === name);
      return {
        name,
        items,
        ex:
          items.find((x) => x.exercise_id === samples[i]) ||
          items.find((x) => x.thumbnail_url) ||
          items[0],
      };
    })
    .filter((x) => x.items.length);
  return (
    <div className="v6">
      <div className="switch6">
        <button aria-pressed={!map} onClick={() => set(false)}>
          Primary muscle
        </button>
        <button aria-pressed={map} onClick={() => set(true)}>
          Body map
        </button>
      </div>
      {map ? (
        <>
          <MuscleMap
            browse
            zones={groups.map((x) => ({ label: x.name, age: null }))}
            selected=""
            pick={pick}
          />
          <div className="wrap6">
            {groups.map((g) => (
              <button key={g.name} onClick={() => pick(g.name)}>
                {g.name}
              </button>
            ))}
          </div>
        </>
      ) : (
        <div className="tiles6">
          {groups.map((g) => (
            <button key={g.name} onClick={() => pick(g.name)}>
              <Thumb e={g.ex} />
              <span>
                {g.name}
                <small>{g.items.length} exercises</small>
              </span>
              <ChevronRight size={16} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
export function Find({
  q,
  change,
  style,
  choose,
  reset,
  children,
  group = "",
  clear,
  active = 0,
}: {
  q: string;
  change: (v: string) => void;
  style: string;
  choose: (s: string) => void;
  reset: () => void;
  children: React.ReactNode;
  group?: string;
  clear?: () => void;
  active?: number;
}) {
  const [open, set] = useState(false);
  return (
    <div className="v6">
      <div className="row6">
        <div className="query6">
          <Search size={18} />
          <input
            aria-label="Search exercises"
            placeholder="Find a movement or muscle"
            type="text"
            value={q}
            onChange={(e) => change(e.target.value)}
          />
          {q && (
            <button aria-label="Clear search" onClick={() => change("")}>
              <X size={17} />
            </button>
          )}
        </div>
        <button
          className="filter6"
          aria-expanded={open}
          onClick={() => set(!open)}
          aria-label="Filters"
        >
          <SlidersHorizontal size={19} />
          {active || ""}
        </button>
      </div>
      <div className="disc6">
        {styles.map((x) => (
          <button key={x} aria-pressed={x === style} onClick={() => choose(x)}>
            {x}
          </button>
        ))}
      </div>
      <div className="row6">
        {group && (
          <button onClick={clear}>
            {group} <X size={15} />
          </button>
        )}
        <button
          className="link6"
          onClick={() => {
            reset();
            set(false);
          }}
        >
          Reset filters
        </button>
      </div>
      {open && (
        <div className="filters6">
          {children}
          <button onClick={() => set(false)}>Show results</button>
        </div>
      )}
    </div>
  );
}
