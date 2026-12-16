import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyCommand, assertInvariants, eligibleTokens, replayGame, system } from "../work/compiled/engine.js";
import { restoreGame } from "../work/compiled/persistence.js";
import { startElephantDecisions } from "../work/compiled/expansion-engine.js";
import { elephantEventAllowed, elephantEventModes } from "../work/compiled/events.js";
import { elephantEffectSummary, elephantNoEffect } from "../work/compiled/elephant-effects.js";
import { intentWarnings } from "../work/compiled/intent.js";
import { animalText } from "../work/compiled/tribes.js";
import { computerMove } from "../work/compiled/computer-expansion.js";
import { sqliteStore } from "../server/sqlite.mjs";
import { OnlineService } from "../work/compiled/online/service.js";
import { harness } from "./ui-harness.mjs";

const load = name => JSON.parse(readFileSync(`tests/fixtures/${name}.json`));
const checkpoint = event => load(`v4.2-elephant-${event}`);
const step = (g, command) => applyCommand(g, g.turn, command);
function eventGame(event, selector = 0) {
  const g = checkpoint("cyber-attack");
  g.activeEvent.id = `event.${event}`; g.activeEvent.owner = selector;
  g.eventFlow.event = g.activeEvent.id; g.expansion.selectingEvent = g.activeEvent.id;
  return g;
}
function human(g) {
  g.config.computerPlayers = []; g.config.harderComputerPlayers = []; g.config.ultronComputerPlayers = [];
  return g;
}
const noHomes = g => g.systems.filter(s => !s.planets.some(q => q.home));

test("Cyber Attack and Galactic Summit are available to new Elephants, with three Events still excluded", () => {
  for (const id of ["cyber-attack", "galactic-summit"]) {
    const g = eventGame(id); g.pending = null;
    assert.equal(startElephantDecisions(g,g.activeEvent.id), true);
    assert.equal(g.pending.animal,"elephants");
  }
  for (const id of ["ragnarok","prophecy","technological-singularity"]) {
    const g=eventGame(id); g.pending=null;
    assert.equal(startElephantDecisions(g,g.activeEvent.id),false);
  }
});

test("genuine previous expansion saves retain their excluded Events, exact text and replay", () => {
  const g=load("v4.1-elephant-event-checkpoint");
  assert.equal(g.engine,"2.1.0");
  assert.deepEqual(restoreGame(structuredClone(g)),g);
  assert.deepEqual(replayGame(g),g);
  assert.match(animalText(g,"elephants"),/Excludes Ragnarök, Cyber Attack, Galactic Summit/);
  for (const event of ["event.cyber-attack","event.galactic-summit"])
    assert.equal(startElephantDecisions(structuredClone(g),event),false);
  assert.deepEqual(replayGame(step(g,{type:"animal",mode:"normal"})),step(g,{type:"animal",mode:"normal"}));
});

test("both new Event choices spend exactly one rocket/slot and replay from genuine histories", () => {
  for (const event of ["cyber-attack","galactic-summit"]) {
    const before=checkpoint(event), id=before.turn;
    const g=step(before,{type:"animal",mode:event==="cyber-attack"?"ignore":"apply"});
    assert.equal(g.players[id].reserve,before.players[id].reserve-1);
    assert.equal(g.players[id].tribe.tokens,before.players[id].tribe.tokens+1);
    assert.deepEqual(replayGame(g),g);
    assert.deepEqual(restoreGame(structuredClone(g)),g);
  }
});

test("Cyber Attack opt-out protects Elephant tokens and gives Elephants normal token ownership", () => {
  let g=checkpoint("cyber-attack"), elephant=g.turn;
  g=step(g,{type:"animal",mode:"ignore"});
  g.phase="actions";g.pending=null;g.context=null;g.eventFlow=null;g.auction=null;
  delete g.expansion.elephants;delete g.expansion.selectingEvent;
  const [a,b]=g.players.map(p=>p.id).filter(id=>id!==elephant);
  for(const p of g.players){p.used=[];p.investedActions=[];p.freeInvestments=[];p.slotOwners={};p.unplaced=0;}
  for(const s of g.systems)s.tokens=[];
  const own=system(g,g.players[elephant].home), foreign=system(g,g.players[a].home), third=system(g,g.players[b].home);
  own.tokens=[a,a,a,elephant];foreign.tokens=[elephant,elephant,elephant,a];third.tokens=[b,b,b,b];
  assertInvariants(g);
  assert.deepEqual(eligibleTokens(g,elephant).map(s=>s.id),[own.id]);
  assert.equal(eligibleTokens(g,a).some(s=>s.id===own.id),false);
  assert.ok(eligibleTokens(g,a).some(s=>s.id===third.id));
  g.turn=a;
  assert.throws(()=>step(g,{type:"resolve",system:own.id,action:"produce",invest:true}),/revealed action|top|eligible/i);
  for(const owner of [elephant,a])for(const kind of ["easier","harder","ultron"]){
    const view=structuredClone(g);view.turn=owner;view.config.computerPlayers=[owner];
    view.config.harderComputerPlayers=kind==="harder"?[owner]:[];view.config.ultronComputerPlayers=kind==="ultron"?[owner]:[];
    const move=computerMove(view,owner);assert.ok(move);
    assert.ok(eligibleTokens(view,owner).some(s=>s.id===move.command.system));
    applyCommand(view,owner,move.command);
  }
  const h=harness();try{
    g.turn=elephant;h.app.setGame(human(g));
    assert.doesNotMatch(h.root.querySelector(".turn-instruction").textContent,/any player|Cyber Attack/);
    assert.deepEqual([...h.root.querySelectorAll("#galaxy .system")].filter(s=>s.querySelector(".selectable-chip")).map(s=>s.dataset.system),[own.id]);
  }finally{h.close();}
});

test("Galactic Summit opt-out keeps Elephant Ships fixed, including when Elephants selected it", () => {
  for(const selector of [0,1]){
    const before=eventGame("galactic-summit",selector), id=before.turn;
    const positions=before.systems.map(s=>s.ships[id]);
    const totals=before.players.map(p=>before.systems.reduce((n,s)=>n+s.ships[p.id],0));
    let g=step(before,{type:"animal",mode:"ignore"});
    assert.equal(g.pending.kind,"eventChoice");assert.equal(g.turn,selector);
    const target=noHomes(g)[0];g=step(g,{type:"eventChoice",system:target.id});
    assert.deepEqual(g.systems.map(s=>s.ships[id]),positions);
    for(const p of g.players.filter(p=>p.id!==id)){
      assert.equal(system(g,target.id).ships[p.id],totals[p.id]);
      assert.ok(g.systems.filter(s=>s.id!==target.id).every(s=>s.ships[p.id]===0));
    }
    assertInvariants(g);
  }
});

test("Galactic Summit opt-in grants an additional complete choice in player order, preserves sparkly Ships and replays", () => {
  let g=checkpoint("galactic-summit"), elephant=g.turn;
  g=step(g,{type:"animal",mode:"apply"});
  const targets=noHomes(g), actors=[];
  for(const target of targets.slice(0,2)){
    assert.equal(g.pending.kind,"eventChoice");actors.push(g.turn);
    g=step(g,{type:"eventChoice",system:target.id});
    assert.ok(g.systems.filter(s=>s.id!==target.id).every(s=>s.ships.every(n=>n===0)));
    assertInvariants(g);
  }
  assert.deepEqual(actors,[g.activeEvent.owner,elephant]);
  assert.deepEqual(replayGame(g),g);
  const blue=checkpoint("galactic-summit"), tortoise=blue.players[2];
  tortoise.tribe.animal="tortoises";tortoise.sparkly={reserve:3};
  for(const s of blue.systems)if(s.ships[2])tortoise.sparkly[`ships:${s.id}`]=s.ships[2];
  let moved=step(blue,{type:"animal",mode:"ignore"});
  const dest=noHomes(moved)[0];moved=step(moved,{type:"eventChoice",system:dest.id});
  assert.equal(moved.players[2].sparkly[`ships:${dest.id}`],2);
  assert.equal(moved.players[2].sparkly.reserve,3);
});

test("selectors cannot opt in again, while each offered power option has an adjacent accessible summary", () => {
  const cards=JSON.parse(readFileSync("src/cards-data.json")).events;
  for(const card of cards){
    const g=human(eventGame(card.id.slice(6)));
    if(!elephantEventAllowed(g,card.id))continue;
    const h=harness();try{
      h.app.setGame(g);
      for(const mode of ["apply","ignore"]){
        const button=h.root.querySelector(`[data-action="animal-mode"][data-mode="${mode}"]`);
        assert.ok(button,card.id);
        const description=h.root.querySelector(`#${button.getAttribute("aria-describedby")}`);
        assert.ok(description.textContent.includes(elephantEffectSummary(g,mode)),card.id);
        assert.equal(button.parentElement,description.parentElement);
      }
    }finally{h.close();}
  }
  for(const event of ["cyber-attack","galactic-summit"]){
    const g=eventGame(event,1);assert.deepEqual(elephantEventModes(g),["normal","ignore"]);
    const old=JSON.stringify(g);
    assert.throws(()=>step(g,{type:"animal",mode:"apply"}),/selecting player/);
    assert.equal(JSON.stringify(g),old);
  }
});

test("no-effect power use interrupts before commitment, permits cancellation and commits once after confirmation", () => {
  for(const [event,mode] of [["cyber-attack","apply"],["capital-injection","ignore"]]){
    const h=harness(),g=human(eventGame(event)),id=g.turn;
    try{
      h.app.setGame(g);const before=JSON.stringify(h.app.getGame());
      h.click(`[data-action="animal-mode"][data-mode="${mode}"]`);
      assert.ok(h.root.querySelector('[data-action="confirm-command"]'));
      assert.match(h.root.querySelector('.modal').textContent,/permanent Elephant slots/);
      assert.equal(JSON.stringify(h.app.getGame()),before);
      h.click('[data-action="cancel-confirmation"]');assert.equal(JSON.stringify(h.app.getGame()),before);
      h.click(`[data-action="animal-mode"][data-mode="${mode}"]`);
      h.click('[data-action="confirm-command"]');
      assert.equal(h.app.getGame().players[id].tribe.tokens,g.players[id].tribe.tokens+1);
      assert.equal(h.app.getGame().players[id].reserve,g.players[id].reserve-1);
    }finally{h.close();}
  }
});

test("warnings account for the power cost, no reward targets and future conditional effects without exposing hidden systems", () => {
  const g=eventGame("capital-injection"),id=g.turn;
  g.players[id].reserve=1;
  assert.match(elephantNoEffect(g,"apply"),/Reserve would be empty/);
  assert.equal(intentWarnings(g,{type:"animal",mode:"normal"}).length,0);
  assert.equal(intentWarnings(g,{type:"animal",skip:true}).length,0);
  const ongoing=eventGame("el-mayarah");
  for(const s of ongoing.systems)for(const q of s.planets)q.owners.fill(0);
  assert.equal(elephantNoEffect(ongoing,"apply"),null,"future shared planets can make the power useful");
  for(const event of ["cyber-attack","el-mayarah","galactic-summit","multicultural-tension"]){
    const hidden=eventGame(event),publicCopy=structuredClone(hidden);
    for(const s of publicCopy.systems.filter(s=>!s.revealed)){s.planets=[];s.extraHoles=999;}
    for(const mode of ["apply","ignore"])assert.equal(elephantNoEffect(publicCopy,mode),elephantNoEffect(hidden,mode));
  }
});

test("paid extra Event choices warn about empty destinations, unchanged Migration and declining the benefit", () => {
  let summit=step(checkpoint("galactic-summit"),{type:"animal",mode:"apply"});
  const [first,second]=noHomes(summit);
  summit=step(summit,{type:"eventChoice",system:first.id});
  assert.match(intentWarnings(summit,{type:"eventChoice",system:first.id}).join(" "),/moves no Ships.*already committed/);
  assert.deepEqual(intentWarnings(summit,{type:"eventChoice",system:second.id}),[]);
  assert.match(intentWarnings(summit,{type:"eventChoice",skip:true}).join(" "),/declining the additional Event/);
  const normal=structuredClone(summit);normal.activeEvent.apply=[];
  assert.deepEqual(intentWarnings(normal,{type:"eventChoice",system:first.id}),[]);
  for(const [event,command,reason] of [
    ["capital-injection",{type:"eventChoice",amount:0},/zero Credits/],
    ["stealth-invasion",{type:"eventChoice",ships:{}},/no Ships/],
    ["migration",{type:"eventChoice",systems:[]},/current location/],
  ]){
    let g=step(eventGame(event),{type:"animal",mode:"apply"});
    g=step(g,{type:"eventChoice",skip:true});
    if(event==="migration")command.systems=g.systems.filter(s=>s.revealed).slice(0,2).map(s=>s.id);
    assert.match(intentWarnings(g,command).join(" "),reason);
  }
  const scrambler=eventGame("scrambler");scrambler.activeEvent.apply=[scrambler.turn];scrambler.pending={kind:"scrambler"};
  const stack=scrambler.systems[0];stack.tokens=[0,1,0];
  assert.match(intentWarnings(scrambler,{type:"scramble",system:stack.id}).join(" "),/order unchanged/);
  stack.tokens=[0,1];assert.deepEqual(intentWarnings(scrambler,{type:"scramble",system:stack.id}),[]);
});

test("an extra Galactic Summit can be changed after its no-effect confirmation without paying again", () => {
  let g=step(checkpoint("galactic-summit"),{type:"animal",mode:"apply"});
  const [first,second]=noHomes(g);g=step(g,{type:"eventChoice",system:first.id});
  const h=harness();try{
    h.app.setGame(human(g));const before=JSON.stringify(h.app.getGame());
    h.click(`[data-action="event-system"][data-system-id="${first.id}"]`);
    h.click('[data-action="commit-event-effect"]');
    assert.ok(h.root.querySelector('[data-action="confirm-command"]'));
    assert.equal(JSON.stringify(h.app.getGame()),before);
    h.click('[data-action="cancel-confirmation"]');
    h.click(`[data-action="event-system"][data-system-id="${second.id}"]`);
    h.click('[data-action="commit-event-effect"]');
    assert.ok(h.app.getGame().systems.filter(s=>s.id!==second.id).every(s=>s.ships.every(n=>n===0)));
    assert.equal(h.app.getGame().players[g.turn].tribe.tokens,g.players[g.turn].tribe.tokens);
    assert.equal(h.app.getGame().players[g.turn].reserve,g.players[g.turn].reserve);
  }finally{h.close();}
});

test("online no-effect confirmations leave the authoritative game untouched until accepted", async () => {
  const db=sqliteStore(),api=new OnlineService(db.store);
  try{
    const settings={edition:"expansion",capacity:3,format:"live",visibility:"private",actionMode:"normal",techPreset:"family",events:"full",responseHours:24,graceHours:24};
    const secret=()=>Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url");
    const host=await api.create({name:"One",secret:secret(),settings}),members=[host.you];
    for(const name of ["Two","Three"])members.push((await api.join(host.room.id,{name,secret:secret()})).you);
    for(const member of members)await api.lobbyAction(host.room.id,member,"ready",{ready:true,settings});
    await api.lobbyAction(host.room.id,host.you,"start",{version:(await db.store.get(host.room.id)).version});
    const room=await db.store.get(host.room.id);room.game=human(checkpoint("cyber-attack"));
    assert.ok(await db.store.save(room,room.version,crypto.randomUUID()));
    const owner=room.game.turn,member=room.members.find(m=>m.playerId===owner).id;
    const view=await api.get(room.id,member),before=JSON.stringify((await db.store.get(room.id)).game);
    const command={type:"animal",mode:"apply"};
    const body=()=>({id:crypto.randomUUID(),revision:view.game.revision,decisionId:view.decisionId,command});
    const warning=await api.command(room.id,member,body());
    assert.ok(warning.confirmation);assert.match(warning.confirmation.messages.join(" "),/no additional effect/);
    assert.equal(JSON.stringify((await db.store.get(room.id)).game),before);
    const result=await api.command(room.id,member,{...body(),confirmIntent:true});assert.ok(!result.confirmation);
    const after=(await db.store.get(room.id)).game;
    assert.equal(after.players[owner].tribe.tokens,room.game.players[owner].tribe.tokens+1);
    assert.equal(after.players[owner].reserve,room.game.players[owner].reserve-1);
  }finally{db.close();}
});
