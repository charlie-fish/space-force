import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { createGame, applyCommand, replayGame, scoreGame } from "../work/compiled/engine.js";
import { objectiveProgress, objectiveText } from "../work/compiled/tribes.js";
import { restoreGame } from "../work/compiled/persistence.js";
import { computerMove, computerStrategy, expansionComputerCommand } from "../work/compiled/computer-expansion.js";
import { decisionOwners, decisionActor, OnlineService } from "../work/compiled/online/service.js";
import { lionRotationForStart } from "../work/compiled/lion-rotation.js";
import { mountGameClient } from "../work/compiled/lobby.js";
import { roomConfig } from "../work/compiled/online/protocol.js";
import { sqliteStore } from "../server/sqlite.mjs";
import { harness } from "./ui-harness.mjs";

const config = { edition:"expansion", techPreset:"family", scenario:"standard", events:"full" };
const old = JSON.parse(readFileSync("tests/fixtures/expansion9-wealthy-checkpoint.json"));
const key = () => Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url");
const settings = (overrides={}) => ({capacity:3,visibility:"private",format:"async",actionMode:"normal",techPreset:"family",events:"full",responseHours:24,graceHours:24,...overrides});
const memory = () => {
  const data=new Map();
  return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
};
test("published expansion Wealthy scores at seven Credits at every player count; expansion.13 retains six and exact replay",()=>{
  for(let n=2;n<=7;n++) {
    const g=createGame(n,44,[],config);
    g.phase="finished";
    g.players[0].tribe.objective="wealthy";
    assert.equal(g.engine,"2.0.0");
    assert.equal(g.content,"tribes-objectives-powers-10");
    assert.equal(objectiveText(g,"wealthy"),"At least 7 Credits.");
    for(const credits of [5,6,7,8]) {
      g.players[0].credits=credits;
      assert.equal(objectiveProgress(g,0).met,credits>=7);
      assert.equal(scoreGame(g)[0].objective,credits>=7?3:0);
    }
  }
  assert.equal(old.players[1].tribe.objective,"wealthy");
  assert.equal(objectiveProgress(old,1).target,6);
  assert.equal(objectiveText(old,"wealthy"),"At least 6 Credits left.");
  assert.deepEqual(restoreGame(structuredClone(old)),old);
  assert.deepEqual(replayGame(old),old);
  const next=applyCommand(old,old.turn,{type:"animal",mode:"ignore"});
  assert.deepEqual(replayGame(next),next);
});

test("live local setup keeps Base and Expansion autosaves and protected online seats separate",()=>{
  const storage=memory(),base=createGame(2,91);
  storage.setItem("space-force.local-family.v1",JSON.stringify(base));
  storage.setItem("space-force.online.seats.v1","protected seats");
  let h=harness(storage);
  try {
    h.input('[data-setting="edition"]',"expansion");
    assert.equal(h.root.querySelector('[data-action="resume"]'),null);
    h.root.querySelector("#setup-form").dispatchEvent(new h.window.Event("submit",{bubbles:true,cancelable:true}));
    const expansion=structuredClone(h.app.getGame());
    assert.equal(expansion.config.edition,"expansion");
    assert.equal(storage.getItem("space-force.local-family.v1"),JSON.stringify(base));
    assert.equal(storage.getItem("space-force.online.seats.v1"),"protected seats");
    assert.deepEqual(JSON.parse(storage.getItem("space-force.expansion.v3:space-force.local-family.v1")),expansion);
    h.close();h=harness(storage);h.click('[data-action="resume"]');
    assert.deepEqual(h.app.getGame(),base);
    h.close();h=harness(storage);h.input('[data-setting="edition"]',"expansion");h.click('[data-action="resume"]');
    assert.deepEqual(h.app.getGame(),expansion);
  } finally {h.close();}
});

test("live and asynchronous lobby controls expose Edition after Events and all three computer opponents",async()=>{
  for(const mode of ["live","async"]) {
    const dom=new JSDOM('<div id="app"></div>',{url:"https://spaceforce.test/"});
    dom.window.scrollTo=()=>{};
    const root=dom.window.document.querySelector("#app"),client={seats:{},available:async()=>false,rooms:async()=>[],refreshSeats:async()=>{}};
    const app=mountGameClient(root,dom.window.localStorage,client);
    try {
      root.querySelector(`[data-mode="${mode}"]`).click();await Promise.resolve();await Promise.resolve();
      const selectors=[...root.querySelectorAll('[data-room-setting]')].map(x=>x.dataset.roomSetting);
      assert.equal(selectors[selectors.indexOf("events")+1],"edition");
      assert.deepEqual([...root.querySelector('[data-room-setting="edition"]').options].map(o=>o.value),["base","expansion"]);
      const computers=root.querySelector('[data-room-setting="computers"]');computers.value="1";computers.dispatchEvent(new dom.window.Event("change",{bubbles:true}));
      const opponent=root.querySelector('[data-room-computer="0"]');
      assert.deepEqual([...opponent.options].map(o=>o.textContent),["Computer (HAL)","Computer (Skynet)","Computer (Ultron)"]);
    } finally {app.destroy();dom.window.close();}
  }
});

test("HAL and Skynet Chameleons keep the original slot while legally substituting an action under Recession",()=>{
  for(const harder of [false,true]) {
    let g,seed=0;
    do {g=createGame(3,seed++,[],{...config,computerPlayers:[0],...(harder?{harderComputerPlayers:[0]}:{})});} while(g.players[0].tribe.animal!=="chameleons");
    for(let n=0;g.phase==="homes"&&n<100;n++){const m=computerMove(g,g.turn);g=applyCommand(g,m.owner,m.command);}
    assert.equal(g.phase,"plan");
    g.phase="actions";g.turn=0;g.context=null;g.pending=null;
    for(const s of g.systems)s.tokens=[];
    for(const p of g.players){p.unplaced=0;p.used=["move","settle","produce","attack"];}
    const p=g.players[0],s=g.systems.find(s=>s.id===p.home),q=s.planets.find(q=>!q.home&&q.owners.every(n=>n===0));
    if(q.explore){g.exploreBag.push(q.explore);q.explore=null;}
    q.owners[0]++;p.reserve--;p.used=["move","settle","attack"];s.tokens=[0];
    g.activeEvent={id:"event.recession",owner:1,round:g.round};
    const c=expansionComputerCommand(g);
    assert.equal(c.slot,"produce");assert.equal(c.action,c.power.action);assert.notEqual(c.action,"produce");
    const after=applyCommand(g,0,c);assert.ok(after.players[0].used.includes("produce"));assert.equal(after.players[0].tribe.tokens,1);
  }
});

test("server starts persist Ultron and public Tribes, while Lions choices keep their one-third cap across rooms and retries",async()=>{
  const db=sqliteStore(),api=new OnlineService(db.store);
  try {
    const rotations=[];
    for(let i=0;i<6;i++) {
      const host=await api.create({name:"Human",secret:key(),settings:settings({edition:"expansion",computers:2,computerDifficulties:["ultron","ultron"],format:i%2?"live":"async",actionMode:i%2?"simultaneous":"normal"})});
      await api.lobbyAction(host.room.id,host.you,"ready",{ready:true,settings:host.room.settings});
      const before=await db.store.get(host.room.id),original=crypto.getRandomValues.bind(crypto);
      let seed=0;
      while(createGame(3,seed,[],{...roomConfig(host.room.settings),computerPlayers:[1,2],ultronComputerPlayers:[1,2]}).players[1].tribe.animal!=="lions")seed++;
      let started;
      try {
        crypto.getRandomValues=(a)=>{original(a);if(a instanceof Uint32Array&&a.length===1)a[0]=seed;return a;};
        started=await api.lobbyAction(host.room.id,host.you,"start",{version:before.version});
      } finally {crypto.getRandomValues=original;}
      const room=await db.store.get(host.room.id);
      assert.deepEqual(room.game.config.ultronComputerPlayers,[1,2]);
      assert.equal(room.game.players[1].tribe.animal,"lions");
      assert.equal(room.game.config.ultronLionRotation,lionRotationForStart(i));
      rotations.push(room.game.config.ultronLionRotation);
      for(const preferred of [0,1])assert.ok(rotations.filter(x=>x===preferred).length<=Math.floor(rotations.length/3));
      assert.equal(await db.store.ultronLionStarts(),i+1);
      assert.equal(computerStrategy(room.game,1),"ultron-2-live-1");
      assert.ok(started.game.players.every(p=>p.tribe));
      for(const secret of ["seed","rng","events","exploreBag","commands","simultaneous"])assert.equal(secret in started.game,false,secret);
      assert.ok(started.game.systems.filter(s=>!s.revealed).every(s=>s.template===null&&s.planets.length===0));
      await api.get(host.room.id,host.you);assert.equal(await db.store.ultronLionStarts(),i+1);
      await assert.rejects(()=>api.lobbyAction(host.room.id,host.you,"start",{version:before.version}),/closed/);
      assert.equal(await db.store.ultronLionStarts(),i+1);
    }
    const a=await api.create({name:"A",secret:key(),settings:settings()}),b=await api.create({name:"B",secret:key(),settings:settings()});
    const rooms=await Promise.all([a,b].map(h=>db.store.get(h.room.id)));
    for(const room of rooms){room.game=createGame(3,8,[],config);room.status="playing";room.game.config.ultronLionRotation=lionRotationForStart(6);}
    const saved=await Promise.all(rooms.map(r=>db.store.save(r,r.version,crypto.randomUUID(),undefined,undefined,undefined,{previous:6})));
    assert.equal(saved.filter(Boolean).length,1);assert.equal(await db.store.ultronLionStarts(),7);
    const loser=await db.store.get(rooms[saved.indexOf(false)].id);assert.equal(loser.status,"waiting");assert.equal(loser.game,null);
  } finally {db.close();}
});

for(const [count,format,actionMode] of [[2,"live","normal"],[7,"async","simultaneous"]])
test(`published expansion completes a ${count}-player ${format}/${actionMode} game through protected online commands`,async()=>{
  const db=sqliteStore(),api=new OnlineService(db.store),seats=[];
  try {
    const host=await api.create({name:"Player 1",secret:key(),settings:settings({capacity:count,edition:"expansion",format,actionMode,techPreset:"random"})});seats.push(host.you);
    for(let i=1;i<count;i++)seats.push((await api.join(host.room.id,{name:`Player ${i+1}`,secret:key()})).you);
    for(const seat of seats)await api.lobbyAction(host.room.id,seat,"ready",{ready:true,settings:host.room.settings});
    await api.lobbyAction(host.room.id,host.you,"start",{version:(await db.store.get(host.room.id)).version});
    let room=await db.store.get(host.room.id);
    // Controlled legal deals/seed; all subsequent mutations use the public API.
    room.game=createGame(count,count===2?57:34,[],{...config,techPreset:"random",actionMode});
    await db.store.save(room,room.version,crypto.randomUUID());
    for(let n=0;room.game.phase!=="finished"&&n<3500;n++){
      const owner=decisionOwners(room.game)[0],actor=decisionActor(room.game,owner),seat=room.members.find(m=>m.playerId===actor).id;
      const view=await api.get(room.id,seat),move=computerMove(room.game,owner);
      assert.ok(view.canAct&&move,`${n}/${room.game.phase}/${room.game.pending?.kind}`);
      await api.command(room.id,seat,{id:crypto.randomUUID(),revision:room.game.revision,decisionId:view.decisionId,command:move.command,confirmIntent:true,confirmReserve:true});
      room=await db.store.get(room.id);
    }
    assert.equal(room.status,"finished");assert.equal(room.game.phase,"finished");
    assert.equal(room.game.scores.length,count);
    assert.deepEqual(replayGame(room.game),room.game);
    for(const seat of seats){const view=await api.get(room.id,seat);assert.equal(view.game.scores.length,count);assert.ok(view.game.scores.every(s=>[0,3].includes(s.objective)));}
  } finally {db.close();}
});
