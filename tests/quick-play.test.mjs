import test from "node:test";
import assert from "node:assert/strict";
import { createQuickGame } from "../work/compiled/quick-play.js";
import { assertInvariants, replayGame } from "./helpers.mjs";

for (const [opponents, skynet, hal] of [
  [1, 1, 0],
  [2, 1, 1],
  [3, 2, 1],
  [4, 2, 2],
  [5, 3, 2],
  [6, 3, 3],
])
  test(`quick play assigns one Human, ${skynet} Skynet and ${hal} HAL opponents`, () => {
    const g = createQuickGame(opponents, () => 0);
    assert.equal(g.players.length, opponents + 1);
    assert.equal(g.players.filter((p) => p.name === "Human Player").length, 1);
    assert.deepEqual(
      g.players
        .filter((p) => p.name.startsWith("Skynet "))
        .map((p) => p.name)
        .sort(),
      Array.from({ length: skynet }, (_, i) => `Skynet ${i + 1}`),
    );
    assert.deepEqual(
      g.players
        .filter((p) => p.name.startsWith("HAL "))
        .map((p) => p.name)
        .sort(),
      Array.from({ length: hal }, (_, i) => `HAL ${i + 1}`),
    );
    for (const p of g.players) {
      assert.equal(g.config.computerPlayers.includes(p.id), p.name !== "Human Player");
      assert.equal(
        g.config.harderComputerPlayers.includes(p.id),
        p.name.startsWith("Skynet "),
      );
    }
    assert.equal(g.config.homeSystems, "normal");
    assert.equal(g.config.techPreset, "random");
    assert.equal(g.config.events, "full");
    assert.equal(g.config.actionMode, "normal");
    assert.equal(g.phase, "homes");
    assertInvariants(g);
    assert.deepEqual(replayGame(g), g);
  });

test("the quick-play shuffle can place Human Player first or last without changing any controller", () => {
  const last = createQuickGame(2, () => 0),
    first = createQuickGame(2, () => 0.999);
  assert.equal(first.players[0].name, "Human Player");
  assert.equal(last.players[2].name, "Human Player");
  assert.deepEqual(first.config.computerPlayers, [1, 2]);
  assert.deepEqual(last.config.computerPlayers, [0, 1]);
  assert.deepEqual(first.config.harderComputerPlayers, [1]);
  assert.deepEqual(last.config.harderComputerPlayers, [0]);
  for (const count of [0, 7, 1.5, NaN])
    assert.throws(() => createQuickGame(count), RangeError);
});
