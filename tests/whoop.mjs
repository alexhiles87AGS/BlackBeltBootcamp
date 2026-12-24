import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { seal, unseal, scores } from "../netlify/lib/whoop.mjs";
import handler from "../netlify/functions/whoop.mjs";
const key = randomBytes(32),
  value = { access: "test-only" },
  box = seal(key, "one", value);
assert.deepEqual(unseal(key, "one", box), value);
assert.throws(() => unseal(key, "two", box));
const r = scores([
  {
    records: [
      {
        score_state: "SCORED",
        sleep_id: "a",
        score: { recovery_score: 88, hrv_rmssd_milli: 65 },
      },
    ],
  },
  {
    records: [
      { id: "b", nap: true },
      {
        id: "a",
        score: {
          stage_summary: {
            total_light_sleep_time_milli: 60000,
            total_slow_wave_sleep_time_milli: 120000,
            total_rem_sleep_time_milli: 0,
          },
        },
      },
    ],
  },
  { records: [{ step_count: 0, score: { strain: 0 } }] },
  { records: [{ score: { strain: 8.2 } }] },
]);
assert.equal(r.recovery, 88);
assert.equal(r.minutes, 3);
assert.equal(r.strain, 0);
assert.equal(r.steps,0);
for(const x of [null,-2,12.5,8134]) assert.equal(scores([{records:[]},{records:[]},{records:[{step_count:x}]},{records:[]}]).steps,x===8134?x:undefined);
assert.equal(r.workouts[0].strain, 8.2);
const empty = scores(Array.from({ length: 4 }, () => ({ records: [] })));
assert.equal(empty.recovery, undefined);
assert.equal(empty.minutes, undefined);
assert.equal(
  (
    await handler(
      new Request("https://preview.invalid/.netlify/functions/whoop"),
    )
  ).status,
  503,
);
console.log(
  "PASS WHOOP score parsing, unavailable server and isolated credential round trip",
);
