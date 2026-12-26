import React from "react";
// One shared coordinate system for mirrored left/right regions. The buttons
// below the graphic offer the same selection without relying on colour.
const shared = {
  Shoulders: "M49 37 Q30 37 33 61 L44 56Z",
  Arms: "M33 62 L44 58 39 84 26 113 21 111 27 84Z",
  Calves: "M41 176 Q36 188 45 219 L52 219 55 195 53 176Z",
};
const front = {
  ...shared,
  Chest: "M50 38 L59 42 59 65 45 63 44 56Z",
  Core: "M46 66 L59 68 59 113 45 105 48 90Z",
  Quads: "M45 107 L59 116 55 162 42 166 Q36 127 45 107Z",
};
const back = {
  ...shared,
  Back: "M50 37 L59 34 59 96 47 100 49 81 44 56Z",
  Glutes: "M46 102 L59 98 59 124 Q48 132 40 123Z",
  Hamstrings: "M40 126 Q50 132 59 127 L54 165 42 166Z",
};
export function MuscleMap({
  browse=false,
  zones,
  selected,
  pick,
}: {
  browse?:boolean;
  zones: { label: string; age: number | null }[];
  selected: string;
  pick: (label: string) => void;
}) {
  return (
    <div>
      <svg
        viewBox="0 0 300 254"
        aria-hidden="true"
        style={{ display: "block", width: "100%", maxHeight: 224 }}
      >
        {[front, back].map((areas, i) => (
          <g key={i} transform={"translate(" + (i ? 158 : 22) + " 4)"}>
            <g fill="currentColor" opacity=".17">
              <ellipse cx="60" cy="17" rx="11" ry="14" />
              <path d="M54 27H66L68 37H52Z" />
              {[0, 1].map((j) => (
                <path
                  key={j}
                  transform={j ? "translate(120 0) scale(-1 1)" : ""}
                  d="M41 166L54 164 53 178 41 178Z M45 219L52 219 52 230 34 230Z M21 110L26 112 25 124 17 120Z"
                />
              ))}
            </g>
            {[0, 1].map((j) => (
              <g key={j} transform={j ? "translate(120 0) scale(-1 1)" : ""}>
                {Object.entries(areas).map(([label, path]) => {
                  const age = zones.find((z) => z.label === label)?.age;
                  return (
                    <path
                      key={label}
                      d={path}
                      onClick={() => pick(label)}
                      style={{ cursor: "pointer" }}
                      fill={browse?"#a51d41":
                        age == null
                          ? "currentColor"
                          : age < 2
                            ? "#b21c46"
                            : age < 4
                              ? "#de8858"
                              : "#77879f"
                      }
                      opacity={browse?.78:
                        selected === label
                          ? 1
                          : selected?.length
                            ? 0.33
                            : age == null
                              ? 0.14
                              : 1
                      }
                      stroke={selected === label ? "currentColor" : "none"}
                      strokeWidth="1.5"
                    />
                  );
                })}
              </g>
            ))}
            <text
              x="60"
              y="247"
              fontSize="13"
              textAnchor="middle"
              fill="currentColor"
            >
              {i ? "Back" : "Front"}
            </text>
          </g>
        ))}
      </svg>
      {browse?<small>Tap a region or select a muscle below.</small>:<small>Red · 0–1 days　Amber · 2–3　Slate · 4+　Faint · no log</small>}
    </div>
  );
}
