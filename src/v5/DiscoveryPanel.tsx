import { supabase, buildVideoUrl } from "../supabaseClient";
import { mediaBucket, validFile } from "./privateLibrary";
import { useRef, useState, useMemo, useEffect } from "react";
import { Dumbbell, PlayCircle } from "lucide-react";
import type { Exercise, WorkoutLog } from "../types";
import { groups, toolsFor, label } from "./inventory";
import { defaults, discover, lastPerformed, objectives } from "./discovery";
import { todayISO, iso, addDays } from "../services/domain";
import { kit } from "./Gym";
import "./discovery.css";
export function useDiscovery(logs: WorkoutLog[], home = false) {
  const [filters, set] = useState(defaults);
  const dates = useMemo(() => lastPerformed(logs), [logs]);
  const cutoff = iso(addDays(todayISO(), -21)),
    gear = kit();
  return {
    filters,
    set,
    gear,
    accept: (e: Exercise) => discover(e, filters, gear, dates, cutoff, home),
  };
}
export function DiscoveryPanel({
  state,
}: {
  state: ReturnType<typeof useDiscovery>;
}) {
  const { filters: f, set, gear } = state;
  const active = Object.values(f).filter(Boolean).length;
  return (
    <div className="discoverBB">
      <div className="findBB">
        <select
          aria-label="Station or attachment"
          value={f.station}
          onChange={(e) => set({ ...f, station: e.target.value })}
        >
          <option value="">My equipment</option>
          {Object.entries(groups).map(([group, items]) => (
            <optgroup key={group} label={group}>
              {Object.keys(items)
                .filter((k) => gear.includes(k))
                .map((k) => (
                  <option key={k} value={k}>
                    {label(k)}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
        <select
          aria-label="Training goal"
          value={f.goal}
          onChange={(e) => set({ ...f, goal: e.target.value })}
        >
          <option value="">Training goal</option>
          {["Combat Performance", ...objectives].map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
      </div>
      <div className="findBB">
        <select
          aria-label="Training history"
          value={f.recency}
          onChange={(e) => set({ ...f, recency: e.target.value })}
        >
          <option value="">All history</option>
          <option value="never">Never logged</option>
          <option value="recent">Not in last 3 weeks</option>
        </select>
        <button
          aria-pressed={f.checked}
          onClick={() => set({ ...f, checked: !f.checked })}
        >
          {f.checked ? "✓ " : ""}Kit matched
        </button>
      </div>
      <button aria-pressed={f.withDemo} onClick={()=>set({...f,withDemo:!f.withDemo})}>
        {f.withDemo?"✓ ":""}With a demo
      </button>
      <button aria-pressed={f.animatic} onClick={()=>set({...f,animatic:!f.animatic})}>
        {f.animatic?"✓ ":""}Exercise Animatic only
      </button>
      {f.checked && (
        <small>
          Listed requirements match My gym. Check your machine setup before use.
        </small>
      )}
      {(f.station || f.goal) && (
        <small>
          {[f.station ? label(f.station) : "", f.goal]
            .filter(Boolean)
            .join(" · ")}
        </small>
      )}
      {active > 0 && (
        <button onClick={() => set(defaults)}>
          {f.similar ? "Similar · " + f.similar + " · " : ""}Reset discovery
        </button>
      )}
    </div>
  );
}
export function Thumb({ e }: { e: Exercise }) {
  return <Poster key={e.exercise_id + (e.video_url || "")} e={e} />;
}
function Poster({ e }: { e: Exercise }) {
  const box = useRef<HTMLSpanElement>(null);
  const [src, set] = useState(e.thumbnail_url || "");
  const [failed, fail] = useState(false);
  useEffect(() => {
    const file = e.video_url?.replace(/^private-demo:/, "");
    if (src || !box.current || !file || !validFile(file) || !supabase) return;
    let active = true;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((x) => x.isIntersecting)) return;
      observer.disconnect();
      supabase.storage
        .from(mediaBucket)
        .createSignedUrl(file.replace(/\.mp4$/, ".jpg"), 900)
        .then(({ data }) => {
          if (active && data?.signedUrl) set(data.signedUrl);
        })
        .catch(() => {});
    });
    observer.observe(box.current);
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [e, src]);
  if (!failed && !src && e.video_url?.startsWith("private-demo:"))
    return (
      <span ref={box}>
        <PlayCircle />
      </span>
    );
  const url = e.video_url || buildVideoUrl(e.video_path);
  if (
    !failed &&
    !src &&
    url?.match(
      /^(https:\/\/[^/]+\/storage\/v1\/object\/public\/exercise-videos\/|\/demos\/).*\.mp4$/i,
    )
  )
    return <Frame url={url} />;
  return src && !failed ? (
    <img
      src={src}
      loading="lazy"
      className="bbThumb"
      referrerPolicy="no-referrer"
      alt=""
      onError={(ev) => {
        fail(true);
      }}
    />
  ) : e.video_url || e.video_path ? (
    <PlayCircle aria-label="Demo available" />
  ) : (
    <Dumbbell />
  );
}
export function KitNote({ e }: { e: Exercise }) {
  return (
    <div className="kitNote">
      {toolsFor(e).map(label).join(" · ")}
      {e.source_label==="Exercise Animatic"&&<div>Exercise Animatic</div>}
      {e.setupReview&&<div>Outside the home filter · {e.setupReview}</div>}
      {e.source_label?.includes("synthetic") && (
        <div>AI-generated illustration · check form with a coach</div>
      )}
    </div>
  );
}
export function CoachingTips({ e }: { e: Exercise }) {
  return e.coachingTips?.length ? (
    <details>
      <summary>Coaching cues</summary>
      <ul>
        {e.coachingTips.map((cue, i) => (
          <li key={i}>{cue}</li>
        ))}
      </ul>
    </details>
  ) : null;
}

function PrivateDemo({ file, title }: { file: string; title: string }) {
  const [src, setSrc] = useState("");
  const [failed, fail] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    if (!validFile(file) || !supabase) {
      fail(true);
      return;
    }
    supabase.storage
      .from(mediaBucket)
      .createSignedUrl(file, 900)
      .then(({ data, error }) => {
        if (!active) return;
        if (error || !data?.signedUrl) fail(true);
        else setSrc(data.signedUrl);
      })
      .catch(() => {
        if (active) fail(true);
      });
    return () => {
      active = false;
    };
  }, [file, attempt]);
  if (failed)
    return (
      <div role="status">
        Demo unavailable.{" "}
        <button
          onClick={() => {
            setSrc("");
            fail(false);
            retry((x) => x + 1);
          }}
        >
          Retry
        </button>
      </div>
    );
  return src ? (
    <video
      src={src}
      aria-label={title}
      controls
      muted
      playsInline
      loop
      preload="metadata"
      onError={() => fail(true)}
    />
  ) : (
    <span role="status">Loading demo…</span>
  );
}
export function Demo({ url, title }: { url: string; title: string }) {
  const id = url.match(
    /^https:\/\/(?:www\.)?(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})(?:[?&#].*)?$/,
  )?.[1];
  const [error, fail] = useState(false);
  if (url.startsWith("private-demo:"))
    return <PrivateDemo key={url} file={url.slice(13)} title={title} />;
  if (id)
    return (
      <div className="linkedDemo">
        <iframe
          title={title + " demonstration"}
          src={"https://www.youtube-nocookie.com/embed/" + id}
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
        <a
          href={"https://www.youtube.com/watch?v=" + id}
          target="_blank"
          rel="noopener noreferrer"
        >
          Open on YouTube ↗
        </a>
      </div>
    );
  return error ? (
    <p role="status">Demo unavailable. Check the exercise instructions.</p>
  ) : (
    <video
      src={url}
      controls
      playsInline
      preload="metadata"
      loop={url.startsWith("/demos/")}
      onError={() => fail(true)}
    />
  );
}

function Frame({ url }: { url: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [seen, set] = useState(false),
    [fail, error] = useState(false);
  useEffect(() => {
    const watch = new IntersectionObserver(
      ([entry]) => set(entry.isIntersecting),
      { rootMargin: "80px" },
    );
    watch.observe(ref.current!);
    return () => watch.disconnect();
  }, []);
  return (
    <span ref={ref} className="frame6">
      {seen && !fail ? (
        <video
          aria-hidden="true"
          src={url + "#t=0.25"}
          onError={() => error(true)}
          preload="metadata"
          muted
          playsInline
        />
      ) : (
        <PlayCircle />
      )}
    </span>
  );
}
