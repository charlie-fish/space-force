import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import {
  createGame,
  applyCommand,
  assertInvariants,
  replayGame,
} from "../work/compiled/engine.js";
import {
  computerMove,
  computerDecisionOwner,
} from "../work/compiled/computer-expansion.js";
import { restoreGame } from "../work/compiled/persistence.js";
import { RELEASE_VERSION } from "../work/compiled/version.js";
const output = "work/expansion-playtests";
mkdirSync(output, { recursive: true });
const cases = [];
for (let count = 2; count <= 7; count++)
  for (const actionMode of ["normal", "simultaneous"])
    cases.push({ count, actionMode, seed: 3 });
cases.push(
  { count: 5, actionMode: "simultaneous", seed: 2 },
  { count: 7, actionMode: "normal", seed: 0 },
  { count: 3, actionMode: "normal", seed: 1, harder: true },
);
const records = [];
for (const c of cases) {
  const seats = Array.from({ length: c.count }, (_, i) => i),
    config = {
      edition: "expansion",
      actionMode: c.actionMode,
      homeSystems: c.seed % 2 ? "symmetrical" : "normal",
      techPreset: "random",
      scenario: "standard",
      events: "full",
      computerPlayers: seats,
      ...(c.harder ? { harderComputerPlayers: seats } : {}),
    };
  let game = createGame(c.count, c.seed, [], config),
    checkpoint;
  const label = `${c.count}-${c.actionMode}-${c.seed}${c.harder ? "-skynet" : ""}`;
  try {
    for (let steps = 0; game.phase !== "finished" && steps < 2500; steps++) {
      if (!checkpoint && game.round >= 2) {
        checkpoint = structuredClone(game);
        assert.deepEqual(restoreGame(checkpoint), game);
      }
      const move = computerMove(game, computerDecisionOwner(game));
      assert.ok(move);
      game = applyCommand(game, move.owner, move.command);
    }
    assert.equal(game.phase, "finished");
    assertInvariants(game);
    assert.deepEqual(replayGame(game), game);
    const record = {
      version: RELEASE_VERSION,
      synthetic: true,
      purpose:
        "Rules, completion, conservation, restore and replay; not balance evidence",
      ...c,
      config,
      revision: game.revision,
      tribes: game.players.map((p) => p.tribe),
      scores: game.scores,
      winners: game.winners,
      sha256: createHash("sha256").update(JSON.stringify(game)).digest("hex"),
    };
    records.push(record);
    writeFileSync(
      `${output}/${label}.json`,
      JSON.stringify({ record, checkpoint, game }),
    );
    console.log(
      `${label}: ${game.revision} commands; completion, conservation, restore and exact replay passed`,
    );
  } catch (error) {
    writeFileSync(
      `${output}/FAILED-${label}.json`,
      JSON.stringify({ c, config, game }, null, 2),
    );
    throw error;
  }
}
writeFileSync(
  `${output}/summary.json`,
  JSON.stringify(
    { version: RELEASE_VERSION, synthetic: true, records },
    null,
    2,
  ) + "\n",
);
