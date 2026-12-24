// The developer token is a short-lived, origin-bound public MusicKit credential.
// No signing material or Apple user token is returned or stored in the browser bundle.
import { sign } from "node:crypto";
export default async function handler(req) {
  const origin =
    process.env.MUSIC_WEB_ORIGIN || "https://blackbeltbootcamp.netlify.app";
  const {
    APPLE_TEAM_ID: iss,
    APPLE_MUSIC_KEY_ID: kid,
    APPLE_MUSIC_PRIVATE_KEY: key,
  } = process.env;
  const response = (status, body = {}) =>
    Response.json(body, {
      status,
      headers: {
        "Cache-Control": "no-store",
        "Cross-Origin-Resource-Policy": "same-origin",
      },
    });
  if (req.method !== "POST" || req.headers.get("origin") !== origin)
    return response(403);
  if (!key || !kid || !iss) return response(503);
  try {
    const encode = (v) => Buffer.from(JSON.stringify(v)).toString("base64url");
    const iat = Math.floor(Date.now() / 1000);
    const input =
      encode({ alg: "ES256", kid }) +
      "." +
      encode({ iss, iat, exp: iat + 14400, origin: [origin] });
    const signature = sign("sha256", Buffer.from(input), {
      key: key.replace(/\\n/g, "\n"),
      dsaEncoding: "ieee-p1363",
    }).toString("base64url");
    return response(200, { token: input + "." + signature });
  } catch {
    return response(503);
  }
}
