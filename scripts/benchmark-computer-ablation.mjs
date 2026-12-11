// Offline paired experiment. Never imported by the game or online service.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import {
  createGame,
  applyCommand,
  replayGame,
} from "../work/compiled/engine.js";
import { computerMove as easier } from "../tests/fixtures/computer-v3.mjs";

const source = readFileSync("work/compiled/computer.js", "utf8");
const tactics = readFileSync("work/compiled/computer-hard.js", "utf8");
const keep = "const keep = isFinalRound(g) ? 1 : 3;";
assert.ok(
  tactics.includes(keep),
  "Recheck the ablation against the current policy.",
);
writeFileSync(
  "work/compiled/computer-hard-no-funding.mjs",
  tactics.replace(keep, "const keep = Number.POSITIVE_INFINITY;"),
);
writeFileSync(
  "work/compiled/computer-no-funding.mjs",
  source
    .replace(
      'from "./computer-hard.js"',
      'from "./computer-hard-no-funding.mjs"',
    )
    .replace("return [0, 1, 2, 3];", "return [0];"),
);
const { computerMove, computerDecisionOwner } =
  await import("../work/compiled/computer-no-funding.mjs");
const reference = JSON.parse(
  readFileSync("tests/fixtures/computer-v4-validation.json", "utf8"),
);
const hash = (s) => createHash("sha256").update(s).digest("hex");
assert.equal(
  reference.compiledSHA256["work/compiled/computer.js"],
  hash(source),
);
assert.equal(
  reference.compiledSHA256["work/compiled/computer-hard.js"],
  hash(tactics),
);
// Predetermined cells; not selected by whether the full controller won.
const cases = reference.results.filter(
  (r) =>
    [2, 4, 6].includes(r.count) && ["random", "family"].includes(r.techPreset),
);
const results = [];
for (const full of cases) {
  const { count, seed, seat, techPreset, events, actionMode } = full;
  let g = createGame(count, seed, [], {
    techPreset,
    events,
    actionMode,
    scenario: "standard",
    computerPlayers: Array.from({ length: count }, (_, id) => id),
    harderComputerPlayers: [seat],
  });
  for (let n = 0; n < 2500 && g.phase !== "finished"; n++) {
    const owner = computerDecisionOwner(g);
    const move = (owner === seat ? computerMove : easier)(g, owner);
    g = applyCommand(g, owner, move.command);
  }
  assert.equal(g.phase, "finished");
  assert.deepEqual(replayGame(g), g);
  results.push({
    count,
    seed,
    seat,
    techPreset,
    events,
    actionMode,
    fullScore: full.score,
    fullWinShare: full.winShare,
    noFundingScore: g.scores[seat].total,
    noFundingWinShare: g.winners.includes(seat) ? 1 / g.winners.length : 0,
  });
  if (results.length % 6 === 0)
    console.log(
      JSON.stringify({ complete: results.length, total: cases.length }),
    );
}
const sum = (key) => results.reduce((n, r) => n + r[key], 0);
const report = {
  intervention:
    "Disable only the harder controller's optional surplus-sacrifice variants. All other policies and easier opponents unchanged.",
  application: reference.application,
  baselineCommit: reference.baselineCommit,
  sourceSHA256: reference.sourceSHA256,
  compiledSHA256: reference.compiledSHA256,
  games: results.length,
  fullWinShare: sum("fullWinShare"),
  noFundingWinShare: sum("noFundingWinShare"),
  meanFullScore: sum("fullScore") / results.length,
  meanNoFundingScore: sum("noFundingScore") / results.length,
  results,
};
writeFileSync(
  "work/computer-v4-funding-ablation.json",
  JSON.stringify(report, null, 2) + "\n",
);
console.log(JSON.stringify({ ...report, results: undefined }, null, 2));
