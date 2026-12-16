import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createGame, applyCommand, replayGame, assertInvariants, scoreGame, system } from "../work/compiled/engine.js";
import { objectiveText, objectiveProgress, fertileRequirements, animalText } from "../work/compiled/tribes.js";
import { migrationPlan } from "../work/compiled/migration.js";
import { restoreGame } from "../work/compiled/persistence.js";
import { computerObservation } from "../work/compiled/computer.js";
import { ultronCommand } from "../work/compiled/computer-ultron.js";
import { harness } from "./ui-harness.mjs";

const checkpoint = JSON.parse(readFileSync("tests/fixtures/expansion7-checkpoint.json"));
const migration = JSON.parse(readFileSync("tests/fixtures/expansion7-elephant-migration.json"));
const copyOnly = JSON.parse(readFileSync("tests/fixtures/expansion8-elephant-migration.json"));
const step = (g, c) => applyCommand(g, g.turn, c);
function currentMigration(selector = 0) {
  let g = structuredClone(copyOnly);
  assert.equal(g.pending?.animal, "elephants");
  if (selector !== 0) {
    g.activeEvent.owner = selector;
    g.auction.winner = selector;
  }
  return g;
}
const totals = (g) => g.players.map((p) => g.systems.flatMap((s) => s.planets).reduce((n, q) => n + q.owners[p.id], 0));
function relocate(g, ids, owner) {
  const planets = ids.flatMap((id) => system(g, id).planets);
  for (const from of planets.filter((p) => p.owners[owner] > 0))
    for (const to of planets.filter((p) => p !== from && !p.blocked && p.owners.reduce((a, b) => a + b, 0) < p.capacity)) {
      const placements = Object.fromEntries(planets.map((p) => [p.id, p.owners.slice()]));
      placements[from.id][owner]--;
      placements[to.id][owner]++;
      migrationPlan(g, ids, placements);
      return placements;
    }
  throw Error("No valid test relocation");
}

test("Wealthy needs seven Credits at every count; old saves retain seven and eight-Ship/four-per-three rules", () => {
  for (let n = 2; n <= 7; n++) {
    const g = createGame(n, 20, [], { ...checkpoint.config, computerPlayers: [], hardComputerPlayers: [], ultronComputerPlayers: [] });
    assert.equal(g.engine, "2.2.0");
    assert.equal(g.content, "tribes-objectives-powers-12");
    g.phase = "finished";
    const p = g.players[0];
    p.tribe.objective = "wealthy";
    assert.equal(objectiveText(g, "wealthy"), "At least 7 Credits.");
    const before = structuredClone(g);
    before.engine = checkpoint.engine;
    before.content = checkpoint.content;
    assert.equal(objectiveText(before, "wealthy"), "At least 7 Credits.");
    for (const credits of [5, 6, 7]) {
      p.credits = credits;
      before.players[0].credits = credits;
      assert.equal(objectiveProgress(g, 0).met, credits >= 7);
      assert.equal(scoreGame(g)[0].objective, credits >= 7 ? 3 : 0);
      assert.equal(objectiveProgress(before, 0).met, credits >= 7);
    }
    for (const game of [g, before]) {
      assert.deepEqual(fertileRequirements(game), { settlements: 4, systems: 3 });
      for (const objective of ["economical", "sprawling"]) {
        game.players[0].tribe.objective = objective;
        assert.equal(objectiveProgress(game, 0).target, 8);
      }
    }
  }
});

test("selecting Elephants get two independent complete Migrations; ownership, rocket supply and exact replay are conserved", () => {
  let g = currentMigration();
  const before = structuredClone(g), allTotals = totals(g), reserve = g.players[0].reserve;
  assert.throws(() => step(g, { type: "animal", mode: "ignore" }), /additional Migration/);
  assert.deepEqual(g, before);
  g = step(g, { type: "animal", mode: "apply" });
  assert.equal(g.players[0].reserve, reserve - 1);
  assert.equal(g.players[0].tribe.tokens, 1);
  assert.equal(g.turn, 0);
  assert.deepEqual(g.eventFlow.queue, [0]);
  const first = [g.players[0].home, g.players[1].home];
  g = step(g, { type: "eventChoice", systems: first, settlements: relocate(g, first, 1) });
  assert.equal(g.pending?.kind, "eventChoice");
  assert.equal(g.turn, 0);
  const second = [g.players[1].home, g.players[2].home];
  g = step(g, { type: "eventChoice", systems: second, settlements: relocate(g, second, 2) });
  assert.equal(g.phase, "tech");
  assert.deepEqual(totals(g), allTotals);
  assert.equal(g.players[0].tribe.tokens, 1);
  assertInvariants(g);
  assert.deepEqual(replayGame(g), g);
});

test("non-selecting Elephants get their own Migration in player order; declining does not protect Settlements", () => {
  for (const usePower of [false, true]) {
    let g = currentMigration(1);
    const reserve = g.players[0].reserve;
    g = step(g, { type: "animal", mode: usePower ? "apply" : "normal" });
    assert.equal(g.turn, usePower ? 0 : 1);
    assert.deepEqual(g.eventFlow.queue, usePower ? [1] : []);
    const pair = [g.players[0].home, g.players[1].home];
    g = step(g, { type: "eventChoice", systems: pair, settlements: relocate(g, pair, 0) });
    if (usePower) {
      assert.equal(g.turn, 1);
      assert.equal(g.pending?.kind, "eventChoice");
      g = step(g, { type: "eventChoice", systems: [g.players[1].home, g.players[2].home] });
    }
    assert.equal(g.phase, "tech");
    assert.equal(g.players[0].reserve, reserve - Number(usePower));
    assert.equal(g.players[0].tribe.tokens, Number(usePower));
    assertInvariants(g);
  }
});

test("Migration power UI explains the full copy and clears the pair between successive resolutions for one Elephant", () => {
  const h = harness(), g = currentMigration();
  g.config.computerPlayers = [];
  h.app.setGame(g);
  assert.match(h.root.textContent, /additional Migration/);
  assert.match(h.root.textContent, /all players['’] Settlements/);
  assert.equal(h.root.querySelector('[data-action="animal-mode"][data-mode="ignore"]'), null);
  h.click('[data-action="animal-mode"][data-mode="apply"]');
  for (const p of g.players.slice(0, 2)) h.click(`[data-action="event-system"][data-system-id="${p.home}"]`);
  assert.equal(h.root.querySelector('[data-action="commit-event-effect"]').disabled, false);
  const revision = h.app.getGame().revision;
  h.click('[data-action="commit-event-effect"]');
  assert.match(h.root.querySelector('.modal').textContent, /leaves every Settlement in its current location/);
  assert.equal(h.app.getGame().revision, revision);
  h.click('[data-action="confirm-command"]');
  assert.equal(h.app.getGame().pending?.kind, "eventChoice");
  assert.match(h.root.textContent, /0\/2 selected/);
  assert.equal(h.root.querySelector('[data-action="commit-event-effect"]').disabled, true);
  h.close();
});

test("Ultron can copy Migration as selector or rival using public information; old Migration decisions stay historical", () => {
  for (const selector of [0, 1]) {
    const g = currentMigration(selector);
    const decide = (game) => ultronCommand(computerObservation(game, 0), () => ({ type: "animal", mode: "normal" }));
    assert.deepEqual(decide(g), { type: "animal", mode: "apply" });
    const changed = structuredClone(g);
    changed.seed = 999;
    changed.rng = 999;
    changed.events.reverse();
    assert.deepEqual(decide(changed), decide(g));
    for (const s of changed.systems)
      for (const planet of s.planets) planet.owners.fill(0);
    assert.deepEqual(decide(changed), { type: "animal", mode: "normal" });
    g.content = migration.content;
    g.engine = migration.engine;
    assert.deepEqual(decide(g), { type: "animal", mode: "normal" });
  }
});

test("genuine expansion.11 checkpoints preserve their old text, Migration opt-out, continuation and exact replay", () => {
  for (const old of [checkpoint, migration]) {
    assert.deepEqual(restoreGame(structuredClone(old)), old);
    assert.deepEqual(replayGame(old), old);
    assertInvariants(old);
  }
  const continued = step(checkpoint, { type: "plan", system: checkpoint.players[checkpoint.turn].home });
  assert.deepEqual(replayGame(continued), continued);
  assert.doesNotMatch(animalText(migration, "elephants"), /additional Migration/);
  const applied = step(migration, { type: "animal", mode: "apply" });
  assert.deepEqual(applied.eventFlow.queue, []);
  assert.deepEqual(replayGame(applied), applied);
  const ignored = step(migration, { type: "animal", mode: "ignore" });
  assert.equal(ignored.phase, "tech");
  assert.deepEqual(replayGame(ignored), ignored);
  ignored.pending = { kind: "eventChoice", event: "event.migration" };
  const ids = [ignored.players[0].home, ignored.players[1].home];
  assert.throws(() => relocate(ignored, ids, 0), /Elephants/);
});
