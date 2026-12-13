import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { performance } from "node:perf_hooks";
import * as current from "../work/compiled/geometry.js";
import { queryPosition } from "../tests/performance-cases.mjs";

if (!process.argv[2])
  throw Error("Supply a previously compiled geometry module.");
const baselinePath = resolve(process.argv[2]);
const baseline = await import(pathToFileURL(baselinePath).href);
const systems = [2, 3, 4, 5, 6, 7].flatMap((n) => queryPosition(n).systems);
const snapshot = (geometry, frames) =>
  frames.map((s) => ({
    fleets: geometry.fleetPositions(s),
    holes: geometry.blackHolePositions(s),
    warp: geometry.warpPosition(s),
  }));
const expected = snapshot(baseline, systems);
assert.deepEqual(snapshot(current, systems), expected);

function measure(geometry) {
  let distanceChecks = 0;
  const hypot = Math.hypot;
  Math.hypot = (...args) => {
    distanceChecks++;
    return hypot(...args);
  };
  const start = performance.now();
  try {
    // Each command/online update replaces the System objects, as these copies do.
    for (let i = 0; i < 20; i++)
      assert.deepEqual(snapshot(geometry, structuredClone(systems)), expected);
    return { milliseconds: performance.now() - start, distanceChecks };
  } finally {
    Math.hypot = hypot;
  }
}
const samples = { baseline: [], current: [] };
for (let i = 0; i < 5; i++)
  for (const name of i % 2 ? ["current", "baseline"] : ["baseline", "current"])
    samples[name].push(measure(name === "current" ? current : baseline));
const digest = (path) =>
  createHash("sha256").update(readFileSync(path)).digest("hex");
const median = (values) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
const report = {
  node: process.version,
  platform: process.platform,
  description:
    "Local synthetic layout benchmark; 20 cloned 2–7-player boards per sample, five samples. Not a browser frame-rate or network measurement.",
  baselineModuleSHA256: digest(baselinePath),
  currentModuleSHA256: digest("work/compiled/geometry.js"),
  systemCount: systems.length,
  samples,
  baselineMedianMs: median(samples.baseline.map((s) => s.milliseconds)),
  currentMedianMs: median(samples.current.map((s) => s.milliseconds)),
  exactCoordinatesPreserved: true,
};
if (process.argv[3])
  writeFileSync(process.argv[3], JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify(report, null, 2));
