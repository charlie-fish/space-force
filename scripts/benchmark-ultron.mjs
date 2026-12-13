import {
  createGame,
  applyCommand,
  replayGame,
} from "../work/compiled/engine.js";
import { computerMove } from "../work/compiled/computer-expansion.js";
import { objectiveProgress } from "../work/compiled/tribes.js";
import { ULTRON_VERSION } from "../work/compiled/computer-ultron.js";
import {
  RELEASE_VERSION,
  EXPANSION_ENGINE_VERSION,
} from "../work/compiled/version.js";
import { performance } from "node:perf_hooks";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
const suite = process.argv.includes("--validation")
  ? "validation"
  : "development";
const countOption = process.argv
  .find((a) => a.startsWith("--counts="))
  ?.slice(9);
const counts = countOption
  ? countOption.split(",").map(Number)
  : process.argv.includes("--quick")
    ? [2, 4]
    : [2, 3, 4, 5, 6, 7];
if (
  !counts.length ||
  new Set(counts).size !== counts.length ||
  counts.some((n) => !Number.isInteger(n) || n < 2 || n > 7)
)
  throw Error("Choose player counts from 2 to 7");
const seeds = suite === "validation" ? [106321, 119617] : [173, 397];
const report = {
  strategy: ULTRON_VERSION,
  application: RELEASE_VERSION,
  engine: EXPANSION_ENGINE_VERSION,
  compiledSHA256: Object.fromEntries(
    [
      "computer-ultron.js",
      "computer-expansion.js",
      "computer.js",
      "computer-search.js",
    ].map((f) => [
      f,
      createHash("sha256")
        .update(readFileSync(`work/compiled/${f}`))
        .digest("hex"),
    ]),
  ),
  suite,
  opponent: "Unchanged Computer (Skynet), strategy 6 + expansion adapter",
  information:
    "Masked public observation only; no hidden-state or random-deck rollouts.",
  sourceSHA256: Object.fromEntries(
    [
      "computer-ultron.ts",
      "computer-expansion.ts",
      "computer.ts",
      "computer-search.ts",
    ].map((f) => [
      f,
      createHash("sha256")
        .update(readFileSync(`src/${f}`))
        .digest("hex"),
    ]),
  ),
  results: [],
  failures: [],
};
mkdirSync("work/ultron", { recursive: true });
const ablation = process.argv.includes("--ablation");
const suffix = process.argv.find((a) => a.startsWith("--label="))?.slice(8);
if (suffix && !/^[a-z0-9-]+$/.test(suffix)) throw Error("Invalid report label");
const label = `${suite}${ablation ? "-skynet" : ""}${suffix ? `-${suffix}` : ""}`;
const filename = `work/ultron/${label}.json`;
for (const count of counts)
  for (const actionMode of ["normal", "simultaneous"])
    for (const [index, seed] of seeds.entries()) {
      const seat =
        (index +
          count +
          (actionMode === "simultaneous" ? 1 : 0) +
          (suite === "validation" ? 2 : 0)) %
        count;
      let g = createGame(count, seed, [], {
        edition: "expansion",
        techPreset: "random",
        events: "full",
        scenario: "standard",
        actionMode,
        homeSystems: index % 2 ? "symmetrical" : "normal",
        computerPlayers: Array.from({ length: count }, (_, i) => i),
        harderComputerPlayers: Array.from(
          { length: count },
          (_, i) => i,
        ).filter((i) => ablation || i !== seat),
        ultronComputerPlayers: ablation ? [] : [seat],
      });
      const start = performance.now(),
        times = [];
      let failed = false;
      for (let n = 0; n < 3000 && g.phase !== "finished"; n++) {
        const t = performance.now(),
          move = computerMove(g);
        if (move.owner === seat) times.push(performance.now() - t);
        try {
          g = applyCommand(g, move.owner, move.command);
        } catch (e) {
          writeFileSync(
            `work/ultron/${label}-${count}-${actionMode}-${seed}-failure.json`,
            JSON.stringify({ g, move, count, seed, actionMode, seat }, null, 2),
          );
          const failure = {
            count,
            seed,
            actionMode,
            seat,
            owner: move.owner,
            controller: !ablation && move.owner === seat ? "Ultron" : "Skynet",
            message: String(e.message),
            commands: g.commands.length,
          };
          report.failures.push(failure);
          writeFileSync(filename, JSON.stringify(report, null, 2) + "\n");
          console.log(JSON.stringify({ failure }));
          if (failure.controller === "Ultron") throw e;
          failed = true;
          break;
        }
      }
      if (failed) continue;
      if (g.phase !== "finished") throw Error("Unfinished game");
      if (JSON.stringify(replayGame(g)) !== JSON.stringify(g))
        throw Error("Replay mismatch");
      const rivals = g.scores
        .filter((s) => s.player !== seat)
        .map((s) => s.total);
      const result = {
        count,
        seed,
        actionMode,
        homeSystems: g.config.homeSystems,
        seat,
        score: g.scores[seat].total,
        rivalScore: Math.max(...rivals),
        margin: g.scores[seat].total - Math.max(...rivals),
        winShare: g.winners.includes(seat) ? 1 / g.winners.length : 0,
        tribes: g.players.map((p) => ({
          seat: p.id,
          ...p.tribe,
          objectiveMet: objectiveProgress(g, p.id).met,
          score: g.scores[p.id].total,
        })),
        commands: g.commands.length,
        seconds: (performance.now() - start) / 1000,
        meanDecisionMs: times.reduce((a, b) => a + b, 0) / times.length,
        maxDecisionMs: Math.max(...times),
      };
      writeFileSync(
        `work/ultron/${label}-${count}-${actionMode}-${seed}.json`,
        JSON.stringify(g),
      );
      report.results.push(result);
      writeFileSync(filename, JSON.stringify(report, null, 2) + "\n");
      console.log(JSON.stringify(result));
    }
report.groups = counts.map((count) => {
  const r = report.results.filter((r) => r.count === count);
  return {
    count,
    games: r.length,
    failed: report.failures.filter((r) => r.count === count).length,
    winRate: r.reduce((n, r) => n + r.winShare, 0) / r.length,
    meanMargin: r.reduce((n, r) => n + r.margin, 0) / r.length,
    objectiveRate:
      r.filter((r) => r.tribes[r.seat].objectiveMet).length / r.length,
  };
});
writeFileSync(filename, JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify(report.groups));
