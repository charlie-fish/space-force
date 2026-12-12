import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { createHash } from "node:crypto";
import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  readdirSync,
  existsSync,
  symlinkSync,
  renameSync,
} from "node:fs";
import { resolve } from "node:path";
import {
  createGame,
  applyCommand,
  replayGame,
} from "../work/compiled/engine.js";
import { computerMove as previous } from "../tests/fixtures/computer-v4.mjs";
import { telemetry } from "./computer-telemetry.mjs";
import { RELEASE_VERSION, ENGINE_VERSION } from "../work/compiled/version.js";
import { OPPONENT_WEIGHTS } from "../work/compiled/computer-opponents.js";
import { COMPUTER_VERSION } from "../work/compiled/computer.js";

assert.equal(
  COMPUTER_VERSION,
  5,
  "This historical benchmark requires a v2.3.0 checkout. For current Skynet use scripts/benchmark-territory.mjs; do not label a newer policy as strategy 5.",
);

const experiments = {
  race: { growth: 1.5, defense: 0.3, block: 0, tempo: 0 },
  disrupt: { growth: 0.3, defense: 0.6, block: 1.3, tempo: 0.6 },
  balanced: { growth: 1, defense: 0.8, block: 0.8, tempo: 0.3 },
  guard: { growth: 0, defense: 1, block: 1.3, tempo: 0.6 },
};
const experiment = process.argv.includes("--experiment");
const validation = process.argv.includes("--validation");
assert.ok(!(experiment && validation), "Choose experiments or validation.");
const quiet = process.argv.includes("--quiet");
const profiles = experiment ? Object.keys(experiments) : ["current"];
const hash = (data) => createHash("sha256").update(data).digest("hex");
const hashes = (paths) =>
  Object.fromEntries(paths.map((path) => [path, hash(readFileSync(path))]));
const template = experiment
  ? JSON.parse(
      readFileSync("tests/fixtures/skynet-v5-bonus-template.json", "utf8"),
    )
  : null;
const runtime = experiment ? "work/bonus-runtime" : "work/compiled";
if (template) {
  mkdirSync(runtime, { recursive: true });
  for (const file of readdirSync("work/compiled"))
    if (!template.templates[file] && !existsSync(`${runtime}/${file}`))
      symlinkSync(resolve("work/compiled", file), `${runtime}/${file}`);
  for (const [file, contents] of Object.entries(template.templates))
    writeFileSync(`${runtime}/${file}`, contents);
}
const base = readFileSync(`${runtime}/computer.js`, "utf8");
const model = readFileSync(`${runtime}/computer-opponents.js`, "utf8");
const cases = [];
const seeds = validation
  ? [51031, 52039, 53047, 54049, 55051, 56053]
  : [173, 281, 397];
for (const count of validation ? [2, 3, 4, 5, 6, 7] : [2, 4, 5])
  for (const [mode, actionMode] of ["normal", "simultaneous"].entries())
    if (validation) {
      for (const [preset, techPreset] of [
        "random",
        "family",
        "aggressive",
        "cunning",
        "economic",
        "peaceful",
      ].entries())
        for (const [event, events] of ["full", "simpler"].entries())
          cases.push({
            count,
            actionMode,
            techPreset,
            events,
            seed: seeds[(preset + event + mode) % seeds.length],
            seat: (preset * 2 + event + mode) % count,
          });
    } else
      for (const [index, seed] of seeds.entries())
        for (const seat of [
          (index + mode) % count,
          (index + mode + Math.floor(count / 2)) % count,
        ])
          cases.push({
            count,
            actionMode,
            techPreset: "random",
            events: "full",
            seed,
            seat,
          });

for (const profile of profiles) {
  let controller,
    modelHash = hash(model),
    computerHash = hash(base);
  if (profile === "current")
    controller = await import("../work/compiled/computer.js");
  else {
    const derived = model.replace(
      /export const OPPONENT_WEIGHTS = \{[\s\S]*?\};/,
      `export const OPPONENT_WEIGHTS = ${JSON.stringify(experiments[profile])};`,
    );
    assert.notEqual(
      derived,
      model,
      "The experimental weights must be applied explicitly.",
    );
    const main = base.replace(
      'from "./computer-opponents.js"',
      `from "./computer-opponents-${profile}.mjs"`,
    );
    assert.notEqual(main, base);
    writeFileSync(`${runtime}/computer-opponents-${profile}.mjs`, derived);
    writeFileSync(`${runtime}/computer-${profile}.mjs`, main);
    modelHash = hash(derived);
    computerHash = hash(main);
    controller = await import(`../${runtime}/computer-${profile}.mjs`);
  }
  const checkpointFile = `work/skynet-v5-${validation ? "validation" : "development"}-${profile}.checkpoint.json`;
  const fingerprint = hash(
    JSON.stringify({
      computerHash,
      modelHash,
      cases,
      rules: hashes([
        "work/compiled/engine.js",
        "work/compiled/content.js",
        "work/compiled/events.js",
        "work/compiled/simultaneous.js",
        "work/compiled/migration.js",
        "work/compiled/version.js",
      ]),
      baseline: hashes([
        "tests/fixtures/computer-v4.mjs",
        "tests/fixtures/computer-v4-search.mjs",
        "tests/fixtures/computer-v4-hard.mjs",
      ]),
      helpers: hashes([
        `${runtime}/computer-search.js`,
        `${runtime}/computer-hard.js`,
        ...(!template
          ? [
              "work/compiled/computer-response.js",
              "work/compiled/computer-closing.js",
            ]
          : []),
      ]),
    }),
  );
  const checkpoint = existsSync(checkpointFile)
    ? JSON.parse(readFileSync(checkpointFile, "utf8"))
    : null;
  const results =
    checkpoint?.fingerprint === fingerprint ? checkpoint.results : [];
  const times = checkpoint?.fingerprint === fingerprint ? checkpoint.times : [];
  if (results.length)
    console.log(
      JSON.stringify({ profile, resumed: results.length, total: cases.length }),
    );
  for (const scenario of cases.slice(results.length)) {
    const { count, actionMode, techPreset, events, seed, seat } = scenario;
    const ids = Array.from({ length: count }, (_, id) => id);
    let g = createGame(count, seed, [], {
      techPreset,
      events,
      actionMode,
      scenario: "standard",
      computerPlayers: ids,
      harderComputerPlayers: ids,
    });
    const measures = telemetry(
      count,
      seat,
      ids.map((id) => (id === seat ? 5 : 4)),
    );
    for (let n = 0; n < 2500 && g.phase !== "finished"; n++) {
      const owner = controller.computerDecisionOwner(g),
        start = performance.now();
      const move = (owner === seat ? controller.computerMove : previous)(
        g,
        owner,
      );
      if (owner === seat) times.push(performance.now() - start);
      try {
        const next = applyCommand(g, owner, move.command);
        measures.accept(g, next, owner, move.command);
        g = next;
      } catch (cause) {
        writeFileSync(
          "work/skynet-benchmark-failure.json",
          JSON.stringify({ profile, scenario, move, g }),
        );
        throw cause;
      }
    }
    assert.equal(g.phase, "finished", JSON.stringify(scenario));
    assert.deepEqual(replayGame(g), g);
    const rivals = g.scores
      .filter((s) => s.player !== seat)
      .map((s) => s.total);
    results.push({
      ...scenario,
      score: g.scores[seat].total,
      strongestRival: Math.max(...rivals),
      winShare: g.winners.includes(seat) ? 1 / g.winners.length : 0,
      scoreMargin: g.scores[seat].total - Math.max(...rivals),
      commands: g.commands.length,
      rounds: g.round,
      players: measures.finish(g),
    });
    writeFileSync(
      `${checkpointFile}.tmp`,
      JSON.stringify({ fingerprint, results, times }),
    );
    renameSync(`${checkpointFile}.tmp`, checkpointFile);
    if (!quiet) console.log(JSON.stringify({ profile, ...results.at(-1) }));
    else if (results.length % 6 === 0)
      console.log(
        JSON.stringify({
          profile,
          complete: results.length,
          total: cases.length,
        }),
      );
  }
  times.sort((a, b) => a - b);
  const report = {
    application: RELEASE_VERSION,
    engine: ENGINE_VERSION,
    strategy: 5,
    baseline: "Skynet strategy 4 (v2.2.0)",
    baselineCommit: "d8dc775de32afa9bdd475a9161e920ea309150ac",
    suite: validation ? "validation" : "development",
    profile,
    weights: profile === "current" ? OPPONENT_WEIGHTS : experiments[profile],
    sourceSHA256:
      template?.sourceSHA256 ??
      hashes([
        "src/computer.ts",
        "src/computer-search.ts",
        "src/computer-hard.ts",
        "src/computer-opponents.ts",
        "src/computer-response.ts",
        "src/computer-closing.ts",
      ]),
    compiledSHA256: {
      ...hashes([
        `${runtime}/computer-search.js`,
        `${runtime}/computer-hard.js`,
        ...(!template ? ["work/compiled/computer-response.js"] : []),
        ...(!template ? ["work/compiled/computer-closing.js"] : []),
      ]),
      computer: computerHash,
      opponents: modelHash,
    },
    baselineSHA256: hashes([
      "tests/fixtures/computer-v4.mjs",
      "tests/fixtures/computer-v4-search.mjs",
      "tests/fixtures/computer-v4-hard.mjs",
    ]),
    games: results.length,
    groups: [...new Set(results.map((r) => r.count))].map((count) => {
      const games = results.filter((r) => r.count === count);
      return {
        players: count,
        games: games.length,
        winShare: games.reduce((n, r) => n + r.winShare, 0),
        meanScoreMargin:
          games.reduce((n, r) => n + r.scoreMargin, 0) / games.length,
      };
    }),
    meanDecisionMs: times.reduce((a, b) => a + b, 0) / times.length,
    p95DecisionMs: times[Math.floor(times.length * 0.95)],
    maxDecisionMs: times.at(-1),
    results,
  };
  writeFileSync(
    `work/skynet-v5-${report.suite}-${profile}.json`,
    JSON.stringify(report, null, 2) + "\n",
  );
  console.log(JSON.stringify({ ...report, results: undefined }, null, 2));
}
