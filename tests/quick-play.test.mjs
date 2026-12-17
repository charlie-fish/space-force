import test from "node:test";
import assert from "node:assert/strict";
import { createQuickGame } from "../work/compiled/quick-play.js";
import { assertInvariants, replayGame } from "./helpers.mjs";

for (const opponents of [1, 2, 3, 4, 5, 6])
  test(`quick play assigns one Human and ${opponents} randomly selected named computer opponents`, () => {
    const draws = Array.from({ length: opponents }, (_, i) => [0, 0.5, 0.999][i % 3]);
    const g = createQuickGame(opponents, () => draws.shift() ?? 0);
    assert.equal(g.players.length, opponents + 1);
    assert.equal(g.players.filter((p) => p.name === "Human Player").length, 1);
    assert.deepEqual(
      g.players
        .filter((p) => p.name !== "Human Player")
        .map((p) => p.name)
        .sort(),
      ["HAL 1", "Skynet 1", "Ultron 1", "HAL 2", "Skynet 2", "Ultron 2"].slice(0, opponents).sort(),
    );
    for (const p of g.players) {
      assert.equal(g.config.computerPlayers.includes(p.id), p.name !== "Human Player");
      assert.equal(
        g.config.harderComputerPlayers.includes(p.id),
        p.name.startsWith("Skynet "),
      );
      assert.equal(
        g.config.ultronComputerPlayers.includes(p.id),
        p.name.startsWith("Ultron "),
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
  assert.deepEqual(first.config.harderComputerPlayers, []);
  assert.deepEqual(last.config.harderComputerPlayers, []);
  assert.deepEqual(first.config.ultronComputerPlayers, [1, 2]);
  assert.deepEqual(last.config.ultronComputerPlayers, []);
  assert.deepEqual(first.players.map(p => p.name), ["Human Player", "Ultron 1", "Ultron 2"]);
  assert.deepEqual(last.players.map(p => p.name), ["HAL 1", "HAL 2", "Human Player"]);
  for (const count of [0, 7, 1.5, NaN])
    assert.throws(() => createQuickGame(count), RangeError);
});
