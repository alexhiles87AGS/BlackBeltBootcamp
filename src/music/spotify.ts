// Control an existing Spotify Connect device. No streaming, library or profile scopes.
const clientId = import.meta.env.VITE_SPOTIFY_CLIENT_ID as string | undefined;
const redirect = () => location.origin + "/spotify-callback.html";
const scope = "user-read-playback-state user-modify-playback-state";
const base64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
const random = () => base64url(crypto.getRandomValues(new Uint8Array(48)));
export type Command = "state" | "play" | "pause" | "previous" | "next";
export type Playing = {
  title: string;
  artist: string;
  playing: boolean;
  url?: string;
};
type Credentials = { access: string; refresh: string; expires: number };

async function exchange(fields: Record<string, string>): Promise<Credentials> {
  const res = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    body: new URLSearchParams({ client_id: clientId!, ...fields }),
    cache: "no-store",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok)
    throw Error("Spotify sign-in expired. Disconnect and reconnect.");
  const data = await res.json();
  if (!data.access_token || !data.expires_in)
    throw Error("Spotify did not return a session.");
  return {
    access: data.access_token,
    refresh: data.refresh_token || fields.refresh_token,
    expires: Date.now() + data.expires_in * 1000,
  };
}
export class SpotifyRemote {
  private token?: Credentials;
  private cancel?: () => void;
  private closed = false;
  disconnect() {
    this.closed = true;
    this.cancel?.();
    this.token = undefined;
  }
  async connect() {
    if (!clientId)
      throw Error("Spotify setup is pending. Use Control Centre for now.");
    if (!window.isSecureContext)
      throw Error("Open the secure version of Bootcamp to connect.");
    const popup = window.open("about:blank", "_blank", "width=500,height=700");
    if (!popup)
      throw Error(
        "Allow pop-ups or open Bootcamp in Safari to sign in to Spotify.",
      );
    const verifier = random(),
      state = random();
    try {
      const challenge = base64url(
        new Uint8Array(
          await crypto.subtle.digest(
            "SHA-256",
            new TextEncoder().encode(verifier),
          ),
        ),
      );
      if (this.closed) return;
      const code = await new Promise<string>((resolve, reject) => {
        function receive(event: MessageEvent) {
          if (
            event.origin !== location.origin ||
            event.source !== popup ||
            event.data?.type !== "bbb:spotify" ||
            event.data?.state !== state
          )
            return;
          if (typeof event.data.code === "string" && event.data.code)
            resolve(event.data.code);
          else reject(Error("Spotify authorisation cancelled."));
        }
        const start = Date.now();
        const timer = setInterval(() => {
          if (popup.closed || Date.now() - start > 180000)
            reject(Error("Spotify sign-in closed. Try again."));
        }, 800);
        this.cancel = () => {
          clearInterval(timer);
          window.removeEventListener("message", receive);
          reject(Error("Cancelled"));
        };
        window.addEventListener("message", receive);
        popup.location.replace(
          "https://accounts.spotify.com/authorize?" +
            new URLSearchParams({
              client_id: clientId,
              response_type: "code",
              code_challenge_method: "S256",
              code_challenge: challenge,
              redirect_uri: redirect(),
              scope,
              state,
              show_dialog: "true",
            }),
        );
      });
      const token = await exchange({
        grant_type: "authorization_code",
        code,
        redirect_uri: redirect(),
        code_verifier: verifier,
      });
      if (!this.closed) this.token = token;
    } finally {
      this.cancel?.();
      this.cancel = undefined;
      popup.close();
    }
  }
  async command(action: Command): Promise<Playing | null> {
    if (!this.token || this.closed)
      throw Error("Reconnect Spotify to continue.");
    if (this.token.expires < Date.now() + 30000) {
      const renewed = await exchange({
        grant_type: "refresh_token",
        refresh_token: this.token.refresh,
      });
      if (this.closed) return null;
      this.token = renewed;
    }
    const read = action === "state";
    const res = await fetch(
      "https://api.spotify.com/v1/me/player" + (read ? "" : "/" + action),
      {
        method: read
          ? "GET"
          : action === "previous" || action === "next"
            ? "POST"
            : "PUT",
        headers: { Authorization: "Bearer " + this.token.access },
        signal: AbortSignal.timeout(10000),
        cache: "no-store",
        referrerPolicy: "no-referrer",
      },
    );
    if (res.status === 401) throw Error("Reconnect Spotify to continue.");
    if (res.status === 403)
      throw Error("Check Spotify Premium, app access and device permissions.");
    if (res.status === 429)
      throw Error("Spotify is busy. Wait before refreshing.");
    if (res.status === 404 || (read && res.status === 204))
      throw Error("Start a track on your iPhone in Spotify, then tap Refresh.");
    if (!res.ok) throw Error("Spotify could not complete that command.");
    if (!read) return null;
    const { item, is_playing, device } = await res.json();
    if (device?.is_restricted)
      throw Error("Choose a controllable device in Spotify, then refresh.");
    const url = item?.external_urls?.spotify;
    return {
      title: item?.name || "Spotify",
      artist:
        item?.artists?.map((a: any) => a.name).join(", ") || device?.name || "",
      playing: !!is_playing,
      url:
        typeof url === "string" && url.startsWith("https://open.spotify.com/")
          ? url
          : "https://open.spotify.com/",
    };
  }
}
