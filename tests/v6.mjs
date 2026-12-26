import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { build } from "esbuild";
const json = (p) => JSON.parse(readFileSync(p, "utf8"));
const mod = await build({
  stdin: {
    contents: [
      "v6/search",
      "v6/load",
      "services/workoutText",
      "v6/meals",
      "v5/discovery",
      "v5/planner",
      "v5/inventory",
      "v5/privateLibrary",
      "release/model",
    ]
      .map((f) => 'export * from "./src/' + f + '"')
      .join("\n"),
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  platform: "node",
  format: "esm",
});
const x = await import(
  "data:text/javascript;base64," +
    Buffer.from(mod.outputFiles[0].contents).toString("base64")
);
const example = {id:"ea-test", name:"Test press", file:"v1/test.mp4",
  description:"Example", instructions:["Set up","Press"],tips:[],
  primary:"delts", secondary:["delts","triceps","triceps"], requires:["bench"],
  add:{tools:["bench"],target:"delts",category:"strength",body:"shoulders"}};
const parse = row => x.parseRelease({version:1,entries:[row]});
for (const bad of [{secondary:"abs"},{requires:[]},{requires:["unknown"]},{primary:1}])
  assert.throws(()=>parse({...example,...bad}));
const [demo] = x.overlay([],parse(example));
assert.deepEqual(demo.secondary_muscles,["triceps"]);
const accept = (e, options) => x.discover(e,{...x.defaults,...options},x.homeKit,new Map(),"",false);
assert.ok(accept(demo,{withDemo:true}));
assert.ok(!accept({...demo,video_url:null},{withDemo:true}));
assert.ok(!accept(demo,{similar:"delts",exclude:"ea-test"}));
assert.ok(accept({...demo,exercise_id:"another"},{similar:"delts",exclude:"ea-test"}));
assert.equal(x.search([{...demo,name:"Supinated row"}],"underhand row").rows.length,1);
const stock = x.homePlates;
assert.equal(
  Object.entries(stock).reduce((a, [w, n]) => a + w * n, 0),
  135,
);
assert.deepEqual(Object.values(x.emptyBars), ["20", "15", "8", "10", ""]);
assert.deepEqual(x.loadOptions(75, 20, stock).exact, [20, 5, 2.5]);
assert.deepEqual(x.loadOptions(73, 20, stock).nearest, [70, 75]);
assert.deepEqual(x.loadOptions(80, 15, stock).exact, [20, 10, 2.5]);
assert.deepEqual(x.loadOptions(43, 8, stock).exact, [15, 2.5]);
assert.deepEqual(x.loadOptions(10, 10, stock).exact, []);
assert.deepEqual(x.loadOptions(180, 20, stock).nearest, [155]);
assert.deepEqual(x.loadOptions(60, 20, { 20: 1 }).nearest, [20]);
assert.equal(x.loadOptions(60, 20, { 20: -1 }), null);
for (const bar of [20, 15, 8, 10])
  for (let n = 0; n <= 135; n += 5) {
    const sides = x.loadOptions(n + bar, bar, stock).exact;
    assert.equal(
      sides.reduce((s, p) => s + 2 * p, bar),
      n + bar,
    );
    for (const w of sides)
      assert.ok(stock[w] >= sides.filter((p) => p === w).length * 2);
  }
assert.equal(x.nominal.length, 16);
assert.equal(x.extendedPositions.length, 18);
assert.equal(x.extendedLoads("")[5], 31.5);
assert.equal(x.extendedLoads("")[17], 99.9);
assert.deepEqual(x.extendedLoads("").slice(0, 16), x.nominal);
assert.deepEqual(x.extendedLoads("3,5,7"), []);
assert.deepEqual(
  x.extendedLoads(x.extendedPositions.join(",")),
  x.extendedPositions,
);
const exported = x.workoutText({ date: "2026-12-26", title: "Test" }, [
  {
    exercise_name: "Cable row",
    sets: [{ set_number: 1, multiGymPin: 6, reps: "10", completed: true }],
  },
]);
assert.ok(
  exported.includes("Multi-gym position 6") && !exported.includes("6 kg"),
);

assert.equal(x.nominal[10], 60);
assert.equal(x.nominal.at(-1), 88.5);
assert.deepEqual(x.pinList("3, 5, 10.5\n19"), [3, 5, 10.5, 19]);
for (const q of ["", "0,1", "3,,7", "1,3,2", "1,1", "3,x"])
  assert.deepEqual(x.pinList(q), []);
const bundled = json("src/data/exercise_catalogue.json");
const rows = x.catalogue(bundled).filter((e) => !e.duplicateOf);
const hits = (q) => x.search(rows, q).rows;
assert.equal(hits("squat")[0].exercise_id, "0054");
assert.ok(hits("squat").length > 40);
assert.equal(hits("squatt")[0].exercise_id, "0054");
assert.equal(hits("DB RDL")[0].exercise_id, "0256");
assert.equal(x.questionTerms("show me all squat variations at home"), "squat");
assert.equal(
  x.inStyle({ name: "Plank pose sliding around the kettlebell" }, "Yoga"),
  false,
);
for (const style of x.styles.slice(1)) {
  const type = (e) => x.inStyle(e, style);
  const plan = x.candidates(
    "3 movements " + style + " no equipment",
    rows,
    x.homeKit,
    type,
  );
  assert.ok(plan.pool.length, style);
  assert.ok(
    plan.pool.every(
      (e) => type(e) && x.toolsFor(e).every((k) => k === "body weight"),
    ),
  );
}
const study = json("src/v6/study.json");
assert.equal(study.length, 112);
for (const i of [2, 5]) assert.equal(new Set(study.map((x) => x[i])).size, 112);
assert.ok(
  study.every(
    (x) => x.length === 7 && x.every(Boolean) && /^[\w-]{11}$/.test(x[5]),
  ),
);
assert.equal(x.foods.length, 2853);
assert.deepEqual(
  x.total([{ index: x.options("rice boiled")[0].i, g: "120" }]),
  [154.8, 3.6, 33.8, 1.4],
);
assert.equal(x.total([{ index: -1, g: "120" }]), null);
assert.equal(x.total([{ index: 0, g: "" }]), null);
if (process.env.V6_PACK && process.env.V6_BASE) {
  const base = x.catalogue(json(process.env.V6_BASE), bundled),
    entries = x.parseRelease(json(process.env.V6_PACK));
  const staged = x.overlay(base, entries),
    visible = staged.filter((e) => !e.duplicateOf);
  for (const e of entries)
    assert.equal(
      visible.find((v) => v.exercise_id === e.id)?.video_url,
      "private-demo:" + e.file,
      e.id,
    );
  for (const e of base)
    assert.equal(
      staged.find((v) => v.exercise_id === e.exercise_id)?.duplicateOf,
      e.duplicateOf,
    );
  for(const [from,to] of [["1142","0813"],["0570","0210"],["0996","0995"]]){
    assert.equal(staged.find(e=>e.exercise_id===from)?.duplicateOf,to);
    assert.ok(visible.find(e=>e.exercise_id===to)?.previousIds.includes(from));
  }
  const joined = visible.filter((e) => e.source_label === "Exercise Animatic");
  assert.equal(joined.length, entries.length);
  assert.equal(new Set(joined.map((e) => e.video_url)).size, joined.length);
  assert.equal(new Set(joined.map((e) => x.norm(e.name))).size, joined.length);
  assert.ok(
    joined.every((e) => e.description?.trim() && e.instructions?.length >= 2),
  );
  assert.ok(
    joined.filter((e) => e.setupReview).every((e) => !x.fits(e, x.homeKit)),
  );
  const kit = visible.filter((e) => x.fits(e, x.homeKit));
  assert.ok(kit.every(e => e.instructions?.length), "All home entries have written guidance");
  assert.equal(x.search(kit, "squat").rows[0].exercise_id, "0054");
  assert.equal(
    visible.filter((e) =>
      x.discover(
        e,
        { ...x.defaults, animatic: true },
        x.homeKit,
        new Map(),
        "",
        false,
      ),
    ).length,
    joined.length,
  );
  console.log(
    "Private overlay checked",
    entries.length,
    visible.length,
    "home",
    kit.length,
    "new home",
    kit.filter((e) => e.exercise_id.startsWith("ea-")).length,
    "squats",
    x.search(kit, "squat").rows.length,
  );
}
console.log(
  "PASS V6 bar loading, cable settings, exercise search, session filters, study cards and meal estimates",
);
// Even a pre-existing permissive storage policy must not expose the private bucket.
const { PGlite } = await import("@electric-sql/pglite");
const db = new PGlite();
try {
  await db.exec(`
  create role anon;
  create role authenticated;
  create schema auth;
  create schema storage;
  create table auth.users(id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.sub',true),'')::uuid$$;
  create table storage.objects(name text, bucket_id text);
  create table storage.buckets(id text, public boolean);
  alter table storage.objects enable row level security;
  grant usage on schema storage,auth to anon, authenticated;
  grant all on storage.objects to anon, authenticated;
  create policy beta_access on storage.objects for all to anon, authenticated using(true) with check(true);
  insert into storage.objects values ('v1/0042.mp4','exercise-library-private'),('v1/secret','exercise-library-private'),('demo.mp4','exercise-videos');
  insert into auth.users values ('11111111-1111-1111-1111-111111111111');`);
  const migration = readFileSync("supabase/migration_v6_media.sql", "utf8");
  await db.exec(migration);
  await db.exec(migration);
  await db.exec("insert into storage.objects values ('v1/catalogue61.json','exercise-library-private'),('v1/catalogue62.json','exercise-library-private')");
  const available = async () =>
    (await db.query("select count(*)::int as n from storage.objects")).rows[0]
      .n;
  await db.exec(
    "insert into public.exercise_media_members select id from auth.users; set role anon",
  );
  assert.equal(await available(), 1);
  await db.exec("reset role;set role authenticated");
  assert.equal(await available(), 1);
  await db.exec("set request.sub='11111111-1111-1111-1111-111111111111'");
  assert.equal(await available(), 3);
  await assert.rejects(
    db.exec(
      "insert into storage.objects values ('v1/0023.mp4','exercise-library-private')",
    ),
  );
  await db.exec(
    "delete from storage.objects where bucket_id='exercise-library-private'",
  );
  assert.equal(await available(), 3);
  console.log(
    "PASS V6 private media permissions for anonymous, non-member and member accounts",
  );
} finally {
  await db.close();
}
