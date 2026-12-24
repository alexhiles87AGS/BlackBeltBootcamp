import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Music2, Pause, Play, SkipBack, SkipForward, X } from "lucide-react";
import { storage, setStorage } from "../services/cache";
import { AppleRemote, nativeApple } from "./apple";
import { SpotifyRemote, type Playing, type Command } from "./spotify";
import "./music.css";

const Music = createContext<{ open: () => void; strip: ReactNode }>(null);
export function MusicButton({ label = false }) {
  const music = useContext(Music);
  return music ? (
    <button
      className={label ? "" : "iconButton"}
      aria-label="Workout music"
      onClick={music.open}
    >
      <Music2 />
      {label && " Music"}
    </button>
  ) : null;
}
export function MusicStrip() {
  return useContext(Music)?.strip ?? null;
}
type Service = "Apple Music" | "Spotify";
export function MusicProvider({ children }: { children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const remote = useRef<SpotifyRemote | AppleRemote>(null);
  const [service, select] = useState<Service>(() =>
    storage("musicService", "Apple Music"),
  );
  const [phase, setPhase] = useState<"off" | "ready" | "connected">("off");
  const [track, setTrack] = useState<Playing>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [playlist, setPlaylist] = useState("");
  const apple = service === "Apple Music";
  const web = apple && !nativeApple;
  const connected = phase === "connected";
  const open = () => dialog.current?.showModal();
  useEffect(
    () => () => {
      const r = remote.current;
      remote.current = null;
      r?.disconnect();
    },
    [],
  );
  function reset() {
    const r = remote.current;
    remote.current = null;
    r?.disconnect();
    setBusy(false);
    setError("");
    setTrack(null);
    setPlaylist("");
    setPhase("off");
  }
  async function act(cmd: Command | "connect" | "playlist") {
    if (busy) return;
    const r =
      remote.current ??
      (remote.current = apple ? new AppleRemote() : new SpotifyRemote());
    setBusy(true);
    setError("");
    try {
      if (cmd === "connect") {
        if (web && phase === "off" && r instanceof AppleRemote) {
          await r.prepare();
          if (remote.current === r) setPhase("ready");
          return;
        }
        await r.connect();
        if (remote.current !== r) return;
        setStorage("musicService", service);
        setPhase("connected");
      } else if (cmd !== "state") {
        if (cmd === "playlist" && r instanceof AppleRemote)
          await r.playlist(playlist);
        else if (cmd !== "playlist") await r.command(cmd);
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
      if (remote.current !== r) return;
      const now = await r.command("state");
      if (remote.current === r) setTrack(now);
    } catch (e) {
      if (remote.current === r) {
        setError(
          e instanceof Error &&
            /^(Spotify|Check Spotify|Allow|Start a track|Choose a controllable|Reconnect|Open the secure|Apple Music setup|Unable to load)/.test(
              e.message,
            )
            ? e.message
            : "Check your connection and music permissions, then try again.",
        );
        setTrack(null);
      }
    } finally {
      if (remote.current === r) setBusy(false);
    }
  }
  useEffect(() => {
    if (!connected) return;
    const refresh = () => {
      if (!document.hidden && !busy) void act("state");
    };
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, [connected, busy]);
  const controls = track && (
    <>
      <button
        aria-label="Previous track"
        disabled={busy}
        onClick={() => act("previous")}
      >
        <SkipBack />
      </button>
      <button
        aria-label={track.playing ? "Pause music" : "Resume music"}
        disabled={busy}
        onClick={() => act(track.playing ? "pause" : "play")}
      >
        {track.playing ? <Pause /> : <Play />}
      </button>
      <button
        aria-label="Next track"
        disabled={busy}
        onClick={() => act("next")}
      >
        <SkipForward />
      </button>
    </>
  );
  const strip = connected ? (
    <div className="bbbTunes">
      <button className="tuneName" onClick={open}>
        <small>{service}</small>
        <strong>
          {error ? "Check connection" : track?.title || "Music controls"}
        </strong>
      </button>
      {controls}
    </div>
  ) : null;
  return (
    <Music.Provider value={{ open, strip }}>
      {children}
      <dialog className="tuneDialog" ref={dialog} aria-label="Workout music">
        <header>
          <strong>Workout music</strong>
          <button
            aria-label="Close music"
            onClick={() => dialog.current.close()}
          >
            <X />
          </button>
        </header>
        {phase === "off" && !busy ? (
          <div className="tuneChoices">
            {(["Apple Music", "Spotify"] as Service[]).map((s) => (
              <button
                key={s}
                aria-pressed={s === service}
                onClick={() => {
                  reset();
                  select(s);
                }}
              >
                {s}
              </button>
            ))}
          </div>
        ) : (
          <strong>{service}</strong>
        )}
        <p>
          {web
            ? "Choose a playlist from your Apple Music library. For the queue already playing in Music, use Control Centre."
            : apple
              ? "Start a track in Music on this iPhone, then refresh."
              : "Start a track in Spotify Premium. Controls apply to your active Spotify device."}
        </p>
        {error && <p role="alert">{error}</p>}
        {connected ? (
          <>
            {track && (
              <>
                <div aria-live="polite">
                  {track.url ? (
                    <a href={track.url} target="_blank" rel="noreferrer">
                      {track.title} · {track.artist} ↗
                    </a>
                  ) : (
                    <strong>
                      {track.title} · {track.artist}
                    </strong>
                  )}
                </div>
                <div className="bbbTunes">{controls}</div>
              </>
            )}
            {web &&
              remote.current instanceof AppleRemote &&
              (remote.current.playlists.length ? (
                <>
                  <select
                    aria-label="Library playlist"
                    value={playlist}
                    onChange={(e) => setPlaylist(e.target.value)}
                  >
                    <option value="">Choose a library playlist</option>
                    {remote.current.playlists.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <button
                    disabled={!playlist || busy}
                    onClick={() => act("playlist")}
                  >
                    Play playlist
                  </button>
                </>
              ) : (
                <p>No library playlists found.</p>
              ))}
            <button disabled={busy} onClick={() => act("state")}>
              Refresh
            </button>
          </>
        ) : (
          <button disabled={busy} onClick={() => act("connect")}>
            {busy
              ? "Connecting…"
              : phase === "ready"
                ? "Authorise Apple Music"
                : "Connect " + service}
          </button>
        )}
        {(phase !== "off" || busy) && (
          <button onClick={reset}>{connected ? "Disconnect" : "Cancel"}</button>
        )}
      </dialog>
    </Music.Provider>
  );
}
