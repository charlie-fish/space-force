import { performance } from "node:perf_hooks";
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import {
  createGame,
  applyCommand,
  replayGame,
} from "../work/compiled/engine.js";
import {
  computerMove,
  computerDecisionOwner,
  COMPUTER_VERSION,
} from "../work/compiled/computer.js";
import { computerMove as baseline } from "../tests/fixtures/computer-v2.mjs";
import { RELEASE_VERSION, ENGINE_VERSION } from "../work/compiled/version.js";

const hashes = (paths) =>
  Object.fromEntries(
    paths.map((path) => [
      path,
      createHash("sha256")
        .update(readFileSync(new URL(`../${path}`, import.meta.url)))
        .digest("hex"),
    ]),
  );
const provenance = {
  application: RELEASE_VERSION,
  engine: ENGINE_VERSION,
  baselineCommit: "7d093be2e97f12666587ac34e82e978fd545561f",
  sourceSHA256: hashes(["src/computer.ts", "src/computer-search.ts"]),
  compiledSHA256: hashes([
    "work/compiled/computer.js",
    "work/compiled/computer-search.js",
  ]),
  baselineSHA256: hashes([
    "tests/fixtures/computer-v2.mjs",
    "tests/fixtures/computer-v2-search.mjs",
  ]),
};

const heldout = process.argv.includes("--validation");
const quick = process.argv.includes("--quick");
// Validation maps are disjoint from the exploratory tuning maps, with every seat rotated.
const seeds = heldout ? [13513, 14621, 15727, 16831] : [113, 227, 349];
const counts = quick ? [2] : heldout ? [2, 3, 4, 7] : [2, 4];
const cases = [];
for (const count of counts)
  for (const actionMode of ["normal", "simultaneous"])
    for (const seed of seeds)
      for (let seat = 0; seat < count; seat++)
        cases.push({
          count,
          actionMode,
          seed,
          seat,
          techPreset: heldout
            ? ["random", "family", "cunning", "economic"][seeds.indexOf(seed)]
            : "random",
          events: heldout && seed === 16831 ? "simpler" : "full",
        });
const results = [],
  times = [];
for (const scenario of cases) {
  const { count, actionMode, seed, seat, techPreset, events } = scenario;
  let g = createGame(count, seed, [], {
    techPreset,
    events,
    scenario: "standard",
    actionMode,
    computerPlayers: Array.from({ length: count }, (_, id) => id),
  });
  for (let n = 0; n < 2500 && g.phase !== "finished"; n++) {
    const owner = computerDecisionOwner(g),
      start = performance.now();
    const move = (owner === seat ? computerMove : baseline)(g, owner);
    if (owner === seat) times.push(performance.now() - start);
    try {
      g = applyCommand(g, owner, move.command);
    } catch (cause) {
      writeFileSync(
        "work/computer-benchmark-failure.json",
        JSON.stringify({ scenario, move, g }, null, 2),
      );
      throw cause;
    }
  }
  if (g.phase !== "finished")
    throw Error(`Unfinished benchmark ${JSON.stringify(scenario)}`);
  if (JSON.stringify(replayGame(g)) !== JSON.stringify(g))
    throw Error("Benchmark replay mismatch");
  const rivals = g.scores
    .filter((score) => score.player !== seat)
    .map((score) => score.total);
  const result = {
    ...scenario,
    score: g.scores[seat].total,
    strongestRival: Math.max(...rivals),
    meanRival: rivals.reduce((a, b) => a + b, 0) / rivals.length,
    winShare: g.winners.includes(seat) ? 1 / g.winners.length : 0,
    scoreMargin: g.scores[seat].total - Math.max(...rivals),
    commands: g.commands.length,
  };
  results.push(result);
  if (!process.argv.includes("--quiet")) console.log(JSON.stringify(result));
}
times.sort((a, b) => a - b);
const groups = counts.map((count) => {
  const games = results.filter((r) => r.count === count);
  return {
    players: count,
    games: games.length,
    winShare: games.reduce((n, r) => n + r.winShare, 0),
    winRate: games.reduce((n, r) => n + r.winShare, 0) / games.length,
    meanScoreMargin:
      games.reduce((n, r) => n + r.scoreMargin, 0) / games.length,
  };
});
const report = {
  ...provenance,
  strategy: COMPUTER_VERSION,
  baseline: "v2.1.1 strategy 2",
  suite: heldout ? "validation" : "development",
  games: results.length,
  groups,
  meanDecisionMs: times.reduce((a, b) => a + b, 0) / times.length,
  p95DecisionMs: times[Math.floor(times.length * 0.95)],
  maxDecisionMs: times.at(-1),
  results,
};
writeFileSync(
  `work/computer-benchmark-${heldout ? "validation" : "development"}.json`,
  JSON.stringify(report, null, 2) + "\n",
);
console.log(JSON.stringify({ ...report, results: undefined }, null, 2));
