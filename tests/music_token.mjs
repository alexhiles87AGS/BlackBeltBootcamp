import assert from "node:assert/strict";
import { generateKeyPairSync, verify } from "node:crypto";
import handler from "../netlify/functions/music-token.mjs";
const origin = "https://example.test";
process.env.MUSIC_WEB_ORIGIN = origin;
delete process.env.APPLE_MUSIC_PRIVATE_KEY;
const request = (source = origin) =>
  handler(
    new Request(origin + "/token", {
      method: "POST",
      headers: { origin: source },
    }),
  );
assert.equal((await request()).status, 503);
const { publicKey, privateKey } = generateKeyPairSync("ec", {
  namedCurve: "P-256",
});
process.env.APPLE_MUSIC_PRIVATE_KEY = privateKey
  .export({ type: "pkcs8", format: "pem" })
  .replaceAll("\n", "\\n");
process.env.APPLE_MUSIC_KEY_ID = "TEST";
process.env.APPLE_TEAM_ID = "SAMPLE";
assert.equal((await request("https://other.test")).status, 403);
const response = await request();
assert.equal(response.headers.get("cache-control"), "no-store");
const { token } = await response.json();
const [header, payload, sig] = token.split(".");
const claims = JSON.parse(Buffer.from(payload, "base64url"));
assert.deepEqual(claims.origin, [origin]);
assert.equal(claims.exp - claims.iat, 14400);
assert(
  verify(
    "sha256",
    Buffer.from(header + "." + payload),
    { key: publicKey, dsaEncoding: "ieee-p1363" },
    Buffer.from(sig, "base64url"),
  ),
);
console.log("PASS Apple developer token with ephemeral test key");
