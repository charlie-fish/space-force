import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { createStudyGame } from "../scripts/lib/tribe-study.mjs";
import {
  applyCommand,
  assertInvariants,
  system,
  replayGame,
} from "../work/compiled/engine.js";
import { computerMove } from "../work/compiled/computer-expansion.js";
import { computerObservation } from "../work/compiled/computer.js";
import { ultronCommand } from "../work/compiled/computer-ultron.js";
import { expansionComputerCommand } from "../work/compiled/computer-expansion.js";
import {
  lionTechOptions,
  storkSetupSystems,
  reinforcementSystems,
} from "../work/compiled/expansion-engine.js";
import {
  OBJECTIVE_IDS,
  ANIMAL_IDS,
  objectiveProgress,
  rocketSupply,
} from "../work/compiled/tribes.js";
import {
  lionRotationForStart,
  assignLionRotation,
} from "../work/compiled/lion-rotation.js";
import { restoreGame } from "../work/compiled/persistence.js";
import { CARD_MAP } from "../work/compiled/content.js";
import { harness } from "./ui-harness.mjs";
function position(animal, count = 3, stop = "plan") {
  const animals = [animal, ...ANIMAL_IDS.filter((a) => a !== animal)].slice(
    0,
    count,
  );
  let g = createStudyGame({
    id: "revision",
    count,
    seed: 471,
    homeSystems: "normal",
    actionMode: "normal",
    deal: animals.map((animal, i) => ({ animal, objective: OBJECTIVE_IDS[i] })),
  });
  for (let n = 0; n < 120; n++) {
    if (stop === "homes" && !g.pending) return g;
    if (
      stop === "power" &&
      g.turn === 0 &&
      g.pending?.kind === "animal" &&
      g.pending.stage === "setup"
    )
      return g;
    if (g.phase === "plan") return g;
    const m = computerMove(g);
    g = applyCommand(g, m.owner, m.command);
  }
  throw Error("Setup did not complete");
}
test("revised Objective thresholds apply at every player count, preserving printed-value exclusions", () => {
  for (let count = 2; count <= 7; count++) {
    const g = position("rats", count),
      p = g.players[0];
    for (const [id, target] of [
      ["cautious", 5],
      ["primitive", count <= 3 ? 19 : 16],
      ["sprawling", count <= 3 ? 7 : 10],
      ["threatening", 3],
      ["wealthy", 7],
    ]) {
      p.tribe.objective = id;
      assert.equal(objectiveProgress(g).target, target, `${id}/${count}`);
    }
    assert.equal(rocketSupply(p, g), 45);
    assert.equal(system(g, p.home).ships[0], 4);
  }
});
test("Storks keep three home Ships and allocate three extras only among opponent homes", () => {
  const g = position("storks", 3, "power"),
    p = g.players[0],
    dest = storkSetupSystems(g);
  assert.equal(system(g, p.home).ships[0], 3);
  assert.equal(p.reserve, 34);
  assert.equal(dest.length, 2);
  assert.ok(dest.every((s) => s.id !== p.home));
  assert.throws(
    () => applyCommand(g, 0, { type: "animal", ships: { [p.home]: 3 } }),
    /opponent home systems/,
  );
  const next = applyCommand(g, 0, {
    type: "animal",
    ships: { [dest[0].id]: 1, [dest[1].id]: 2 },
  });
  assert.equal(next.players[0].reserve, 31);
  assert.equal(
    next.systems.reduce((n, s) => n + s.ships[0], 0),
    6,
  );
  assert.ok(reinforcementSystems(next, 0).length > dest.length);
  assertInvariants(next);
});
test("Lions pay the revised ownership cost at every eligible printed value", () => {
  const g = position("lions", 3, "power"),
    seen = new Set();
  for (const tech of lionTechOptions(g)) {
    const cost = Number(CARD_MAP[tech].cost),
      next = applyCommand(g, 0, { type: "animal", tech });
    seen.add(cost);
    assert.equal(
      next.players[0].tribe.lionMarkers,
      cost === 6 ? 1 : cost <= 8 ? 2 : 3,
      tech,
    );
    assert.equal(next.players[0].tribe.lionTech, tech);
    assertInvariants(next);
  }
  assert.deepEqual(
    [...seen].sort((a, b) => a - b),
    [6, 7, 8, 9, 10],
  );
});
test("Ultron Lions preferred groups each stay below one third, with repeatable public decisions and legal alternatives", () => {
  const g = position("lions", 3, "power"),
    totals = [0, 0, 0],
    techs = new Map();
  for (let i = 0; i < 456; i++) {
    const rotation = lionRotationForStart(i);
    totals[rotation]++;
    assert.ok(totals[0] <= Math.floor((i + 1) / 3));
    assert.ok(totals[1] <= Math.floor((i + 1) / 3));
    g.config.ultronLionRotation = rotation;
    const observation = computerObservation(g, 0),
      c = ultronCommand(observation, expansionComputerCommand);
    assert.deepEqual(c, ultronCommand(observation, expansionComputerCommand));
    assert.ok(lionTechOptions(g).includes(c.tech));
    techs.set(c.tech, (techs.get(c.tech) ?? 0) + 1);
  }
  assert.equal(techs.get("tech.government-incentives"), 152);
  assert.equal(techs.size, 3);
  assert.ok([...techs.values()].every((n) => n <= 153));
  const values = new Map(),
    storage = {
      getItem: (k) => values.get(k) ?? null,
      setItem: (k, v) => values.set(k, v),
    };
  delete g.config.ultronLionRotation;
  assignLionRotation(g, storage);
  assert.equal(g.config.ultronLionRotation, 2);
  assignLionRotation(g, storage);
  assert.equal(values.get("ultron-lion-starts"), "1");
  delete g.config.ultronLionRotation;
  assignLionRotation(g, storage);
  assert.equal(values.get("ultron-lion-starts"), "2");
});
test("Dolphins get an explanatory refusal for central Adams, in both engine and Status Box", () => {
  const g = position("dolphins", 7, "homes"),
    central = g.systems.find((s) => s.template === "system.adams");
  assert.ok(central);
  assert.equal(central.q, 0);
  assert.equal(central.r, 0);
  assert.throws(
    () => applyCommand(g, 0, { type: "home", system: central.id }),
    /Dolphins must choose a home system on the edge/,
  );
  g.config.computerPlayers = [];
  g.config.ultronComputerPlayers = [];
  const h = harness();
  try {
    h.app.setGame(g);
    h.click(`#galaxy .system[data-system="${central.id}"]`);
    assert.match(
      h.root.querySelector("#status-box").textContent,
      /Dolphins must choose a home system on the edge/,
    );
    assert.equal(
      h.root.querySelector('[data-action="choose-home"]').disabled,
      true,
    );
  } finally {
    h.close();
  }
});
test("archived expansion games keep original Objective targets, Rats supply, Dolphin layout and exact replay", () => {
  const lines = gunzipSync(
    readFileSync("catalog/expansion/ultron-2/games.jsonl.gz"),
  )
    .toString()
    .trim()
    .split("\n");
  const record = lines
    .map((x) => JSON.parse(x))
    .find((r) => r.final.players.some((p) => p.tribe.animal === "rats"));
  const old = record.final,
    p = old.players.find((p) => p.tribe.animal === "rats");
  assert.equal(rocketSupply(p, old), 50);
  for (const [id, target] of [
    ["cautious", 6],
    ["primitive", old.players.length <= 3 ? 20 : 16],
    ["sprawling", old.players.length === 2 ? 7 : 10],
    ["threatening", old.players.length === 2 ? 2 : 3],
    ["wealthy", old.players.length === 2 ? 10 : 6],
  ]) {
    const copy = structuredClone(old);
    copy.players[p.id].tribe.objective = id;
    assert.equal(objectiveProgress(copy, p.id).target, target);
  }
  // Standard exports retain their historical engine/content identities; study
  // deals have their own reproduction harness rather than ordinary replayGame.
  const checkpoint = JSON.parse(
    readFileSync("tests/fixtures/expansion1-dolphin-checkpoint.json"),
  );
  assert.deepEqual(restoreGame(checkpoint), checkpoint);
  assert.deepEqual(replayGame(checkpoint), checkpoint);
});
