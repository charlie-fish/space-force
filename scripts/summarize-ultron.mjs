import { readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { createHash } from "node:crypto";
const read = (p) => JSON.parse(readFileSync(p, "utf8"));
const main = read("work/ultron/validation-release.json"),
  baseline = read("work/ultron/validation-skynet.json");
if (
  main.results.length + main.failures.length !== 24 ||
  baseline.results.length + baseline.failures.length !== 24
)
  throw Error(
    "Wait for both 24-case comparison runs to finish before archiving.",
  );
const key = (r) => `${r.count}-${r.actionMode}-${r.seed}`;
const byKey = new Map(baseline.results.map((r) => [key(r), r]));
const pairs = main.results.flatMap((r) =>
  byKey.has(key(r)) ? [{ main: r, baseline: byKey.get(key(r)) }] : [],
);
const average = (values) => values.reduce((a, b) => a + b, 0) / values.length;
const groups = [2, 3, 4, 5, 6, 7].map((count) => {
  const cases = pairs.filter((p) => p.main.count === count);
  return {
    count,
    games: cases.length,
    ultronWinShare: cases.reduce((n, p) => n + p.main.winShare, 0),
    skynetWinShare: cases.reduce((n, p) => n + p.baseline.winShare, 0),
    ultronMeanScore: average(cases.map((p) => p.main.score)),
    skynetMeanScore: average(cases.map((p) => p.baseline.score)),
    ultronMeanMargin: average(cases.map((p) => p.main.margin)),
    skynetMeanMargin: average(cases.map((p) => p.baseline.margin)),
    ultronObjectives: cases.filter(
      (p) => p.main.tribes[p.main.seat].objectiveMet,
    ).length,
    skynetObjectives: cases.filter(
      (p) => p.baseline.tribes[p.baseline.seat].objectiveMet,
    ).length,
  };
});
const records = [];
for (const [controller, report, label] of [
  ["ultron", main, "validation-release"],
  ["skynet", baseline, "validation-skynet"],
])
  for (const r of report.results)
    records.push({
      controller,
      case: key(r),
      seat: r.seat,
      game: read(`work/ultron/${label}-${key(r)}.json`),
    });
const archive = gzipSync(
  JSON.stringify({
    kind: "synthetic-expansion-ai-comparison",
    application: main.application,
    reports: { ultron: main, skynet: baseline },
    records,
  }),
  { level: 9, mtime: 0 },
);
const archivePath = "catalog/expansion/ultron-1-comparison.json.gz";
writeFileSync(archivePath, archive);
const summary = {
  application: main.application,
  strategy: "ultron-1",
  date: "2026-12-13",
  scope:
    "Offline synthetic expansion games; separate from live/user game records.",
  method:
    "One Ultron among unchanged Skynets, compared with the same designated seat in an all-Skynet game. Two seeds, normal/simultaneous turns, both home layouts; four pairs per player count. Final code rerun after development variants. These are development comparisons, not a statistically independent human-difficulty test.",
  cases: pairs.length,
  ultronWinShare: pairs.reduce((n, p) => n + p.main.winShare, 0),
  skynetWinShare: pairs.reduce((n, p) => n + p.baseline.winShare, 0),
  groups,
  failures: { ultron: main.failures, skynet: baseline.failures },
  provenance: {
    ultron: {
      sourceSHA256: main.sourceSHA256,
      compiledSHA256: main.compiledSHA256,
    },
    baseline: {
      sourceSHA256: baseline.sourceSHA256,
      compiledSHA256: baseline.compiledSHA256,
    },
    note: "The all-Skynet baseline never executes the Ultron module; the unchanged Skynet sources/compiled policy are retained from that run.",
  },
  archive: {
    path: archivePath,
    bytes: archive.length,
    sha256: createHash("sha256").update(archive).digest("hex"),
    games: records.length,
  },
  timing: {
    ultronMeanOfGameDecisionMeansMs: average(
      main.results.map((r) => r.meanDecisionMs),
    ),
    ultronMaxDecisionMs: Math.max(...main.results.map((r) => r.maxDecisionMs)),
    note: "Development machine timings; not phone latency guarantees.",
  },
  limitations: [
    "Four comparisons per count are a small sample.",
    "Two-player Ultron retains the stronger measured tactical policy; this small comparison matches Skynet at that count.",
    "No claim of human difficulty or balanced Tribes.",
    "Earlier experiments exposed a legacy Chameleon/Event command error; no such failures occurred in these final 48 games.",
  ],
};
writeFileSync(
  "catalog/expansion/ultron-1-comparison.json",
  JSON.stringify(summary, null, 2) + "\n",
);
console.log(JSON.stringify({ ...summary, provenance: undefined }, null, 2));
