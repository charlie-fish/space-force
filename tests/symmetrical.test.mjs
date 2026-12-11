import test from "node:test";
import assert from "node:assert/strict";
import { ART, applyCommand, assertInvariants, boardConnected, createGame, nameOf, replayGame } from "./helpers.mjs";
import { restoreGame } from "../work/compiled/persistence.js";
import { computerDecisionOwner, computerMove } from "../work/compiled/computer.js";
import { harness } from "./ui-harness.mjs";

for (const actionMode of ["normal", "simultaneous"])
  for (let count = 2; count <= 7; count++)
    test(`${count}-player ${actionMode} symmetrical setup assigns distinct homes, preserves centres and replays exactly`, () => {
      const config = { homeSystems: "symmetrical", actionMode, techPreset: "family", events: "simpler", scenario: "standard" };
      let g = createGame(count, 291, [], config);
      assert.equal(g.phase, "plan");
      assert.equal(g.turn, 0);
      assert.equal(g.revision, 0);
      assert.deepEqual(g.commands, []);
      assert.deepEqual(createGame(count, 291, [], config), g);
      const mirrors = g.systems.filter((s) => s.template === "system.mirror");
      assert.equal(mirrors.length, Math.min(count, 6));
      assert.deepEqual(mirrors.map(nameOf), mirrors.map((_, i) => `Mirror ${i+1}`));
      assert.equal(new Set(mirrors.map((s) => ART.systems[s.template].image)).size, 1);
      for (const s of mirrors) {
        assert.deepEqual(s.planets.map((p) => p.capacity), [6,1,2,2,3]);
        assert.notEqual(s.planets, mirrors.find((other) => other !== s).planets);
      }
      const centre = g.systems.find((s) => s.role === "centre");
      assert.equal(centre?.template, count===6 ? "system.asimov" : count===7 ? "system.adams" : undefined);
      assert.equal(new Set(g.players.map((p) => p.home)).size, count);
      if (count===7) assert.ok(g.players.some((p) => p.home===centre.id));
      for (const p of g.players) {
        const home = g.systems.find((s) => s.id===p.home);
        assert.equal(p.reserve, 34);
        assert.equal(p.credits, 0);
        assert.equal(p.unplaced, 4);
        assert.equal(home.ships[p.id], 3);
        assert.equal(home.planets.find((planet) => planet.home).owners[p.id], 3);
      }
      for (const s of g.systems.filter((s) => !s.revealed)) {
        assert.equal(ART.systems[s.template].homePlanetIndex, null);
        assert.notEqual(s.template, "system.mirror");
        assert.equal(s.name, undefined);
      }
      assert.equal(boardConnected(g), true);
      assert.equal(g.features.asteroid, count===5);
      assert.throws(() => applyCommand(g, 0, { type:"home", system:g.players[0].home }), /during setup/);
      assert.deepEqual(restoreGame(JSON.parse(JSON.stringify(g))), g);
      assert.deepEqual(replayGame(g), g);
      for (let i=0;i<count*4;i++) g=applyCommand(g,g.turn,{type:"plan",system:g.players[g.turn].home});
      assert.equal(g.phase,"actions");
      assertInvariants(g);
      assert.deepEqual(replayGame(g),g);
    });

test("normal homes retain player choice and never draw Mirror; automatic assignments vary with the recorded seed", () => {
  assert.throws(() => createGame(2,1,[],{techPreset:"family",scenario:"standard",homeSystems:"unknown"}), /setup/);
  for (let count=2;count<=7;count++) {
    const choices=new Set();
    for(let seed=1;seed<=16;seed++) {
      const normal=createGame(count,seed);
      assert.equal(normal.phase,"homes");
      assert.ok(normal.players.every((p)=>p.home===null && p.reserve===40));
      assert.ok(normal.systems.every((s)=>s.template!=="system.mirror" && s.name===undefined));
      const g=createGame(count,seed,[],{homeSystems:"symmetrical",techPreset:"family",scenario:"standard"});
      choices.add(g.players[0].home);
    }
    assert.ok(choices.size>1, `${count}-player random home assignment`);
  }
});

for (const actionMode of ["normal","simultaneous"])
  test(`HAL and Skynet complete a ${actionMode} Mirror game with exact save/restore and replay`,()=>{
    let g=createGame(2,67013,[],{homeSystems:"symmetrical",actionMode,techPreset:"random",events:"full",scenario:"standard",computerPlayers:[0,1],harderComputerPlayers:[1]});
    for(let i=0;i<2500 && g.phase!=="finished";i++) {
      const owner=computerDecisionOwner(g);
      g=applyCommand(g,owner,computerMove(g,owner).command);
    }
    assert.equal(g.phase,"finished");
    assert.equal(g.scores.length,2);
    assert.deepEqual(restoreGame(JSON.parse(JSON.stringify(g))),g);
    assert.deepEqual(replayGame(g),g);
  });

test("local setup offers both home modes, starts directly in PLAN, and uses numbered labels in board and Status Box",()=>{
  const h=harness();
  try {
    const select=h.root.querySelector('[data-setting="home-systems"]');
    assert.equal(select.value,"normal");
    assert.deepEqual([...select.options].map((o)=>o.textContent),["Normal (random home systems)","Symmetrical (mirrored home systems)"]);
    h.input('[data-setting="home-systems"]',"symmetrical");
    h.click('[data-action="count"][data-count="7"]');
    assert.equal(h.root.querySelector('[data-setting="home-systems"]').value,"symmetrical");
    h.root.querySelector('#setup-form').dispatchEvent(new h.window.Event('submit',{bubbles:true,cancelable:true}));
    const g=h.app.getGame();
    assert.equal(g.config.homeSystems,"symmetrical");
    assert.equal(g.phase,"plan");
    assert.ok(!h.root.textContent.includes("Choose this home"));
    const names=[...h.root.querySelectorAll('.system-name')].map((el)=>el.textContent);
    for(let i=1;i<=6;i++) assert.ok(names.includes(`Mirror ${i}`));
    assert.ok(names.includes("Adams"));
    const mirror=g.systems.find((s)=>s.template==="system.mirror");
    h.click(`[data-system="${mirror.id}"]`);
    assert.equal(h.root.querySelector('#system-status h2').textContent,"Mirror 1");
  } finally {h.close();}
});
