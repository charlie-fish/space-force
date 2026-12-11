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
import { computerMove as baseline } from "../tests/fixtures/computer-v3.mjs";
import { RELEASE_VERSION, ENGINE_VERSION } from "../work/compiled/version.js";
import { telemetry } from "./computer-telemetry.mjs";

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
  baselineCommit: "666c74370bff8f3f009c2ed7e5e42973533f634b",
  sourceSHA256: hashes([
    "src/computer.ts",
    "src/computer-search.ts",
    "src/computer-hard.ts",
  ]),
  compiledSHA256: hashes([
    "work/compiled/computer.js",
    "work/compiled/computer-search.js",
    "work/compiled/computer-hard.js",
  ]),
  baselineSHA256: hashes([
    "tests/fixtures/computer-v3.mjs",
    "tests/fixtures/computer-v3-search.mjs",
  ]),
};

const heldout = process.argv.includes("--validation");
const quick = process.argv.includes("--quick");
const rotation = process.argv.includes("--rotation");
// Fresh validation maps counterbalance harder seats across the setup matrix.
const seeds = rotation
  ? [31081, 32083, 33091]
  : heldout
    ? [25057, 26041, 27043, 28051, 29059, 30071]
    : [173, 281, 397];
const counts = rotation
  ? [4, 5]
  : quick
    ? [2]
    : heldout
      ? [2, 3, 4, 5, 6, 7]
      : [2, 4];
const cases = [];
for (const count of counts)
  for (const [modeIndex, actionMode] of ["normal", "simultaneous"].entries())
    if (heldout) {
      for (const [presetIndex, techPreset] of [
        "random",
        "family",
        "aggressive",
        "cunning",
        "economic",
        "peaceful",
      ].entries())
        for (const [eventIndex, events] of ["full", "simpler"].entries()) {
          const seed =
            seeds[(presetIndex + eventIndex + modeIndex) % seeds.length];
          const seat = (presetIndex * 2 + eventIndex + modeIndex) % count;
          cases.push({ count, actionMode, seed, seat, techPreset, events });
        }
    } else
      for (const seed of seeds)
        for (let seat = 0; seat < count; seat++)
          cases.push({
            count,
            actionMode,
            seed,
            seat,
            techPreset: "random",
            events: "full",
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
    harderComputerPlayers: [seat],
  });
  const measurements = telemetry(count, seat);
  for (let n = 0; n < 2500 && g.phase !== "finished"; n++) {
    const owner = computerDecisionOwner(g),
      start = performance.now();
    const move = (owner === seat ? computerMove : baseline)(g, owner);
    if (owner === seat) times.push(performance.now() - start);
    try {
      const next = applyCommand(g, owner, move.command);
      measurements.accept(g, next, owner, move.command);
      g = next;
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
    rounds: g.round,
    players: measurements.finish(g),
  };
  results.push(result);
  if (!process.argv.includes("--quiet")) console.log(JSON.stringify(result));
  else if (results.length % 12 === 0)
    console.log(
      JSON.stringify({ complete: results.length, total: cases.length }),
    );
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
const suite = rotation ? "rotation" : heldout ? "validation" : "development";
const report = {
  ...provenance,
  strategy: COMPUTER_VERSION,
  baseline: "v2.1.2 strategy 3 (Computer (easier))",
  suite,
  games: results.length,
  groups,
  meanDecisionMs: times.reduce((a, b) => a + b, 0) / times.length,
  p95DecisionMs: times[Math.floor(times.length * 0.95)],
  maxDecisionMs: times.at(-1),
  results,
};
writeFileSync(
  `work/computer-v${COMPUTER_VERSION}-benchmark-${suite}.json`,
  JSON.stringify(report, null, 2) + "\n",
);
console.log(JSON.stringify({ ...report, results: undefined }, null, 2));
