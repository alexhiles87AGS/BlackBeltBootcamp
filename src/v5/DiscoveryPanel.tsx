import { supabase } from "../supabaseClient";
import { mediaBucket, validFile } from "./privateLibrary";
import { useState, useMemo, useEffect } from "react";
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
  return e.thumbnail_url ? (
    <img
      src={e.thumbnail_url}
      loading="lazy"
      className="bbThumb"
      referrerPolicy="no-referrer"
      alt=""
      onError={(ev) => {
        ev.currentTarget.hidden = true;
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
      {e.source_label?.includes("synthetic") && (
        <div>AI-generated illustration · check form with a coach</div>
      )}
    </div>
  );
}
export function CoachingTips({e}: {e: Exercise}) {
  return e.coachingTips?.length ? <details><summary>Coaching cues</summary>
    <ul>{e.coachingTips.map((cue,i)=><li key={i}>{cue}</li>)}</ul>
  </details> : null;
}

function PrivateDemo({file,title}: {file:string;title:string}) {
  const [src,setSrc]=useState("");
  const [failed,fail]=useState(false);
  const [attempt,retry]=useState(0);
  useEffect(()=>{
    let active=true;
    if(!validFile(file) || !supabase){fail(true);return;}
    supabase.storage.from(mediaBucket).createSignedUrl(file,900)
      .then(({data,error})=>{
        if (!active) return;
        if(error || !data?.signedUrl)fail(true);else setSrc(data.signedUrl);
      }).catch(()=>{if(active)fail(true)});
    return ()=>{active=false};
  },[file,attempt]);
  if(failed)return <div role="status">Demo unavailable. <button onClick={()=>{
    setSrc("");fail(false);retry(x=>x+1);
  }}>Retry</button></div>;
  return src ? <video src={src} aria-label={title} controls muted playsInline loop
     preload="metadata" onError={()=>fail(true)} /> : <span role="status">Loading demo…</span>;
}
export function Demo({ url, title }: { url: string; title: string }) {
  const id = url.match(
    /^https:\/\/(?:www\.)?(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})(?:[?&#].*)?$/,
  )?.[1];
  const [error, fail] = useState(false);
  if (url.startsWith("private-demo:")) return <PrivateDemo key={url} file={url.slice(13)} title={title}/>;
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
