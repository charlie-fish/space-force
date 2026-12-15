import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  createGame,
  applyCommand,
  replayGame,
  assertInvariants,
  scoreGame,
  system,
  production,
} from "../work/compiled/engine.js";
import { computerMove } from "../work/compiled/computer-expansion.js";
import {
  objectiveProgress,
  objectiveText,
  animalText,
} from "../work/compiled/tribes.js";
import { restoreGame } from "../work/compiled/persistence.js";
import { ART } from "../work/compiled/content.js";
import { ultronObjectiveValue } from "../work/compiled/computer-ultron.js";
const old = JSON.parse(
  readFileSync("tests/fixtures/expansion3-dolphin-checkpoint.json"),
);
function setup(historical = false) {
  if (historical)
    return JSON.parse(readFileSync("tests/fixtures/expansion4-dolphin-checkpoint.json"));
  let g = createGame(old.players.length, old.seed, [], old.config);
  while (g.phase === "homes") {
    const m = computerMove(g);
    g = applyCommand(g, m.owner, m.command);
  }
  return g;
}
function setObjective(g, id) {
  const p = g.players[0],
    other = g.players.find((q) => q.id !== 0 && q.tribe.objective === id);
  if (other) other.tribe.objective = p.tribe.objective;
  p.tribe.objective = id;
}
test("expansion.8 Fertile retains three settlements in each of three distinct systems, rather than nine anywhere", () => {
  const g = setup(true);
  setObjective(g, "fertile");
  for (const s of g.systems) {
    s.planets = [
      {
        id: `${s.id}.test`,
        capacity: 12,
        home: false,
        owners: [0, 0, 0],
        blocked: false,
        x: 0.5,
        y: 0.5,
        explore: null,
      },
    ];
  }
  const set = (amounts) => {
    g.systems.forEach((s, i) => (s.planets[0].owners[0] = amounts[i] ?? 0));
  };
  set([4, 4, 1]);
  assert.equal(objectiveProgress(g, 0).met, false);
  set([9]);
  assert.equal(objectiveProgress(g, 0).met, false);
  set([3, 3, 2]);
  assert.equal(objectiveProgress(g, 0).met, false);
  set([3, 3, 3]);
  assert.equal(objectiveProgress(g, 0).target, 3);
  assert.equal(objectiveProgress(g, 0).met, true);
  g.phase = "finished";
  assert.equal(scoreGame(g)[0].objective, 3);
});
test("Ultron retains expansion.8's three-system Fertile progress and expansion.7's four-system target", () => {
  const g = setup(true);
  setObjective(g, "fertile");
  g.round = g.roundLimit;
  g.phase = "actions";
  for (const s of g.systems)
    s.planets = [
      {
        id: `${s.id}.test`,
        capacity: 12,
        home: false,
        owners: [0, 0, 0],
        blocked: false,
        x: 0.5,
        y: 0.5,
        explore: null,
      },
    ];
  g.systems[0].planets[0].owners[0] = 3;
  g.systems[1].planets[0].owners[0] = 3;
  const value = ultronObjectiveValue(g, 0);
  const previous = structuredClone(g);
  previous.engine = "2.0.0-expansion.3";
  previous.content = "tribes-objectives-powers-3";
  assert.ok(value > ultronObjectiveValue(previous, 0));
  assert.equal(objectiveProgress(previous, 0).target, 4);
});
test("new Dolphin games restore the approved three-planet graphic, geometry and normal system rules", () => {
  const g = setup(),
    d = g.systems.find((s) => s.role === "dolphin");
  assert.equal(g.config.dolphinArtwork, "three-planets");
  assert.equal(d.template, "system.dolphin-v2");
  assert.equal(d.planets.length, 3);
  assert.deepEqual(
    d.planets.map((p) => [p.capacity, p.home]),
    [
      [1, false],
      [1, false],
      [1, false],
    ],
  );
  assert.equal(ART.systems[d.template].image, "./art/systems/dolphin-v2.webp");
  assert.equal(ART.systems[d.template].fixedWarps.length, 1);
  assert.equal(ART.systems[d.template].fixedBlackHoles.length, 0);
  assertInvariants(g);
  assert.deepEqual(replayGame(g), g);
  assert.match(animalText(g, "dolphins"), /three size-1/);
  const p = g.players.find((p) => p.tribe.objective === "threatening");
  assert.equal(objectiveProgress(g, p.id).target, 3);
});
test("the genuine expansion.7 checkpoint keeps two Dolphin planets, four-system Fertile and four-Ship Threatening, with exact continuation and replay", () => {
  assert.equal(old.content, "tribes-objectives-powers-3");
  assert.equal(old.systems.find((s) => s.role === "dolphin").planets.length, 2);
  assert.deepEqual(restoreGame(structuredClone(old)), old);
  assert.deepEqual(replayGame(old), old);
  const fertile = old.players.find((p) => p.tribe.objective === "fertile"),
    threat = old.players.find((p) => p.tribe.objective === "threatening");
  assert.equal(objectiveProgress(old, fertile.id).target, 4);
  assert.equal(objectiveProgress(old, threat.id).target, 4);
  assert.match(objectiveText(old, "fertile"), /4 different systems/);
  assert.match(animalText(old, "dolphins"), /two size-1/);
  const next = applyCommand(old, old.turn, {
    type: "plan",
    system: old.players[old.turn].home,
  });
  assert.equal(next.content, old.content);
  assert.equal(
    next.systems.find((s) => s.role === "dolphin").planets.length,
    2,
  );
  assert.deepEqual(replayGame(next), next);
});
