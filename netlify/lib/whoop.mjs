import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  createHash,
} from "node:crypto";
export const digest = (s) => createHash("sha256").update(s).digest("hex");
export function seal(key, id, value) {
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(id));
  const data = Buffer.concat([
    cipher.update(JSON.stringify(value), "utf8"),
    cipher.final(),
  ]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64");
}
export function unseal(key, id, box) {
  const data = Buffer.from(box, "base64"),
    cipher = createDecipheriv("aes-256-gcm", key, data.subarray(0, 12));
  cipher.setAAD(Buffer.from(id));
  cipher.setAuthTag(data.subarray(12, 28));
  return JSON.parse(
    Buffer.concat([cipher.update(data.subarray(28)), cipher.final()]).toString(
      "utf8",
    ),
  );
}
export function scores([recovery, sleep, cycles, workouts]) {
  const r = recovery.records[0],
    day = cycles.records[0];
  const s = sleep.records.find(
    (x) => !x.nap && (!r?.sleep_id || r.sleep_id === x.id),
  );
  const stage = s?.score?.stage_summary;
  const duration = stage && [
    stage.total_light_sleep_time_milli,
    stage.total_slow_wave_sleep_time_milli,
    stage.total_rem_sleep_time_milli,
  ];
  const ready =
    r?.score_state === "SCORED" && !r.score?.user_calibrating ? r.score : null;
  return {
    date: s?.end ?? r?.created_at,
    cycle: day?.start,
    steps: Number.isSafeInteger(day?.step_count) && day.step_count >= 0 ? day.step_count : undefined,
    recovery: ready?.recovery_score,
    hrv: ready?.hrv_rmssd_milli,
    rhr: ready?.resting_heart_rate,
    sleep: s?.score?.sleep_performance_percentage,
    resp: s?.score?.respiratory_rate,
    minutes: duration?.every(Number.isFinite)
      ? Math.round(duration.reduce((a, b) => a + b, 0) / 60000)
      : undefined,
    strain: day?.score?.strain,
    workouts: workouts.records
      .filter((x) => Number.isFinite(x.score?.strain))
      .map((x) => ({
        start: x.start,
        end: x.end,
        strain: x.score.strain,
        avg: x.score.average_heart_rate,
        peak: x.score.max_heart_rate,
      })),
  };
}
