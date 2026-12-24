export type Command = "state" | "play" | "pause" | "previous" | "next";
export type Playing = {
  title: string;
  artist: string;
  playing: boolean;
  url?: string;
};
const bridge = (window as any).webkit?.messageHandlers?.bootcampMusic;
export const nativeApple = !!bridge;
let configured: any;
let expires = 0;
async function loadPlayer() {
  if (configured && Date.now() < expires) return configured;
  const res = await fetch("/.netlify/functions/music-token", {
    method: "POST",
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok || !res.headers.get("content-type")?.includes("application/json"))
    throw Error("Apple Music setup is pending. Use Control Centre for now.");
  const { token } = await res.json();
  if (!(window as any).MusicKit)
    await new Promise<void>((resolve, reject) => {
      const script = document.createElement("script");
      const timer = setTimeout(
        () => reject(Error("Apple Music took too long. Try again.")),
        15000,
      );
      function ready() {
        clearTimeout(timer);
        resolve();
      }
      document.addEventListener("musickitloaded", ready, { once: true });
      script.src = "https://js-cdn.music.apple.com/musickit/v3/musickit.js";
      script.onerror = () => {
        clearTimeout(timer);
        reject(Error("Unable to load Apple Music."));
      };
      document.head.appendChild(script);
    });
  const kit = (window as any).MusicKit;
  await kit.configure({
    developerToken: token,
    app: { name: "BlackBelt Bootcamp", build: "5" },
  });
  expires = Date.now() + 3.9 * 3600000;
  configured = kit.getInstance();
  return configured;
}
export class AppleRemote {
  private player: any;
  private closed = false;
  playlists: { id: string; name: string }[] = [];
  async prepare() {
    this.player = await loadPlayer();
  }
  async connect() {
    if (bridge) return bridge.postMessage("connect");
    const p = this.player;
    await p.authorize();
    if (this.closed) {
      await p.unauthorize();
      return;
    }
    const result = await p.api.music("/v1/me/library/playlists", {
      limit: 100,
    });
    this.playlists = result.data.data.map((item: any) => ({
      id: item.id,
      name: item.attributes.name,
    }));
  }
  disconnect() {
    this.closed = true;
    if (this.player?.isAuthorized) {
      Promise.resolve()
        .then(() => this.player.pause())
        .catch(() => {});
      Promise.resolve()
        .then(() => this.player.unauthorize())
        .catch(() => {});
    }
  }
  async playlist(id: string) {
    if (this.closed || !this.playlists.some((item) => item.id === id)) return;
    await this.player.setQueue({ playlist: id });
    if (!this.closed) await this.player.play();
  }
  async command(cmd: Command): Promise<Playing | null> {
    if (this.closed) return null;
    if (bridge) return bridge.postMessage(cmd);
    const p = this.player;
    if (cmd === "play") await p.play();
    if (cmd === "pause") await p.pause();
    if (cmd === "previous") await p.skipToPreviousItem();
    if (cmd === "next") await p.skipToNextItem();
    const attrs = p.isAuthorized && p.nowPlayingItem?.attributes;
    return attrs
      ? { title: attrs.name, artist: attrs.artistName, playing: p.isPlaying }
      : null;
  }
}
