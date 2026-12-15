import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createGame, applyCommand, replayGame, system, settlementSpace } from "../work/compiled/engine.js";
import { restoreGame } from "../work/compiled/persistence.js";
import { multiculturalTargets, elephantEventModes } from "../work/compiled/events.js";
import { startElephantDecisions } from "../work/compiled/expansion-engine.js";
import { GAME_CONTENT, EXPANSION_CONTENT } from "../work/compiled/version.js";
import { computerMove } from "../work/compiled/computer-expansion.js";
import { OnlineService } from "../work/compiled/online/service.js";
import { sqliteStore } from "../server/sqlite.mjs";
import { fixture, credits } from "./helpers.mjs";
import { harness } from "./ui-harness.mjs";

const oldBase = JSON.parse(readFileSync("tests/fixtures/v4-base-multicultural.json"));
const oldElephant = JSON.parse(readFileSync("tests/fixtures/v4-elephant-selector-migration.json"));
const currentBase = () => replayGame({ ...oldBase, content: GAME_CONTENT });
const step = (g, command) => applyCommand(g, g.turn, command);
function elephant(event = "migration", selector = 0) {
  const g = replayGame({ ...oldElephant, content: EXPANSION_CONTENT });
  g.activeEvent.id = `event.${event}`;
  g.activeEvent.owner = selector;
  g.eventFlow.event = g.activeEvent.id;
  g.expansion.selectingEvent = g.activeEvent.id;
  return g;
}

test("Multicultural Tension selects either opponent home, rejects other systems and respects capacity", () => {
  for (const opponent of [1, 2]) {
    const g = currentBase(), home = system(g, g.players[opponent].home);
    const planet = home.planets.find(q => q.home), before = planet.owners[0];
    assert.equal(multiculturalTargets(g).length, 2);
    const after = step(g, { type: "eventChoice", system: home.id });
    assert.equal(system(after, home.id).planets.find(q => q.home).owners[0], before + 1);
    assert.deepEqual(replayGame(after), after);
  }
  const g = currentBase();
  for (const id of [g.players[0].home, g.systems.find(s => s.role === "hidden").id])
    assert.throws(() => step(g, { type: "eventChoice", system: id }), /opponent's home/);
  assert.throws(() => step(g, { type: "eventChoice" }), /opponent's home/);
  const home = system(g, g.players[2].home), planet = home.planets.find(q => q.home);
  const extra = settlementSpace(g, planet);
  planet.owners[2] += extra; g.players[2].reserve -= extra;
  const after = step(g, { type: "eventChoice", system: home.id });
  assert.equal(system(after, home.id).planets.find(q => q.home).owners[0], 0);
});

test("all three shipped computers choose a legal explicit Multicultural Tension target", () => {
  for (const difficulty of ["easier", "harder", "ultron"]) {
    const g = currentBase();
    g.config.computerPlayers = [0];
    g.config.harderComputerPlayers = difficulty === "harder" ? [0] : [];
    g.config.ultronComputerPlayers = difficulty === "ultron" ? [0] : [];
    const move = computerMove(g);
    assert.ok(multiculturalTargets(g).some(o => o.system === move.command.system));
    step(g, move.command);
  }
});

test("board Event selection highlights and confirms a home while preserving the option order and scroll", () => {
  const h = harness();
  try {
    const g = currentBase(); g.config.computerPlayers = [];
    h.app.setGame(g);
    const order = () => [...h.root.querySelectorAll('[data-action="event-system"]')].map(el => el.dataset.systemId);
    const original = order(), target = original.at(-1);
    h.root.querySelector(".feature-options").scrollLeft = 83;
    h.click(`#galaxy .system[data-system="${target}"]`);
    assert.deepEqual(order(), original);
    assert.equal(h.root.querySelector(`[data-action="event-system"][data-system-id="${target}"]`).getAttribute("aria-pressed"), "true");
    assert.equal(h.root.querySelector(".feature-options").scrollLeft, 83);
    assert.equal(h.app.getGame().revision, g.revision);
    h.root.querySelector(`#galaxy .system[data-system="${target}"]`).dispatchEvent(new h.window.MouseEvent("dblclick", { bubbles: true }));
    assert.ok(h.app.getGame().revision > g.revision);
    assert.equal(system(h.app.getGame(), target).planets.find(q => q.home).owners[0], 1);
  } finally { h.close(); }
});

test("Tech system selection preserves every option's position and horizontal scroll", () => {
  const h = harness();
  try {
    let g = fixture(); g.phase = "tech"; credits(g, 0, 12);
    g = step(g, { type: "buy", tech: "tech.disruptor" });
    h.app.setGame(g);
    const order = () => [...h.root.querySelectorAll('[data-action="feature-option"]')].map(el => el.dataset.systemId);
    const original = order(), target = original.at(-1);
    h.root.querySelector(".feature-options").scrollLeft = 67;
    h.click(`#galaxy .system[data-system="${target}"]`);
    assert.deepEqual(order(), original);
    assert.equal(h.root.querySelector(`[data-action="feature-option"][data-system-id="${target}"]`).getAttribute("aria-pressed"), "true");
    assert.equal(h.root.querySelector(".feature-options").scrollLeft, 67);
  } finally { h.close(); }
});

test("an enabled Newt destination can be changed on the board without replacing the selected action stack", () => {
  let g, seed = 0;
  do { g = createGame(3, seed++, [], { edition:"expansion", techPreset:"family", scenario:"standard", events:"full" }); }
  while (g.players[0].tribe.animal !== "newts");
  for (let i = 0; g.phase === "homes" && i < 100; i++) {
    const move = computerMove(g, g.turn); g = applyCommand(g, move.owner, move.command);
  }
  g.phase = "actions"; g.turn = 0; g.pending = null; g.context = null;
  for (const p of g.players) p.unplaced = 0;
  for (const s of g.systems) s.tokens = [];
  const source = g.players[0].home, first = g.players[1].home, second = g.players[2].home;
  system(g, source).tokens = [0]; system(g, first).tokens = [1,2];
  const h = harness();
  try {
    h.app.setGame(g);
    h.click(`#galaxy .system[data-system="${source}"]`);
    h.click('[data-action="select-action"][data-kind="produce"]');
    h.input('[data-power="system"]', first);
    h.click(`#galaxy .system[data-system="${second}"]`);
    assert.equal(h.root.querySelector('[data-power="system"]').value, second);
    assert.equal(h.app.getGame().revision, g.revision);
    assert.deepEqual(system(h.app.getGame(), source).tokens, [0]);
    assert.ok(h.root.querySelector('[data-action="commit-action"]'));
  } finally { h.close(); }
});

test("Elephant Event selectors cannot pay to duplicate their normal positive benefits, including Migration", () => {
  for (const event of ["all-your-base", "capital-injection", "consolidation", "el-mayarah", "hive-mind", "migration", "multicultural-tension", "spacetime-rip", "vorsprung", "alliance", "stealth-invasion", "scrambler", "flexibility"]) {
    const g = elephant(event), reserve = g.players[0].reserve;
    assert.deepEqual(elephantEventModes(g), ["normal", "ignore"]);
    assert.throws(() => step(g, { type: "animal", mode: "apply" }), /selecting player/);
    assert.equal(g.players[0].reserve, reserve);
    const h = harness();
    try {
      g.config.computerPlayers = [];
      g.config.ultronComputerPlayers = [];
      g.config.harderComputerPlayers = [];
      h.app.setGame(g);
      assert.equal(h.root.querySelector('[data-action="animal-mode"][data-mode="apply"]'), null);
      assert.ok(h.root.querySelector('[data-action="animal-mode"][data-mode="normal"]'));
    } finally { h.close(); }
  }
  const g = step(elephant(), { type: "animal", mode: "normal" });
  assert.deepEqual(g.eventFlow.queue, []);
  assert.equal(g.players[0].tribe.tokens, 0);
});

test("Elephants can still opt out of a negative Event they selected and duplicate another player's Migration", () => {
  const g = elephant("famine"), before = g.systems.flatMap(s => s.planets).map(q => q.owners[0]);
  const after = step(g, { type: "animal", mode: "ignore" });
  assert.deepEqual(after.activeEvent.ignore, [0]);
  assert.deepEqual(after.systems.flatMap(s => s.planets).map(q => q.owners[0]), before);
  assert.equal(after.players[0].tribe.tokens, 1);
  const other = step(elephant("migration", 1), { type: "animal", mode: "apply" });
  assert.equal(other.turn, 0);
  assert.deepEqual(other.eventFlow.queue, [1]);
  for (const event of ["ragnarok", "cyber-attack", "galactic-summit", "prophecy", "technological-singularity"]) {
    const forbidden = elephant(event); forbidden.pending = null;
    assert.equal(startElephantDecisions(forbidden, `event.${event}`), false);
  }
});

test("genuine v4 saves keep their old home target, selector Migration duplication and exact replay", () => {
  for (const old of [oldBase, oldElephant]) {
    assert.deepEqual(restoreGame(structuredClone(old)), old);
    assert.deepEqual(replayGame(old), old);
  }
  const base = step(oldBase, { type: "eventChoice" });
  assert.deepEqual(replayGame(base), base);
  assert.equal(system(base, base.players[1].home).planets.find(q => q.home).owners[0], 1);
  const migration = step(oldElephant, { type: "animal", mode: "apply" });
  assert.deepEqual(replayGame(migration), migration);
  assert.deepEqual(migration.eventFlow.queue, [0]);
});

test("local computer default names count each controller type and preserve edited names", () => {
  const h = harness();
  try {
    h.click('[data-action="count"][data-count="7"]');
    for (const [id, value] of [[1,"computer"],[2,"harder"],[3,"computer"],[4,"ultron"],[5,"ultron"],[6,"harder"]]) h.input(`[data-controller="${id}"]`, value);
    assert.deepEqual([...h.root.querySelectorAll("[data-name]")].map(el => el.value), ["Player 1","HAL 1","Skynet 1","HAL 2","Ultron 1","Ultron 2","Skynet 2"]);
    h.input('[data-name="2"]', "My custom pilot");
    h.input('[data-controller="1"]', "ultron");
    assert.equal(h.root.querySelector('[data-name="1"]').value, "Ultron 1");
    assert.equal(h.root.querySelector('[data-name="3"]').value, "HAL 1");
    assert.equal(h.root.querySelector('[data-name="2"]').value, "My custom pilot");
  } finally { h.close(); }
});

for (const format of ["live", "async"])
  test(`${format} rooms name computers by controller and renumber after changes`, async () => {
    const db = sqliteStore(), api = new OnlineService(db.store);
    try {
      const settings = { capacity:7, visibility:"private", format, actionMode:"normal", techPreset:"random", events:"full", responseHours:24, graceHours:24, computers:6, computerDifficulties:["easier","harder","easier","ultron","ultron","harder"] };
      const host = await api.create({ name:"Human", secret:Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url"), settings });
      assert.deepEqual(host.room.members.map(m => m.name), ["Human","HAL 1","Skynet 1","HAL 2","Ultron 1","Ultron 2","Skynet 2"]);
      const changed = await api.lobbyAction(host.room.id, host.you, "settings", { settings:{...settings,computerDifficulties:["ultron","harder","easier","ultron","ultron","harder"]} });
      assert.deepEqual(changed.room.members.map(m => m.name), ["Human","Ultron 1","Skynet 1","HAL 1","Ultron 2","Ultron 3","Skynet 2"]);
    } finally { db.close(); }
  });
