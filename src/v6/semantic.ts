import type { Exercise } from "../types";
// Only model assets are fetched. Neither prompts nor the training catalogue leave the device.
async function start() {
  const { pipeline, env } = await import("@huggingface/transformers");
  env.allowLocalModels = false;
  env.backends.onnx.wasm.numThreads = 1;
  return pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2", {
    dtype: "q8",
    device: "wasm",
  });
}
let loading: ReturnType<typeof start> | undefined;
const vectors = new Map<string, number[]>();
let queue = Promise.resolve();
export async function rankLocal(query: string, rows: Exercise[]) {
  const names = rows.map((e) =>
    [e.name, e.target, e.equipment, ...(e.goals || [])]
      .filter(Boolean)
      .join(" "),
  );
  const calculate = async () => {
    const embed = await (loading ??= start().catch((e) => {
      loading = undefined;
      throw e;
    }));
    const run = async (xs: string[]) =>
      (
        await embed(xs, { pooling: "mean", normalize: true })
      ).tolist() as number[][];
    const [q] = await run([query.slice(0, 500)]);
    const missing = names.filter((n) => !vectors.has(n));
    for (let i = 0; i < missing.length; i += 8) {
      const batch = missing.slice(i, i + 8);
      const data = await run(batch);
      batch.forEach((k, j) => vectors.set(k, data[j]));
    }
    return names
      .map((n, i) => ({
        i,
        score: vectors.get(n)!.reduce((s, v, j) => s + v * q[j], 0),
      }))
      .sort((a, b) => b.score - a.score)
      .map((x) => x.i);
  };
  const task = queue.then(calculate);
  queue = task.then(
    () => {},
    () => {},
  );
  return task;
}
