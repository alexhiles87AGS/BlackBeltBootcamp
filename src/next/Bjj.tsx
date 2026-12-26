import React, { useState } from "react";
import { storage, setStorage } from "../services/cache";
export const lessons = [
  [
    "Escapes",
    "Timing a pin escape",
    "when-is-the-best-time-to-escape-a-pin",
    "What changes as the top player settles?",
  ],
  [
    "Escapes",
    "Recover from side control",
    "how-to-escape-side-control",
    "Where does the bottom player make space?",
  ],
  [
    "Escapes",
    "Cross-side escape",
    "how-to-escape-cross-side-mount",
    "Compare the starting frames with the other side control lesson.",
  ],
  [
    "Guard",
    "Butterfly sweep",
    "the-easiest-butterfly-guard-sweep",
    "Which way is the partner’s weight moving?",
  ],
  [
    "Guard",
    "Seated guard sweep",
    "the-seated-guard-and-the-idiot-sweep",
    "What makes the standing partner lose balance?",
  ],
  [
    "Guard",
    "Return to standing",
    "getting-back-to-feet-bjj",
    "When does the player choose to stand?",
  ],
  ["Reflection","Review a round","journal-round","Recall the first exchange. What position did you want and what changed your plan? Write one adjustment for your next coached round."],
  ["Reflection","Recognise transitions","journal-transition","Sketch the positions you moved through. Mark where you lost control and ask your coach which cue you missed."],
  ["Reflection","Compare two attempts","journal-attempt","Choose a technique you practised twice. Describe what your partner did differently and which response you want to rehearse."],
  ["Reflection","Prepare for class","journal-prepare","Read your last two journal entries. Find one recurring problem and turn it into a specific question for your coach."],
];
export function Bjj() {
  const [filter, pick] = useState("All");
  const [seen, set] = useState(() => storage<string[]>("bjjReviewed", []));
  return (
    <div className="five">
      <section className="tile5">
        <h3>BJJ study room</h3>
        <p>
          {seen.length} of {lessons.length} reviewed
        </p>
        <progress value={seen.length} max={lessons.length} />
        <p>
          Watch a lesson, then bring the question to class. Practise with your
          coach on the mats.
        </p>
        <select
          aria-label="Study topic"
          value={filter}
          onChange={(e) => pick(e.target.value)}
        >
          {["All", "Escapes", "Guard", "Reflection", "To review"].map((f) => (
            <option key={f}>{f}</option>
          ))}
        </select>
      </section>
      {lessons
        .filter(
          ([topic, , id]) =>
            filter === "All" ||
            topic === filter ||
            (filter === "To review" && !seen.includes(id)),
        )
        .map(([topic, title, id, question]) => (
          <details key={id} className="tile5">
            <summary>
              {seen.includes(id) ? "✓ " : ""}
              {title}
            </summary>
            <small>{topic} · {topic==='Reflection'?'BlackBelt':'Grapplearts'}</small>
            <p>{question}</p>
            {topic!=="Reflection"&&<a
              href={"https://www.grapplearts.com/" + id + "/"}
              target="_blank"
              rel="noreferrer"
            >
              Open lesson ↗
            </a>}
            <button
              aria-pressed={seen.includes(id)}
              onClick={() => {
                const next = seen.includes(id)
                  ? seen.filter((x) => x !== id)
                  : [...seen, id];
                set(next);
                setStorage("bjjReviewed", next);
                window.dispatchEvent(new CustomEvent("reviews56",{detail:next}));
              }}
            >
              {seen.includes(id) ? "Review again" : "Mark reviewed"}
            </button>
          </details>
        ))}
    </div>
  );
}
