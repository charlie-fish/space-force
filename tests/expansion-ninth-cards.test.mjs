import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createGame, applyCommand, replayGame, assertInvariants, system } from "../work/compiled/engine.js";
import { migrationPlan } from "../work/compiled/migration.js";
import { objectiveProgress, animalText } from "../work/compiled/tribes.js";
import { restoreGame } from "../work/compiled/persistence.js";
import { harness } from "./ui-harness.mjs";
const previous = JSON.parse(readFileSync("tests/fixtures/expansion8-elephant-migration.json"));
const step = (g, c) => applyCommand(g, g.turn, c);
function position(selector = 0) {
  let g = createGame(previous.players.length, previous.seed, [], previous.config);
  for (const { actor, command } of previous.commands) g = applyCommand(g, actor, command);
  if (selector !== 0) {
    g.activeEvent.owner = selector;
    g.auction.winner = selector;
  }
  return g;
}
function redistribution(g, ids, owner) {
  const planets = ids.flatMap((id) => system(g, id).planets);
  const from = planets.find((p) => p.owners[owner] > 0),
    to = planets.find((p) => p !== from && !p.blocked && p.owners.reduce((a,b) => a+b,0) < p.capacity);
  assert.ok(from && to);
  const placements = Object.fromEntries(planets.map((p) => [p.id,p.owners.slice()]));
  placements[from.id][owner]--;
  placements[to.id][owner]++;
  return placements;
}

test("restored Migration opt-out fixes only Elephant Settlements and preserves the selector's normal redistribution", () => {
  for (const selector of [0,1]) {
    let g = position(selector);
    const reserve = g.players[0].reserve;
    const own = Object.fromEntries(g.systems.flatMap((s) => s.planets).map((p) => [p.id,p.owners[0]]));
    g = step(g,{type:"animal",mode:"ignore"});
    assert.equal(g.turn,selector);
    assert.equal(g.pending?.kind,"eventChoice");
    assert.deepEqual(g.eventFlow.queue,[]);
    assert.deepEqual(g.activeEvent.ignore,[0]);
    assert.equal(g.players[0].reserve,reserve-1);
    assert.equal(g.players[0].tribe.tokens,1);
    const ids = [g.players[0].home,g.players[1].home];
    assert.throws(() => migrationPlan(g,ids,redistribution(g,ids,0)),/Elephants/);
    g = step(g,{type:"eventChoice",systems:ids,settlements:redistribution(g,ids,1)});
    assert.equal(g.phase,"tech");
    for (const p of g.systems.flatMap((s) => s.planets)) assert.equal(p.owners[0],own[p.id]);
    assertInvariants(g);
    if (selector === 0) assert.deepEqual(replayGame(g),g);
  }
});

test("Migration keeps duplication for non-selectors and the free normal-rules choice for everyone", () => {
  for (const selector of [0,1]) for (const mode of ["apply","normal"]) {
    let g = position(selector);
    assert.equal(g.engine,"2.1.0");
    assert.equal(g.content,"tribes-objectives-powers-11");
    const credits = g.players[1].credits;
    g.players[1].reserve += credits-7;
    g.players[1].credits = 7;
    assert.equal(objectiveProgress(g,1).met,true);
    if (selector === 0 && mode === "apply") { assert.throws(() => step(g,{type:"animal",mode}),/selecting player/); continue; }
    g = step(g,{type:"animal",mode});
    let resolutions = 0;
    while (g.pending?.kind === "eventChoice") {
      g = step(g,{type:"eventChoice",systems:[g.players[0].home,g.players[1].home]});
      resolutions++;
    }
    assert.equal(resolutions,mode==="apply"?2:1);
    assert.equal(g.players[0].tribe.tokens,Number(mode==="apply"));
    assert.equal(g.phase,"tech");
    assertInvariants(g);
  }
});

test("Migration shows duplicate, opt-out and normal choices, and renders protected quantities read-only", () => {
  const h = harness(),g=position(1);
  g.config.computerPlayers=[];
  h.app.setGame(g);
  for (const mode of ["apply","ignore","normal"]) assert.ok(h.root.querySelector(`[data-action="animal-mode"][data-mode="${mode}"]`));
  assert.match(h.root.textContent,/Keep my Settlements fixed/);
  h.click('[data-action="animal-mode"][data-mode="ignore"]');
  for (const p of g.players.slice(0,2)) h.click(`[data-action="event-system"][data-system-id="${p.home}"]`);
  const inputs=[...h.root.querySelectorAll('[data-number="event-migration"][data-id="0"]')];
  assert.ok(inputs.length);
  assert.ok(inputs.every((p)=>p.readOnly));
  h.close();
});

test("genuine duplicate-only expansion.12 saves retain their missing opt-out, text, continuation and exact replay", () => {
  assert.deepEqual(restoreGame(structuredClone(previous)),previous);
  assert.deepEqual(replayGame(previous),previous);
  assert.doesNotMatch(animalText(previous,"elephants"),/keep your Settlements fixed/);
  assert.throws(()=>step(previous,{type:"animal",mode:"ignore"}),/additional Migration/);
  let g=step(previous,{type:"animal",mode:"apply"});
  assert.deepEqual(g.eventFlow.queue,[0]);
  for(let i=0;i<2;i++)g=step(g,{type:"eventChoice",systems:[g.players[0].home,g.players[1].home]});
  assert.equal(g.phase,"tech");
  assert.deepEqual(replayGame(g),g);
});
