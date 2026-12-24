import { createClient } from "npm:@supabase/supabase-js@2";
const windows = new Map<string, number[]>();
Deno.serve(async (req) => {
  const allowed =
    Deno.env.get("APP_ORIGIN") || "https://blackbeltbootcamp.netlify.app";
  const headers = {
    "Access-Control-Allow-Origin": allowed,
    "Access-Control-Allow-Headers":
      "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Cache-Control": "no-store",
  };
  const reply = (status: number, result: unknown = null) =>
    Response.json({ result }, { status, headers });
  if (req.method === "OPTIONS") return new Response(null, { headers });
  if (req.method !== "POST" || req.headers.get("origin") !== allowed)
    return reply(403);
  try {
    const auth = req.headers.get("Authorization") || "";
    const client = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: auth } } },
    );
    const {
      data: { user },
    } = await client.auth.getUser(auth.replace(/^Bearer /, ""));
    if (!user) return reply(401);
    const { data: p } = await client
      .from("user_profiles")
      .select("role")
      .eq("auth_user_id", user.id)
      .single();
    if (!p) return reply(403);
    const key = Deno.env.get("OPENAI_API_KEY");

    const hits = (windows.get(user.id) || []).filter(
      (n) => Date.now() - n < 60000,
    );
    if (hits.length >= 5) return reply(429);
    windows.set(user.id, [...hits, Date.now()]);
    const raw = await req.text();
    if (raw.length > 1500000) return reply(413);
    const { mode, prompt, image, items, days } = JSON.parse(raw);
    if (mode === "rank") {
      if (
        typeof prompt !== "string" ||
        !prompt.trim() ||
        prompt.length > 500 ||
        !Array.isArray(items) ||
        !items.length ||
        items.length > 16 ||
        items.some((x) => typeof x !== "string" || x.length > 200)
      )
        return reply(400);
      const model = new Supabase.ai.Session("gte-small");
      const embed = async (text: string) =>
        Array.from(
          (await model.run(text, {
            mean_pool: true,
            normalize: true,
          })) as number[],
        );
      const query = await embed(prompt);
      const scores = [];
      for (const [index, name] of items.entries()) {
        const vector = await embed(name);
        const score = vector.reduce((sum, v, i) => sum + v * query[i], 0);
        scores.push({ index, score: score - index * 0.009 });
      }
      return reply(
        200,
        scores.sort((a, b) => b.score - a.score).map((x) => x.index),
      );
    }
    if (!key) return reply(503);
    const plan = mode === "plan";
    if (plan && !["coach", "admin"].includes(p.role)) return reply(403);
    if (
      plan &&
      (!Array.isArray(days) ||
        !days.length ||
        days.length > 7 ||
        days.some((d: string) => typeof d !== "string" || d.length > 10) ||
        !Array.isArray(items) ||
        !items.length ||
        items.length > 90 ||
        items.some((x) => typeof x !== "string" || x.length > 200) ||
        typeof prompt !== "string" ||
        prompt.length > 500)
    )
      return reply(400);
    if (
      !plan &&
      (mode !== "food" ||
        typeof image !== "string" ||
        !/^data:image\/jpeg;base64,[a-z0-9+/=]+$/i.test(image))
    )
      return reply(400);
    const input = plan
      ? JSON.stringify({ brief: prompt, days, exercises: items })
      : [
          {
            role: "user",
            content: [{ type: "input_image", image_url: image }],
          },
        ];
    const result = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: Deno.env.get("OPENAI_MODEL") || "gpt-4.1-mini",
        store: false,
        input,
        max_output_tokens: 200,
        instructions: plan
          ? "Select up to six relevant exercises per training day in supplied order for coach review. Return only a JSON array containing one array of zero-based exercise indexes for each supplied day. No weights or prescriptions."
          : "Return only a JSON array of visible food names. No estimates, advice or information about people. Empty array if uncertain.",
      }),
    });
    if (!result.ok) return reply(502);
    const arr = JSON.parse(
      (await result.json()).output.find((x: any) => x.type === "message")
        .content[0].text,
    );
    if (!Array.isArray(arr)) return reply(502);
    if (plan)
      return reply(
        200,
        arr
          .slice(0, days.length)
          .map((row) =>
            row
              .filter(
                (x: number) =>
                  Number.isInteger(x) && x >= 0 && x < items.length,
              )
              .slice(0, 6),
          ),
      );
    return reply(
      200,
      arr.filter((x) => typeof x === "string" && x.length < 70).slice(0, 6),
    );
  } catch {
    return reply(400);
  }
});
