// Scheduled production worker. APNs keys and DB credentials stay in Functions.
import { connect } from "node:http2";
import { sign } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
export const config = { schedule: "*/5 * * * *" };
const encode = (x) => Buffer.from(JSON.stringify(x)).toString("base64url");
function notify(client, token, row) {
  return new Promise((resolve) => {
    const stream = client.request({
      ":method": "POST",
      ":path": "/3/device/" + row.device,
      authorization: "bearer " + token,
      "apns-push-type": "alert",
      "apns-topic": "uk.bootcamp.athlete",
      "apns-collapse-id": row.id,
      "apns-expiration": "0",
    });
    stream.setTimeout(7000, () => stream.close());
    stream.on("response", (h) => resolve(h[":status"]));
    stream.on("error", () => resolve(0));
    stream.on("close", () => resolve(0));
    stream.resume();
    stream.end(
      JSON.stringify({
        aps: {
          alert: {
            title: "BlackBelt",
            body: "A workout has been assigned. Open Calendar and tap Sync.",
          },
          sound: "default",
        },
      }),
    );
  });
}
export default async function () {
  const {
    APNS_KEY_ID: kid,
    APNS_PRIVATE_KEY: key,
    APPLE_TEAM_ID: iss,
    SUPABASE_SERVICE_ROLE_KEY: role,
    SUPABASE_URL: url,
  } = process.env;
  if (
    process.env.ASSIGNMENT_ALERTS !== "enabled" ||
    !kid ||
    !key ||
    !iss ||
    !role ||
    !url
  )
    return;
  const header =
    encode({ alg: "ES256", kid }) +
    "." +
    encode({ iss, iat: Math.floor(Date.now() / 1000) });
  const token =
    header +
    "." +
    sign("sha256", Buffer.from(header), {
      key: key.replace(/\\n/g, "\n"),
      dsaEncoding: "ieee-p1363",
    }).toString("base64url");
  const db = createClient(url, role, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await db.rpc("bbb_claim_alerts");
  if (error) throw Error("Assignment queue unavailable");
  if (!data.length) return;
  const client = connect("https://api.push.apple.com");
  client.on("error", () => client.destroy());
  client.setTimeout(8000, () => client.destroy());
  try {
    await Promise.all(
      data.map(async (row) => {
        const status = await notify(client, token, row);
        if (status === 410)
          await db.from("bbb_devices").delete().eq("token", row.device);
        if (status === 200 || status === 410)
          await db
            .from("bbb_alerts")
            .delete()
            .eq("session_id", row.id)
            .eq("attempts", row.attempt);
        else console.warn("Assignment delivery failed", status);
      }),
    );
  } finally {
    client.destroy();
  }
}
