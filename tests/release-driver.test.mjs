import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyCommand, replayGame } from "../work/compiled/engine.js";
import { GAME_CONTENT } from "../work/compiled/version.js";
import { multiculturalTargets } from "../work/compiled/events.js";
import { humanTestCommand } from "./computer-driver.mjs";

test("the online human test driver explicitly targets Multicultural Tension without changing real controllers", () => {
  const old = JSON.parse(readFileSync("tests/fixtures/v4-base-multicultural.json"));
  const game = replayGame({ ...old, content:GAME_CONTENT });
  game.config.computerPlayers = [1,2];
  const before = JSON.stringify(game);
  const command = humanTestCommand(game, 0);
  assert.equal(command.type, "eventChoice");
  assert.ok(multiculturalTargets(game).some(option => option.system === command.system));
  assert.equal(JSON.stringify(game), before);
  const after = applyCommand(game, 0, command);
  assert.ok(after.revision > game.revision);
  assert.deepEqual(game.config.computerPlayers, [1,2]);
});
