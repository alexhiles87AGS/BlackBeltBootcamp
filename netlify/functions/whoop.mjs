// Netlify Functions, production context only. All account IDs come from Auth.
import { createClient } from "@supabase/supabase-js";
import { randomBytes, randomUUID } from "node:crypto";
import { seal, unseal, digest, scores } from "../lib/whoop.mjs";
const host = "https://api.prod.whoop.com";
const origin = "https://blackbeltbootcamp.netlify.app";
const callback = origin + "/.netlify/functions/whoop";
const headers = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
};
const json = (body, status = 200) => Response.json(body, { status, headers });
const plain = (text) =>
  new Response(text, {
    headers: { ...headers, "Content-Type": "text/plain; charset=utf-8" },
  });
const now = () => new Date().toISOString();
async function row(q) {
  const { data, error } = await q;
  if (error) throw Error("storage");
  return data;
}
async function remote(url, init) {
  const r = await fetch(host + url, {
    ...init,
    redirect: "error",
    signal: AbortSignal.timeout(6000),
  });
  if (!r.ok) throw Error("WHOOP");
  return r;
}
export default async function handler(req) {
  const {
    WHOOP_CLIENT_ID: client_id,
    WHOOP_CLIENT_SECRET: client_secret,
    WHOOP_TOKEN_KEY,
    SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY,
  } = process.env;
  const url = new URL(req.url),
    key = Buffer.from(WHOOP_TOKEN_KEY || "", "base64");
  if (
    url.origin !== origin ||
    !client_id ||
    !client_secret ||
    key.length !== 32 ||
    !SUPABASE_URL ||
    !SUPABASE_SERVICE_ROLE_KEY
  )
    return json(
      {
        error:
          "WHOOP account sync needs server setup. Live Bluetooth works separately.",
      },
      503,
    );
  const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const pending = () => db.from("bbb_whoop_pending"),
    links = () => db.from("bbb_whoop_links");
  async function token(fields) {
    const r = await remote("/oauth/oauth2/token", {
      method: "POST",
      body: new URLSearchParams({ client_id, client_secret, ...fields }),
    });
    const data = await r.json();
    if (!data.refresh_token || !data.access_token || !(data.expires_in > 0))
      throw Error("invalid grant");
    return {
      access: data.access_token,
      refresh: data.refresh_token,
      expires: Date.now() + 1000 * data.expires_in,
    };
  }
  try {
    if (req.method === "GET") {
      const nonce = url.searchParams.get("state"),
        code = url.searchParams.get("code");
      const fail = () =>
        plain(
          "Link expired or cancelled. Return to BlackBelt and start again.",
        );
      if (!nonce || !code || nonce.length !== 8 || code.length > 2048)
        return fail();
      const state = digest(nonce);
      const request = await row(
        pending()
          .select("owner")
          .eq("nonce", state)
          .gt("expires", now())
          .is("challenge", null)
          .maybeSingle(),
      );
      if (!request) return fail();
      // Finish in the original authenticated app. A copied URL alone cannot link accounts.
      const pin = randomBytes(6).toString("hex");
      const updated = await row(
        pending()
          .update({
            challenge: digest(pin),
            code_box: seal(key, "code:" + request.owner, code),
          })
          .eq("nonce", state)
          .is("challenge", null)
          .select("owner")
          .maybeSingle(),
      );
      if (!updated) return fail();
      return plain(
        "Return to BlackBelt → Profile → Connected devices. Enter this one-time code now: " +
          pin +
          "\n\nOnly enter it in the account that started this link. Do not share it.",
      );
    }
    if (req.method !== "POST" || req.headers.get("origin") !== origin)
      return json({}, 403);
    const bearer = req.headers
      .get("authorization")
      ?.match(/^Bearer (\S+)$/)?.[1];
    if (!bearer) return json({}, 401);
    const {
      data: { user },
      error,
    } = await db.auth.getUser(bearer);
    if (error || !user) return json({}, 401);
    const owner = user.id,
      { action, pin } = await req.json();
    const existing = await row(
      links().select("owner").eq("owner", owner).maybeSingle(),
    );
    if (action === "status") return json({ linked: !!existing });
    if (action === "start" && !existing) {
      const state = randomBytes(6).toString("base64url");
      await row(pending().delete().lt("expires", now()));
      await row(
        pending().upsert({
          owner,
          nonce: digest(state),
          expires: new Date(Date.now() + 600000).toISOString(),
          challenge: null,
          code_box: null,
        }),
      );
      const params = new URLSearchParams({
        client_id,
        state,
        response_type: "code",
        redirect_uri: callback,
        scope: "offline read:cycles read:recovery read:sleep read:workout",
      });
      return json({ url: host + "/oauth/oauth2/auth?" + params });
    }
    if (
      action === "finish" &&
      !existing &&
      typeof pin === "string" &&
      /^[a-f0-9]{12}$/.test(pin)
    ) {
      const request = await row(
        pending()
          .delete()
          .eq("owner", owner)
          .eq("challenge", digest(pin))
          .gt("expires", now())
          .select("code_box")
          .maybeSingle(),
      );
      if (!request)
        return json(
          { error: "Invalid or expired code. Restart the connection." },
          400,
        );
      const grant = await token({
        grant_type: "authorization_code",
        code: unseal(key, "code:" + owner, request.code_box),
        redirect_uri: callback,
      });
      await row(links().insert({ owner, token_box: seal(key, owner, grant) }));
      return json({ linked: true });
    }
    if (action === "disconnect" && !existing) return json({ linked: false });
    if (!existing || !["sync", "disconnect"].includes(action))
      return json({ error: "Connect WHOOP in Profile first." }, 400);
    const revision = randomUUID();
    const link = await row(
      links()
        .update({
          revision,
          lease_until: new Date(Date.now() + 30000).toISOString(),
        })
        .eq("owner", owner)
        .lt("lease_until", now())
        .select("token_box")
        .maybeSingle(),
    );
    if (!link)
      return json({ error: "Sync already in progress. Retry shortly." }, 409);
    const locked = (q) => q.eq("owner", owner).eq("revision", revision);
    try {
      let grant = unseal(key, owner, link.token_box);
      if (grant.expires < Date.now() + 90000) {
        grant = await token({
          grant_type: "refresh_token",
          refresh_token: grant.refresh,
          scope: "offline",
        });
        await row(
          locked(links().update({ token_box: seal(key, owner, grant) }))
            .select("owner")
            .single(),
        );
      }
      const api = (path, method = "GET") =>
        remote("/developer/v2/" + path, {
          method,
          headers: { Authorization: "Bearer " + grant.access },
        });
      if (action === "disconnect") {
        await api("user/access", "DELETE");
        return json({ linked: false });
      }
      const results = await Promise.all(
        ["recovery", "activity/sleep", "cycle", "activity/workout"].map(
          async (path) => (await api(path + "?limit=10")).json(),
        ),
      );
      return json({ linked: true, scores: scores(results) });
    } catch (err) {
      if (action === "disconnect")
        return json({ linked: false, revocationPending: true });
      throw err;
    } finally {
      if (action === "disconnect") await row(locked(links().delete()));
      else await row(locked(links().update({ lease_until: now() })));
    }
  } catch {
    return req.method === "GET"
      ? plain("Could not connect. Please restart in BlackBelt.")
      : json(
          {
            error:
              "WHOOP request failed. Check your connection and authorisation.",
          },
          502,
        );
  }
}
