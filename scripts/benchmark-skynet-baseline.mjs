import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import {
  createGame,
  applyCommand,
  replayGame,
} from "../work/compiled/engine.js";
import {
  computerMove,
  computerDecisionOwner,
} from "../tests/fixtures/computer-v4.mjs";

// Paired counterfactual: the candidate's seat also uses the frozen old policy.
const source = process.argv[2] ?? "work/skynet-v5-validation-current.json";
const raw = readFileSync(source);
const candidate = JSON.parse(raw);
const fingerprint = createHash("sha256")
  .update(raw)
  .update(readFileSync("tests/fixtures/computer-v4.mjs"))
  .update(readFileSync("tests/fixtures/computer-v4-search.mjs"))
  .update(readFileSync("tests/fixtures/computer-v4-hard.mjs"))
  .update(readFileSync("work/compiled/engine.js"))
  .update(readFileSync("work/compiled/content.js"))
  .update(readFileSync("work/compiled/events.js"))
  .update(readFileSync("work/compiled/simultaneous.js"))
  .update(readFileSync("work/compiled/migration.js"))
  .update(readFileSync("work/compiled/version.js"))
  .digest("hex");
const checkpointFile = `work/skynet-v5-${candidate.suite}-paired.checkpoint.json`;
const checkpoint = existsSync(checkpointFile)
  ? JSON.parse(readFileSync(checkpointFile, "utf8"))
  : null;
const results =
  checkpoint?.fingerprint === fingerprint ? checkpoint.results : [];
if (results.length)
  console.log(
    JSON.stringify({ resumed: results.length, total: candidate.games }),
  );
for (const scenario of candidate.results.slice(results.length)) {
  const { count, seed, seat, actionMode, techPreset, events } = scenario;
  const ids = Array.from({ length: count }, (_, id) => id);
  let g = createGame(count, seed, [], {
    techPreset,
    events,
    actionMode,
    scenario: "standard",
    computerPlayers: ids,
    harderComputerPlayers: ids,
  });
  for (let n = 0; n < 2500 && g.phase !== "finished"; n++) {
    const owner = computerDecisionOwner(g);
    g = applyCommand(g, owner, computerMove(g, owner).command);
  }
  assert.equal(g.phase, "finished");
  assert.deepEqual(replayGame(g), g);
  const previousMargin =
    g.scores[seat].total -
    Math.max(...g.scores.filter((s) => s.player !== seat).map((s) => s.total));
  const previousShare = g.winners.includes(seat) ? 1 / g.winners.length : 0;
  results.push({
    count,
    seed,
    seat,
    actionMode,
    techPreset,
    events,
    previousScore: g.scores[seat].total,
    previousMargin,
    previousShare,
    candidateScore: scenario.score,
    candidateMargin: scenario.scoreMargin,
    candidateShare: scenario.winShare,
  });
  writeFileSync(
    `${checkpointFile}.tmp`,
    JSON.stringify({ fingerprint, results }),
  );
  renameSync(`${checkpointFile}.tmp`, checkpointFile);
  if (results.length % 12 === 0)
    console.log(
      JSON.stringify({ complete: results.length, total: candidate.games }),
    );
}
const summary = (games) => ({
  games: games.length,
  previousWinShares: games.reduce((n, g) => n + g.previousShare, 0),
  candidateWinShares: games.reduce((n, g) => n + g.candidateShare, 0),
  meanMarginChange:
    games.reduce((n, g) => n + g.candidateMargin - g.previousMargin, 0) /
    games.length,
  meanScoreChange:
    games.reduce((n, g) => n + g.candidateScore - g.previousScore, 0) /
    games.length,
});
const report = {
  candidateSHA256: createHash("sha256").update(raw).digest("hex"),
  suite: candidate.suite,
  baseline: candidate.baseline,
  ...summary(results),
  groups: [...new Set(results.map((r) => r.count))].map((count) => ({
    players: count,
    ...summary(results.filter((r) => r.count === count)),
  })),
  results,
};
writeFileSync(
  `work/skynet-v5-${candidate.suite}-paired.json`,
  JSON.stringify(report, null, 2) + "\n",
);
console.log(JSON.stringify({ ...report, results: undefined }, null, 2));
