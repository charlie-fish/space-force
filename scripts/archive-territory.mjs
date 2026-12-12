import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { gzipSync, gunzipSync } from "node:zlib";
import { assertInvariants } from "../work/compiled/engine.js";
import { RELEASE_VERSION, ENGINE_VERSION } from "../work/compiled/version.js";

const hash = (data) => createHash("sha256").update(data).digest("hex");
const fields = [
  "count",
  "actionMode",
  "homeSystems",
  "seed",
  "techPreset",
  "events",
  "seat",
];
const key = (r) => JSON.stringify(fields.map((field) => r[field]));
const sum = (rows, f) => rows.reduce((v, r) => v + f(r), 0);
const mean = (rows, f) => sum(rows, f) / rows.length;
function summary(rows, baseline) {
  const old = new Map(baseline.map((r) => [key(r), r]));
  return {
    games: rows.length,
    winShares: sum(rows, (r) => r.share),
    meanMargin: mean(rows, (r) => r.margin),
    pairedMarginChange: mean(rows, (r) => r.margin - old.get(key(r)).margin),
    discoveriesPerGame: mean(rows, (r) => r.discoveries[r.seat]),
    beltsPlaced: sum(rows, (r) => r.belts[r.seat]),
    orientedSystems: sum(rows, (r) => r.rotations[r.seat]),
  };
}
const states = [];
let reusedControls = 0;
const frozen = JSON.parse(
  readFileSync("tests/fixtures/computer-v5-frozen.json", "utf8"),
);
const developmentTemplate = JSON.parse(
  readFileSync("tests/fixtures/skynet-v6-development-template.json", "utf8"),
);
const followThroughTemplate = JSON.parse(
  readFileSync("tests/fixtures/skynet-v6-follow-through-template.json", "utf8"),
);
const entryTemplate = JSON.parse(
  readFileSync("tests/fixtures/skynet-v6-entry-template.json", "utf8"),
);
const bridgeTemplate = JSON.parse(
  readFileSync("tests/fixtures/skynet-v6-bridge-template.json", "utf8"),
);
for (const suite of [
  "development",
  "diagnostic",
  "entry-diagnostic",
  "bridge-diagnostic",
  "placement-diagnostic",
  "response-diagnostic",
  "exit-diagnostic",
  "validation",
]) {
  const input = JSON.parse(
    readFileSync(`work/skynet-v6-${suite}.json`, "utf8"),
  );
  const baseline = input.results.baseline;
  const fingerprints = { ...input.fingerprints },
    profiles = {};
  for (const [name, unordered] of Object.entries(input.results)) {
    assert.equal(
      unordered.length,
      input.cases.length,
      `${suite}/${name} must be complete.`,
    );
    assert.equal(new Set(unordered.map(key)).size, input.cases.length);
    const rows = input.cases.map((c) => {
      const r = unordered.find((r) => key(c) === key(r));
      assert.ok(r);
      const compressed = readFileSync(r.state);
      assert.equal(hash(compressed), r.stateSHA256);
      const state = JSON.parse(gunzipSync(compressed));
      assert.equal(state.phase, "finished");
      assertInvariants(state);
      assert.deepEqual(state.scores, r.scores);
      assert.equal(state.commands.length, r.commands);
      const id = `${suite}/${name}/${input.cases.indexOf(c)}`;
      const reusedFrom =
        name === "baseline" && input.baselineReusedFrom
          ? `${input.baselineReusedFrom}/baseline/${input.cases.indexOf(c)}`
          : undefined;
      if (reusedFrom) reusedControls++;
      states.push(
        JSON.stringify({
          id,
          scenario: c,
          ...(reusedFrom ? { reusedFrom } : {}),
          state,
        }),
      );
      return { ...r, state: id, rawStateSHA256: hash(JSON.stringify(state)) };
    });
    const times = input.times[name].slice().sort((a, b) => a - b);
    profiles[name] = {
      weights: input.profiles[name],
      fingerprint: fingerprints[name],
      sourceSHA256:
        name === "baseline"
          ? frozen.sourceSHA256
          : suite === "development" && name !== "current"
            ? ("beliefs" in input.profiles[name]
                ? bridgeTemplate
                : input.profiles[name].contest
                  ? entryTemplate
                  : input.profiles[name].followThrough
                    ? followThroughTemplate
                    : developmentTemplate
              ).sourceSHA256
            : input.sourceSHA256,
      summary: summary(rows, baseline),
      byCount: [...new Set(rows.map((r) => r.count))].map((count) => ({
        count,
        ...summary(
          rows.filter((r) => r.count === count),
          baseline,
        ),
      })),
      byHomes: ["normal", "symmetrical"].map((homeSystems) => ({
        homeSystems,
        ...summary(
          rows.filter((r) => r.homeSystems === homeSystems),
          baseline,
        ),
      })),
      byActions: ["normal", "simultaneous"].map((actionMode) => ({
        actionMode,
        ...summary(
          rows.filter((r) => r.actionMode === actionMode),
          baseline,
        ),
      })),
      timing: {
        decisions: times.length,
        meanMs: mean(times, (v) => v),
        p95Ms: times[Math.floor(times.length * 0.95)],
        maxMs: times.at(-1),
      },
      results: rows,
    };
  }
  const report = {
    application: RELEASE_VERSION,
    engine: ENGINE_VERSION,
    suite,
    ...(input.baselineReusedFrom
      ? { baselineReusedFrom: input.baselineReusedFrom }
      : {}),
    strategy: input.strategy,
    baseline: input.baseline,
    sourceSHA256: input.sourceSHA256,
    compiledSHA256: input.compiledSHA256,
    rulesSHA256: input.rulesSHA256,
    cases: input.cases,
    profiles,
    finalStates: "skynet-v6-endstates.ndjson.gz",
  };
  writeFileSync(
    `tests/fixtures/computer-v6-${suite}.json`,
    JSON.stringify(report, null, 2) + "\n",
  );
  console.log(
    JSON.stringify({
      suite,
      profiles: Object.fromEntries(
        Object.entries(profiles).map(([name, p]) => [name, p.summary]),
      ),
    }),
  );
}
const archive = gzipSync(states.join("\n") + "\n", { level: 9 });
writeFileSync("tests/fixtures/skynet-v6-endstates.ndjson.gz", archive);
writeFileSync(
  "tests/fixtures/skynet-v6-endstates.json",
  JSON.stringify(
    {
      file: "skynet-v6-endstates.ndjson.gz",
      records: states.length,
      reusedControls,
      gameExecutions: states.length - reusedControls,
      bytes: archive.length,
      sha256: hash(archive),
      contents:
        "Synthetic all-computer comparison records, including complete final boards and committed command histories. Reused controls are marked by reusedFrom. No human game data.",
    },
    null,
    2,
  ) + "\n",
);
console.log(
  JSON.stringify({
    archivedStates: states.length,
    compressedBytes: archive.length,
  }),
);
