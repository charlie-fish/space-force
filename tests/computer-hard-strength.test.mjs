import { LEGACY_BASE_ENGINE, LEGACY_BASE_CONTENT } from "../work/compiled/version.js";
import test from "node:test";
import assert from "node:assert/strict";
import { createGame, applyCommand, replayGame } from "./helpers.mjs";
import {
  computerMove,
  computerDecisionOwner,
} from "../work/compiled/computer.js";
import { computerMove as easier } from "./fixtures/computer-v3.mjs";

test("Computer (Skynet) exceeds the easier opponent's equal-seat win share across all development maps and seat swaps", () => {
  for (const count of [2, 4]) {
    let wins = 0,
      games = 0,
      margin = 0;
    for (const actionMode of ["normal", "simultaneous"])
      for (const seed of [173, 281, 397])
        for (let seat = 0; seat < count; seat++) {
          let g = historicalGame(count, seed, [], {
            techPreset: "random",
            events: "full",
            scenario: "standard",
            actionMode,
            computerPlayers: Array.from({ length: count }, (_, id) => id),
            harderComputerPlayers: [seat],
          });
          for (let n = 0; n < 2500 && g.phase !== "finished"; n++) {
            const owner = computerDecisionOwner(g),
              move = (owner === seat ? computerMove : easier)(g, owner);
            g = applyCommand(g, owner, move.command);
          }
          assert.equal(g.phase, "finished");
          assert.deepEqual(replayGame(g), g);
          games++;
          if (g.winners.includes(seat)) wins += 1 / g.winners.length;
          margin +=
            g.scores[seat].total -
            Math.max(
              ...g.scores.filter((s) => s.player !== seat).map((s) => s.total),
            );
        }
    assert.ok(
      wins > games / count,
      `${count} players: only ${wins}/${games} win share`,
    );
    if (count === 2)
      assert.ok(margin > 0, `Two-player cumulative margin ${margin}`);
  }
});

// The frozen comparison policies predate the selectable opponent-home rule.
function historicalGame(...args) {
  const game = createGame(...args);
  game.engine = LEGACY_BASE_ENGINE;
  game.content = LEGACY_BASE_CONTENT;
  return game;
}
