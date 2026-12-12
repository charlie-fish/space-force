import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { assertInvariants, scoreGame } from "./helpers.mjs";
import { TERRITORY_WEIGHTS } from "../work/compiled/computer-territory.js";

const read = (name) =>
  JSON.parse(readFileSync(`tests/fixtures/${name}`, "utf8"));
const hash = (value) => createHash("sha256").update(value).digest("hex");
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

test("the regression comparison matches the production controller and covers both home/action modes at every player count", () => {
  const report = read("computer-v6-validation.json"),
    frozen = read("computer-v5-frozen.json");
  assert.equal(report.strategy, 6);
  assert.equal(report.baseline, 5);
  assert.deepEqual(report.rulesSHA256, frozen.rulesSHA256);
  for (const suite of [
    "diagnostic",
    "entry-diagnostic",
    "bridge-diagnostic",
    "placement-diagnostic",
    "response-diagnostic",
  ]) {
    const earlier = new Set(read(`computer-v6-${suite}.json`).cases.map(key));
    assert.ok(
      report.cases.every((scenario) => !earlier.has(key(scenario))),
      suite,
    );
  }
  for (const [file, sha] of Object.entries(report.sourceSHA256))
    assert.equal(hash(readFileSync(file)), sha, file);
  for (const [file, sha] of Object.entries(report.compiledSHA256))
    assert.equal(hash(readFileSync(file)), sha, file);
  const old = report.profiles.baseline,
    current = report.profiles.current;
  const study = read("computer-v6-exit-diagnostic.json");
  assert.deepEqual(report.cases, study.cases);
  if (report.baselineReusedFrom)
    assert.equal(report.baselineReusedFrom, "exit-diagnostic");
  for (const row of old.results) {
    const retained = study.profiles.baseline.results.find(
      (r) => key(r) === key(row),
    );
    assert.equal(row.rawStateSHA256, retained.rawStateSHA256);
  }
  assert.deepEqual(current.weights, TERRITORY_WEIGHTS);
  const main = readFileSync("work/compiled/computer.js", "utf8").replace(
    'from "./computer-territory.js"',
    'from "./computer-territory-current.mjs"',
  );
  const module = {
    "work/territory-runtime/computer-current.mjs": hash(main),
    "work/territory-runtime/computer-territory-current.mjs": hash(
      readFileSync("work/compiled/computer-territory.js"),
    ),
  };
  assert.equal(
    hash(
      JSON.stringify({
        cases: report.cases,
        rulesSHA256: report.rulesSHA256,
        sourceSHA256: report.sourceSHA256,
        module,
      }),
    ),
    current.fingerprint,
  );
  for (const rows of [old.results, current.results]) {
    assert.equal(rows.length, 72);
    assert.equal(new Set(rows.map(key)).size, 72);
    assert.deepEqual(new Set(rows.map(key)), new Set(report.cases.map(key)));
    for (const count of [2, 3, 4, 5, 6, 7]) {
      const group = rows.filter((r) => r.count === count);
      assert.equal(group.length, 12);
      for (const homeSystems of ["normal", "symmetrical"])
        assert.equal(
          group.filter((r) => r.homeSystems === homeSystems).length,
          6,
        );
      for (const actionMode of ["normal", "simultaneous"])
        assert.equal(
          group.filter((r) => r.actionMode === actionMode).length,
          6,
        );
      for (const events of ["full", "simpler"])
        assert.equal(group.filter((r) => r.events === events).length, 6);
      for (const preset of [
        "random",
        "family",
        "aggressive",
        "cunning",
        "economic",
        "peaceful",
      ])
        assert.equal(group.filter((r) => r.techPreset === preset).length, 2);
    }
  }
  const winChange = current.summary.winShares - old.summary.winShares;
  assert.ok(
    winChange > 1e-9 ||
      (Math.abs(winChange) < 1e-9 &&
        current.summary.pairedMarginChange >= -1e-9),
    "The selected policy must retain paired wins, with no score-margin regression on equal wins; the unchanged HAL strength test is also required.",
  );
  assert.ok(Number.isFinite(current.summary.pairedMarginChange));
  for (const row of current.results.filter((r) => r.count === 7)) {
    const control = old.results.find((r) => key(r) === key(row));
    assert.equal(
      row.rawStateSHA256,
      control.rawStateSHA256,
      "Seven-player fallback must preserve the complete recorded game.",
    );
  }
});

test("the frozen development template reproduces each experimental controller fingerprint", () => {
  const report = read("computer-v6-development.json");
  for (const [name, profile] of Object.entries(report.profiles))
    if (name !== "baseline" && name !== "current") {
      const template = read(
        "beliefs" in profile.weights
          ? "skynet-v6-bridge-template.json"
          : profile.weights.contest
            ? "skynet-v6-entry-template.json"
            : profile.weights.followThrough
              ? "skynet-v6-follow-through-template.json"
              : "skynet-v6-development-template.json",
      );
      const model = template.territory.replace(
        /export const TERRITORY_WEIGHTS = \{[^;]+;/,
        `export const TERRITORY_WEIGHTS = ${JSON.stringify(profile.weights)};`,
      );
      const main = template.main.replace(
        'from "./computer-territory.js"',
        `from "./computer-territory-${name}.mjs"`,
      );
      const module = {
        [`work/territory-runtime/computer-${name}.mjs`]: hash(main),
        [`work/territory-runtime/computer-territory-${name}.mjs`]: hash(model),
      };
      assert.equal(
        hash(
          JSON.stringify({
            cases: report.cases,
            rulesSHA256: report.rulesSHA256,
            sourceSHA256: template.sourceSHA256,
            module,
          }),
        ),
        profile.fingerprint,
        name,
      );
    }
});

test("every rejected comparison matches its retained executable candidate", () => {
  for (const [suite, candidate] of [
    ["diagnostic", "bonus"],
    ["entry-diagnostic", "entry-diagnostic"],
    ["bridge-diagnostic", "bridge-diagnostic"],
    ["placement-diagnostic", "placement-diagnostic"],
    ["response-diagnostic", "response-diagnostic"],
    ["exit-diagnostic", "exit-diagnostic"],
  ]) {
    const diagnostic = read(`computer-v6-${suite}.json`),
      template = read(`skynet-v6-${candidate}-template.json`);
    const module = {
      "work/territory-runtime/computer-current.mjs": hash(
        template.main.replace(
          'from "./computer-territory.js"',
          'from "./computer-territory-current.mjs"',
        ),
      ),
      "work/territory-runtime/computer-territory-current.mjs": hash(
        template.territory,
      ),
    };
    assert.deepEqual(diagnostic.sourceSHA256, template.sourceSHA256, suite);
    assert.equal(
      hash(
        JSON.stringify({
          cases: diagnostic.cases,
          rulesSHA256: diagnostic.rulesSHA256,
          sourceSHA256: template.sourceSHA256,
          module,
        }),
      ),
      diagnostic.profiles.current.fingerprint,
      suite,
    );
  }
});

test("every archived synthetic end state matches its recorded score, board invariants and command history", () => {
  const manifest = read("skynet-v6-endstates.json"),
    compressed = readFileSync(`tests/fixtures/${manifest.file}`);
  assert.equal(hash(compressed), manifest.sha256);
  assert.equal(compressed.length, manifest.bytes);
  const contents = gunzipSync(compressed).toString();
  const expected = new Map(
    [
      "development",
      "diagnostic",
      "entry-diagnostic",
      "bridge-diagnostic",
      "placement-diagnostic",
      "response-diagnostic",
      "exit-diagnostic",
      "validation",
    ].flatMap((suite) =>
      Object.values(read(`computer-v6-${suite}.json`).profiles).flatMap(
        (profile) => profile.results.map((r) => [r.state, r]),
      ),
    ),
  );
  assert.equal(expected.size, manifest.records);
  let count = 0,
    reused = 0,
    start = 0;
  const seen = new Map();
  // Keep one parsed Game at a time rather than every command history in memory.
  while (start < contents.length) {
    const end = contents.indexOf("\n", start);
    const { id, scenario, state, reusedFrom } = JSON.parse(
      contents.slice(start, end < 0 ? undefined : end),
    );
    start = end < 0 ? contents.length : end + 1;
    count++;
    const row = expected.get(id);
    assert.ok(row, id);
    if (reusedFrom) {
      reused++;
      assert.equal(seen.get(reusedFrom), row.rawStateSHA256, id);
    }
    seen.set(id, row.rawStateSHA256);
    expected.delete(id);
    assert.equal(hash(JSON.stringify(state)), row.rawStateSHA256, id);
    assert.equal(state.phase, "finished");
    assert.equal(state.players.length, scenario.count);
    assert.equal(state.config.scenario, "standard");
    assert.equal(state.commands.length, row.commands);
    assert.deepEqual(scoreGame(state), row.scores);
    assertInvariants(state);
    assert.equal(
      state.winners.includes(scenario.seat) ? 1 / state.winners.length : 0,
      row.share,
    );
  }
  assert.equal(count, manifest.records);
  assert.equal(reused, manifest.reusedControls);
  assert.equal(count - reused, manifest.gameExecutions);
  assert.equal(expected.size, 0);
});
