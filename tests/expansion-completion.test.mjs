import test from "node:test";
import assert from "node:assert/strict";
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
for (const [count, actionMode, seed] of [
  [2, "normal", 3],
  [7, "simultaneous", 3],
  [5, "simultaneous", 2],
])
  test(`${count}-player ${actionMode} expansion completes, conserves every rocket, restores and exactly replays`, () => {
    let g = createGame(count, seed, [], {
        edition: "expansion",
        actionMode,
        homeSystems: seed % 2 ? "symmetrical" : "normal",
        techPreset: "random",
        scenario: "standard",
        events: "full",
        computerPlayers: Array.from({ length: count }, (_, i) => i),
      }),
      restored = false;
    for (let i = 0; g.phase !== "finished" && i < 2500; i++) {
      if (!restored && g.pending?.kind === "sparkly") {
        assert.deepEqual(restoreGame(structuredClone(g)), g);
        restored = true;
      }
      const move = computerMove(g, computerDecisionOwner(g));
      assert.ok(move);
      g = applyCommand(g, move.owner, move.command);
    }
    assert.equal(g.phase, "finished");
    assertInvariants(g);
    assert.deepEqual(restoreGame(structuredClone(g)), g);
    assert.deepEqual(replayGame(g), g);
    assert.ok(g.scores.every((s) => s.objective === 0 || s.objective === 3));
  });
