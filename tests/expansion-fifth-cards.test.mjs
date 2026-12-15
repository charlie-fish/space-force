import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createGame, applyCommand, replayGame, scoreGame, assertInvariants } from "../work/compiled/engine.js";
import { restoreGame } from "../work/compiled/persistence.js";
import { objectiveProgress, objectiveText, animalText } from "../work/compiled/tribes.js";
import { ultronObjectiveValue } from "../work/compiled/computer-ultron.js";

const old = JSON.parse(readFileSync("tests/fixtures/expansion4-dolphin-checkpoint.json"));
function position() {
  const g = JSON.parse(readFileSync("tests/fixtures/expansion5-dolphin-checkpoint.json"));
  const p = g.players.find(p => p.tribe.objective === "fertile");
  assert.ok(p);
  for (const s of g.systems)
    s.planets = [{ id: `${s.id}.test`, capacity: 12, home: false,
      owners: g.players.map(() => 0), blocked: false, x: .5, y: .5, explore: null }];
  return { g, id: p.id };
}
test("expansion.9 Fertile scoring retains three Settlements in four distinct systems, with matching text", () => {
  const { g, id } = position();
  assert.equal(g.content, "tribes-objectives-powers-5");
  assert.equal(g.engine, "2.0.0-expansion.5");
  assert.equal(objectiveText(g, "fertile"), "At least 3 Settlements in each of 4 different systems.");
  const set = amounts => g.systems.forEach((s, i) => s.planets[0].owners[id] = amounts[i] ?? 0);
  g.phase = "finished";
  for (const amounts of [[12], [4, 4, 4], [3, 3, 3, 2]]) {
    set(amounts);
    assert.equal(objectiveProgress(g, id).target, 4);
    assert.equal(objectiveProgress(g, id).met, false);
    assert.equal(scoreGame(g)[id].objective, 0);
  }
  set([3, 3, 3, 3]);
  assert.equal(objectiveProgress(g, id).met, true);
  assert.equal(scoreGame(g)[id].objective, 3);
  assert.match(animalText(g, "dolphins"), /three size-1/);
});
test("Ultron uses the restored four-system target while historical expansion.8 still uses three", () => {
  const { g, id } = position();
  g.phase = "actions";
  g.round = g.roundLimit;
  g.systems[0].planets[0].owners[id] = 3;
  g.systems[1].planets[0].owners[id] = 3;
  const previous = structuredClone(g);
  previous.content = old.content;
  previous.engine = old.engine;
  assert.equal(objectiveProgress(previous, id).target, 3);
  assert.equal(objectiveProgress(g, id).target, 4);
  assert.ok(ultronObjectiveValue(previous, id) > ultronObjectiveValue(g, id));
  previous.systems[2].planets[0].owners[id] = 3;
  assert.equal(objectiveProgress(previous, id).met, true);
  assert.match(objectiveText(previous, "fertile"), /3 different systems/);
});
test("the genuine expansion.8 checkpoint restores, continues and replays exactly with its historical cards", () => {
  assert.deepEqual(restoreGame(structuredClone(old)), old);
  assert.deepEqual(replayGame(old), old);
  assertInvariants(old);
  const fertile = old.players.find(p => p.tribe.objective === "fertile");
  const threat = old.players.find(p => p.tribe.objective === "threatening");
  assert.equal(objectiveProgress(old, fertile.id).target, 3);
  assert.equal(objectiveProgress(old, threat.id).target, 3);
  assert.match(objectiveText(old, "fertile"), /3 different systems/);
  const next = applyCommand(old, old.turn, { type: "plan", system: old.players[old.turn].home });
  assert.equal(next.content, old.content);
  assert.deepEqual(replayGame(next), next);
  const withoutContent = structuredClone(old);
  delete withoutContent.content;
  assert.deepEqual(replayGame(withoutContent), old);
});
