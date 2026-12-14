import { Worker, isMainThread, parentPort } from "node:worker_threads";
import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  existsSync,
  renameSync,
} from "node:fs";
import { resolve, join } from "node:path";
import { gzipSync } from "node:zlib";
import { gunzipSync } from "node:zlib";
import assert from "node:assert/strict";
import {
  playStudy,
  replayStudy,
  studySources,
  shardCases,
} from "./lib/tribe-study.mjs";

if (!isMainThread) {
  parentPort.on("message", ({ c, output }) => {
    try {
      const record = playStudy(c, c.policies ?? []);
      replayStudy(record);
      const path = join(output, `${c.id}.json.gz`);
      writeFileSync(
        `${path}.tmp`,
        gzipSync(JSON.stringify(record), { level: 6 }),
      );
      renameSync(`${path}.tmp`, path);
      parentPort.postMessage({ id: c.id, result: record.result });
    } catch (e) {
      if (e.study)
        writeFileSync(
          join(output, `${c.id}.failure.json.gz`),
          gzipSync(JSON.stringify(e.study)),
        );
      parentPort.postMessage({ id: c.id, error: e.stack });
    }
  });
} else {
  const args = process.argv.slice(2);
  const keepGoing = args.includes("--keep-going");
  const option = (name, fallback) => {
    const index = args.indexOf(name);
    return index < 0 ? fallback : args[index + 1];
  };
  const manifest = resolve(option("--manifest", "work/ultron2/training.json"));
  const output = resolve(option("--output", "work/ultron2/training"));
  const workers = Math.max(1, Math.min(2, Number(option("--workers", 2))));
  mkdirSync(output, { recursive: true });
  const contents = readFileSync(manifest);
  const specification = JSON.parse(
    manifest.endsWith(".gz")
      ? gunzipSync(contents).toString("utf8")
      : contents.toString("utf8"),
  );
  if (specification.sourceHashes)
    assert.deepEqual(
      specification.sourceHashes,
      studySources,
      "Compile the exact frozen policy specified by this manifest",
    );
  const cases = shardCases(specification.cases, option("--shard", null));
  for (const c of cases)
    if (
      existsSync(join(output, `${c.id}.json.gz`)) &&
      specification.sourceHashes
    ) {
      const record = JSON.parse(
        gunzipSync(readFileSync(join(output, `${c.id}.json.gz`))),
      );
      assert.deepEqual(record.c, c, "A resumed case has different settings");
      assert.deepEqual(
        record.sourceHashes,
        studySources,
        "A resumed case used a different policy",
      );
    }
  const queue = cases.filter(
    (c) => !existsSync(join(output, `${c.id}.json.gz`)),
  );
  console.log(
    JSON.stringify({
      total: cases.length,
      remaining: queue.length,
      workers,
      output,
    }),
  );
  let completed = cases.length - queue.length,
    failed = false;
  const start = performance.now();
  await Promise.all(
    Array.from(
      { length: Math.min(workers, queue.length) },
      () =>
        new Promise((done, reject) => {
          const worker = new Worker(new URL(import.meta.url));
          const next = () => {
            const c = failed && !keepGoing ? null : queue.shift();
            if (!c) {
              worker.terminate().then(done, reject);
              return;
            }
            worker.postMessage({ c, output });
          };
          worker.on("message", (message) => {
            if (message.error) {
              failed = true;
              writeFileSync(
                join(output, `${message.id}.error.txt`),
                message.error,
              );
              console.error(JSON.stringify(message));
              process.exitCode = 1;
            } else {
              completed++;
              console.log(
                JSON.stringify({
                  completed,
                  total: cases.length,
                  elapsed: Math.round((performance.now() - start) / 1000),
                  ...message,
                }),
              );
            }
            next();
          });
          worker.on("error", (e) => {
            failed = true;
            reject(e);
          });
          next();
        }),
    ),
  );
  if (!failed) assert.equal(completed, cases.length, "Incomplete study shard");
  console.log(
    JSON.stringify({ complete: !failed, completed, total: cases.length }),
  );
}
