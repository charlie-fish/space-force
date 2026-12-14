import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createGame, applyCommand, replayGame, scoreGame, assertInvariants } from "../work/compiled/engine.js";
import { computerMove } from "../work/compiled/computer-expansion.js";
import { restoreGame } from "../work/compiled/persistence.js";
import { fertileRequirements, objectiveProgress, objectiveText } from "../work/compiled/tribes.js";
import { ultronObjectiveValue } from "../work/compiled/computer-ultron.js";

const old = JSON.parse(readFileSync("tests/fixtures/expansion5-dolphin-checkpoint.json"));
function position() {
  let g = createGame(old.players.length, old.seed, [], old.config);
  while (g.phase === "homes") {
    const move = computerMove(g);
    g = applyCommand(g, move.owner, move.command);
  }
  const id = g.players.find(p => p.tribe.objective === "fertile").id;
  for (const s of g.systems) {
    s.revealed = true;
    s.planets = [0, 1].map(i => ({ id: `${s.id}.test${i}`, capacity: 3,
      home: false, owners: g.players.map(() => 0), blocked: false, x: .3 + .4*i, y: .5, explore: null }));
  }
  const set = amounts => g.systems.forEach((s, i) => {
    s.planets[0].owners[id] = Math.min(3, amounts[i] ?? 0);
    s.planets[1].owners[id] = Math.max(0, (amounts[i] ?? 0) - 3);
  });
  return {g, id, set};
}
test("Fertile needs four own Settlements per system in three distinct systems, summing across planets", () => {
  const {g, id, set} = position();
  assert.equal(g.engine, "2.0.0-expansion.9");
  assert.equal(g.content, "tribes-objectives-powers-9");
  assert.deepEqual(fertileRequirements(g), {settlements: 4, systems: 3});
  assert.equal(objectiveText(g, "fertile"), "At least 4 Settlements in each of 3 different systems.");
  g.phase = "finished";
  for (const amounts of [[6,6], [3,3,3,3], [5,4,3], [4,4,3,1]]) {
    set(amounts);
    assert.equal(objectiveProgress(g,id).met, false);
    assert.equal(scoreGame(g)[id].objective, 0);
  }
  set([4,4,3]);
  g.systems[2].planets[1].owners[(id+1)%g.players.length] = 1;
  assert.equal(objectiveProgress(g,id).met, false);
  set([4,4,4]);
  assert.equal(objectiveProgress(g,id).current, 3);
  assert.equal(objectiveProgress(g,id).target, 3);
  assert.equal(objectiveProgress(g,id).met, true);
  assert.equal(scoreGame(g)[id].objective, 3);
});
test("Ultron follows both Fertile thresholds without changing the historical four-system heuristic", () => {
  const {g, id, set} = position();
  g.phase = "actions";
  g.round = g.roundLimit;
  set([4,4,4]);
  let before = structuredClone(g);
  before.engine = old.engine;
  before.content = old.content;
  assert.ok(ultronObjectiveValue(g,id) > ultronObjectiveValue(before,id));
  set([3,3,3,3]);
  before = structuredClone(g);
  before.engine = old.engine;
  before.content = old.content;
  assert.ok(ultronObjectiveValue(before,id) > ultronObjectiveValue(g,id));
  assert.deepEqual(fertileRequirements(before), {settlements: 3, systems: 4});
  assert.equal(objectiveProgress(before,id).met, true);
  assert.equal(objectiveProgress(g,id).met, false);
});
test("the genuine expansion.9 checkpoint preserves its Fertile rule, exact restore, continuation and replay", () => {
  assert.deepEqual(restoreGame(structuredClone(old)), old);
  assert.deepEqual(replayGame(old), old);
  assertInvariants(old);
  const id = old.players.find(p => p.tribe.objective === "fertile").id;
  assert.deepEqual(fertileRequirements(old), {settlements: 3, systems: 4});
  assert.equal(objectiveProgress(old,id).target, 4);
  assert.equal(objectiveText(old,"fertile"), "At least 3 Settlements in each of 4 different systems.");
  const next = applyCommand(old,old.turn,{type: "plan", system: old.players[old.turn].home});
  assert.equal(next.content,old.content);
  assert.deepEqual(replayGame(next),next);
});
