import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createGame, applyCommand, replayGame, assertInvariants, scoreGame } from "../work/compiled/engine.js";
import { objectiveProgress, objectiveText, fertileRequirements } from "../work/compiled/tribes.js";
import { ultronObjectiveValue } from "../work/compiled/computer-ultron.js";
import { restoreGame } from "../work/compiled/persistence.js";
const old = JSON.parse(readFileSync("tests/fixtures/expansion6-dolphin-checkpoint.json"));
const config = {edition:"expansion",techPreset:"family",scenario:"standard",events:"full",actionMode:"normal"};

test("Economical and Sprawling both use eight Ships at every count, including the shared eight-Ship boundary", () => {
  for(let n=2;n<=7;n++) {
    const g=createGame(n,20,[],config), p=g.players[0];
    for(const s of g.systems) s.ships[0]=0;
    assert.equal(g.engine,"2.0.0-expansion.7");
    assert.equal(g.content,"tribes-objectives-powers-7");
    assert.deepEqual(fertileRequirements(g),{settlements:4,systems:3});
    g.phase="finished";
    for(const objective of ["economical","sprawling"]) {
      p.tribe.objective=objective;
      assert.equal(objectiveText(g,objective),objective==="economical"?"At most 8 Ships on the board.":"At least 8 Ships on the board.");
      for(const ships of [7,8,9]) {
        g.systems[0].ships[0]=5;
        g.systems[1].ships[0]=ships-5;
        p.sparkly={reserve:2,[`ships:${g.systems[0].id}`]:3};
        const met=objective==="economical"?ships<=8:ships>=8;
        assert.equal(objectiveProgress(g,0).current,ships);
        assert.equal(objectiveProgress(g,0).target,8);
        assert.equal(objectiveProgress(g,0).met,met,`${objective}/${n}/${ships}`);
        assert.equal(scoreGame(g)[0].objective,met?3:0);
      }
    }
  }
});
test("earlier expansion versions preserve player-count fleet thresholds and texts while Ultron reads the current rule", () => {
  for(let n=2;n<=7;n++) {
    const g=createGame(n,20,[],config), p=g.players[0];
    for(const s of g.systems)s.ships[0]=0;
    g.systems[0].ships[0]=8;
    g.phase="endgame";
    const before=structuredClone(g);
    before.engine="2.0.0-expansion.6";
    before.content="tribes-objectives-powers-6";
    for(const objective of ["economical","sprawling"]) {
      p.tribe.objective=objective;
      before.players[0].tribe.objective=objective;
      assert.equal(ultronObjectiveValue(g,0),12);
      assert.equal(objectiveProgress(before,0).target,objective==="economical"?(n<=3?6:8):(n<=3?7:10));
      assert.equal(objectiveText(before,objective),objective==="economical"?"At most 6 Ships with 2–3 players, or 8 with 4–7.":"At least 7 Ships with 2–3 players, or 10 with 4–7.");
    }
  }
});
test("the genuine expansion.10 checkpoint keeps four-per-three Fertile and exact restore, continuation and replay", () => {
  assert.deepEqual(restoreGame(structuredClone(old)),old);
  assert.deepEqual(replayGame(old),old);
  assertInvariants(old);
  assert.deepEqual(fertileRequirements(old),{settlements:4,systems:3});
  const next=applyCommand(old,old.turn,{type:"plan",system:old.players[old.turn].home});
  assert.equal(next.content,old.content);
  assert.deepEqual(replayGame(next),next);
});
