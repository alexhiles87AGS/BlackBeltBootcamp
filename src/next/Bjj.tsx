import { todayISO } from "../services/domain";
import React, { useState } from "react";
import { storage, setStorage } from "../services/cache";
import study from "../v6/study.json";
import { useStore } from "../release/Store";
import { PlayCircle } from "lucide-react";
export const lessons = [
  ...study,
  [
    "Reflection",
    "Review a round",
    "journal-round",
    "Recall the first exchange. What position did you want and what changed your plan? Write one adjustment for your next coached round.",
  ],
  [
    "Reflection",
    "Recognise transitions",
    "journal-transition",
    "Sketch the positions you moved through. Mark where you lost control and ask your coach which cue you missed.",
  ],
  [
    "Reflection",
    "Compare two attempts",
    "journal-attempt",
    "Choose a technique you practised twice. Describe what your partner did differently and which response you want to rehearse.",
  ],
  [
    "Reflection",
    "Prepare for class",
    "journal-prepare",
    "Read your last two journal entries. Find one recurring problem and turn it into a specific question for your coach.",
  ],
];
export function Bjj() {
  const { mine, self, save } = useStore();
  const [filter, pick] = useState("All"),
    [query, search] = useState("");
  const [local, mark] = useState(() => storage<string[]>("bjjReviewed", []));
  const seen: string[] =
    mine.find((x) => x.id === "review")?.payload.ids || local;
  const [custom, add] = useState<string[][]>(() => storage("myStudy6", []));
  const all = [...custom, ...lessons],
    reviewed = all.filter((x) => seen.includes(x[2])).length;
  const list = all.filter(
    ([topic, title, id, , , video, author]) =>
      (filter === "All" ||
        filter === topic ||
        (filter === "To review" && !seen.includes(id))) &&
      [title, topic, author]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const get = (k: string) => String(form.get(k) || "").trim();
    if (!get("title") || !get("text")) return;
    const video = get("video").match(
      /^https:\/\/(?:youtu\.be\/|(?:www\.)?youtube\.com\/(?:watch\?v=|shorts\/))([\w-]{11})(?:[?&#].*)?$/,
    )?.[1];
    if (get("video") && !video) {
      alert("Enter a direct YouTube link or leave it blank.");
      return;
    }
    const rows = [
      [
        "My class",
        get("title"),
        "class-" + crypto.randomUUID(),
        get("question"),
        get("text"),
        video || "",
        get("source") || "Class notes",
      ],
      ...custom,
    ];
    setStorage("myStudy6", rows);
    add(rows);
    pick("My class");
    search("");
    e.currentTarget.reset();
    e.currentTarget.closest("details").open = false;
  }
  return (
    <div className="five v6">
      <div className="hero6">
        Study room
        <strong>
          {reviewed} of {all.length}
        </strong>
        <progress value={reviewed} max={all.length} />
        <small>
          Reviewed · Study with your coach before practising. Tap early and stop
          when your partner taps.
        </small>
      </div>
      <input
        type="search"
        value={query}
        placeholder="Find a technique or instructor"
        aria-label="Search lessons"
        onChange={(e) => search(e.target.value)}
      />
      <select
        aria-label="Study topic"
        value={filter}
        onChange={(e) => pick(e.target.value)}
      >
        {["All", "To review", ...new Set(all.map((l) => l[0]))].map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
      <details>
        <summary>+ Add a class lesson</summary>
        <form onSubmit={create}>
          <small>
            Private to your account on this device. Use the journal for shared
            notes.
          </small>
          <label>
            Technique
            <input name="title" required maxLength={90} />
          </label>
          <label>
            Source or instructor
            <input name="source" maxLength={100} />
          </label>
          <label>
            Lesson notes
            <textarea required name="text" maxLength={1500} />
          </label>
          <label>
            Question for class
            <input name="question" maxLength={240} />
          </label>
          <label>
            YouTube link (optional)
            <input type="url" name="video" />
          </label>
          <button>Save lesson</button>
        </form>
      </details>
      <small>
        {list.length} matching · Original BlackBelt study notes with linked
        instruction
      </small>
      {list.map(([topic, title, id, question, body, video, author]) => (
        <details key={id} className="lesson6">
          <summary>
            <small>
              {topic} {seen.includes(id) ? " · Reviewed ✓" : ""}
            </small>
            {title}
          </summary>
          {body && <p>{body}</p>}
          {video && (
            <a
              className="watch6"
              target="_blank"
              rel="noopener noreferrer"
              href={"https://www.youtube.com/watch?v=" + video}
            >
              <PlayCircle /> Watch video instruction
            </a>
          )}
          <small>
            {video ? "Video via " : ""}
            {author || "BlackBelt Bootcamp"}
          </small>
          {video && !id.startsWith("video-") && !id.startsWith("class-") && (
            <a
              target="_blank"
              rel="noopener noreferrer"
              href={"https://www.grapplearts.com/" + id + "/"}
            >
              Related reading · Grapplearts ↗
            </a>
          )}
          <div className="panel6">
            <b>Bring to class</b>
            <p>{question}</p>
          </div>
          <button
            onClick={() => {
              const ids = seen.includes(id)
                ? seen.filter((x) => x !== id)
                : [...seen, id];
              mark(ids);
              setStorage("bjjReviewed", ids);
              window.dispatchEvent(
                new CustomEvent("reviews56", { detail: ids }),
              );
            }}
          >
            {seen.includes(id) ? "Review again" : "Mark reviewed"}
          </button>
          {topic !== "My class" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const f = e.currentTarget;
                const notes = String(new FormData(f).get("notes")).trim();
                if (!notes || !self) return;
                save({
                  id: crypto.randomUUID(),
                  kind: "journal",
                  athlete: self,
                  payload: {
                    Techniques: title,
                    lesson: id,
                    Revisit: notes,
                    date: todayISO(),
                  },
                });
                f.reset();
                window.dispatchEvent(
                  new CustomEvent("bbb-notice", {
                    detail: "Added to your journal",
                  }),
                );
              }}
            >
              <label>
                Question for your coach
                <textarea name="notes" maxLength={500} required />
              </label>
              <button disabled={!self}>Save to shared journal</button>
            </form>
          )}
        </details>
      ))}
    </div>
  );
}
