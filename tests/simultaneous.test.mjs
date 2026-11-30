import test from "node:test";
import assert from "node:assert/strict";
import {
  setup,
  step,
  applyCommand,
  botCommand,
  replayGame,
  tech,
  CARD_MAP,
} from "./helpers.mjs";
import {
  actionView,
  simultaneousOwners,
} from "../work/compiled/simultaneous.js";

import { planned, choose, ready, simBot } from "./sim-helpers.mjs";

test("choices reserve slots only on reveal, then independently resolve one shared turn", () => {
  let g = planned(7),
    before = structuredClone(g);
  g = applyCommand(g, 6, {
    type: "simSelect",
    system: g.players[6].home,
    slot: "produce",
  });
  assert.deepEqual(
    g.systems.map((s) => s.tokens),
    before.systems.map((s) => s.tokens),
  );
  assert.equal(g.players[6].used.length, 0);
  assert.throws(
    () =>
      applyCommand(g, 6, {
        type: "simSelect",
        system: g.players[6].home,
        slot: "move",
      }),
    /once|turn/,
  );
  assert.throws(
    () =>
      applyCommand(g, 0, {
        type: "resolve",
        system: g.players[0].home,
        action: "move",
      }),
    /lock a secret/,
  );
  g = choose(g);
  assert.equal(g.simultaneous.stage, "review");
  assert.ok(g.players.every((p) => p.used.length === 1));
  g = ready(g);
  for (const owner of [6, 2, 5, 0, 4, 1, 3]) {
    const choice = g.simultaneous.choices[owner];
    g = applyCommand(g, owner, { type: "resolve", ...choice, invest: true });
  }
  assert.equal(g.simultaneous.wave, 2);
  assert.equal(g.simultaneous.stage, "choose");
  assert.deepEqual(replayGame(g), g);
});

test("one dependency orders the entire revealed group by action then player order", () => {
  let g = planned(4);
  for (const [owner, slot] of [
    [0, "attack"],
    [1, "settle"],
    [2, "move"],
    [3, "move"],
  ])
    g = applyCommand(g, owner, {
      type: "simSelect",
      system: g.players[owner].home,
      slot,
    });
  for (const owner of [1, 2, 0, 3])
    g = applyCommand(g, owner, { type: "simReady", dependency: owner === 0 });
  for (const owner of [2, 3, 1, 0]) {
    assert.deepEqual(simultaneousOwners(g), [owner]);
    const other = (owner + 1) % 4;
    if (!g.simultaneous.frames[other].done)
      assert.throws(
        () =>
          applyCommand(g, other, {
            type: "resolve",
            ...g.simultaneous.choices[other],
            invest: true,
          }),
        /turn/,
      );
    g = applyCommand(g, owner, {
      type: "resolve",
      ...g.simultaneous.choices[owner],
      invest: true,
    });
  }
  assert.equal(g.simultaneous.wave, 2);
});

test("parallel nested Tech decisions stay with their actor while peers complete actions", () => {
  let g = planned(3);
  tech(g, 0, "population-explosion");
  tech(g, 0, "government-incentives");
  tech(g, 0, "frontier-pioneer");
  tech(g, 0, "rapid-advance");
  tech(g, 0, "spice");
  g = ready(choose(g, ["produce"]));
  g = applyCommand(g, 0, { type: "resolve", ...g.simultaneous.choices[0] });
  const waiting = structuredClone(actionView(g, 0).pending);
  assert.ok(waiting);
  g = applyCommand(g, 2, {
    type: "resolve",
    ...g.simultaneous.choices[2],
    invest: true,
  });
  assert.deepEqual(actionView(g, 0).pending, waiting);
  g = applyCommand(g, 1, {
    type: "resolve",
    ...g.simultaneous.choices[1],
    invest: true,
  });
  for (let n = 0; g.simultaneous.wave === 1 && n < 100; n++) {
    const view = actionView(g, 0);
    g = applyCommand(g, 0, botCommand(view));
  }
  assert.equal(g.simultaneous.wave, 2);
  assert.equal(g.log.filter((l) => /Spice:/.test(l.text)).length, 1);
});

test("simultaneous content excludes Gravity Drive/Cyber Attack and replaces preset exclusions legally", () => {
  for (let seed = 1; seed <= 35; seed++) {
    const g = setup(4, seed, {
      techPreset: seed % 2 ? "random" : "aggressive",
      scenario: "standard",
      events: "full",
      actionMode: "simultaneous",
    });
    assert.equal(g.market.length, 10);
    assert.equal(new Set(g.market).size, 10);
    assert.ok(!g.market.includes("tech.gravity-drive"));
    assert.ok(!g.events.includes("event.cyber-attack"));
  }
  for (const preset of [
    "family",
    "aggressive",
    "cunning",
    "economic",
    "peaceful",
  ]) {
    const config = { techPreset: preset, scenario: "standard", events: "full" };
    const normal = setup(4, 31, config),
      simultaneous = setup(4, 31, { ...config, actionMode: "simultaneous" });
    const replacements = simultaneous.market.filter(
      (id) => !normal.market.includes(id),
    );
    assert.equal(
      replacements.length,
      normal.market.includes("tech.gravity-drive") ? 1 : 0,
    );
    assert.ok(
      replacements.every((id) => [2, 3].includes(Number(CARD_MAP[id].cost))),
    );
  }
});

test("Flexibility chooses its performed action publicly before dependency priority is set", () => {
  let g = planned(3, { events: "full" });
  g.activeEvent = { id: "event.flexibility", owner: 1, round: g.round };
  g = choose(g, ["attack"]);
  assert.throws(
    () =>
      applyCommand(g, 0, {
        type: "simReady",
        dependency: true,
        action: "move",
      }),
    /Flexibility/,
  );
  g = applyCommand(g, 0, { type: "simReady", dependency: true });
  g = applyCommand(g, 1, {
    type: "simReady",
    dependency: false,
    action: "move",
  });
  g = applyCommand(g, 2, { type: "simReady", dependency: false });
  assert.deepEqual(simultaneousOwners(g), [1]);
  assert.equal(g.simultaneous.choices[1].slot, "attack");
  assert.equal(g.simultaneous.choices[1].action, "move");
});

test("Insurance rewards blocked owners once per simultaneous turn while own tokens remain", () => {
  let g = setup(3, 97, {
    techPreset: "random",
    events: "simpler",
    scenario: "standard",
    actionMode: "simultaneous",
  });
  tech(g, 0, "insurance");
  const target = g.players[1].home;
  while (g.phase === "plan") g = step(g, { type: "plan", system: target });
  assert.equal(g.simultaneous.stage, "insurance");
  assert.equal(g.turn, 0);
  const before = g.players[0].credits;
  g = step(g, { type: "insurance" });
  assert.equal(g.players[0].credits, before + 1);
  assert.equal(g.simultaneous.stage, "choose");
  assert.deepEqual(g.simultaneous.participants, [2]);
  g = ready(choose(g));
  g = applyCommand(g, 2, {
    type: "resolve",
    ...g.simultaneous.choices[2],
    invest: true,
  });
  assert.equal(g.simultaneous.wave, 2);
  assert.equal(g.simultaneous.stage, "insurance");
  g = step(g, { type: "insurance" });
  assert.equal(g.players[0].credits, before + 2);
});

test("all player counts finish and replay simultaneous games with ordered and concurrent turns", () => {
  for (const count of [2, 3, 4, 5, 6, 7]) {
    let g = setup(count, count * 24, {
      techPreset: "random",
      scenario: "standard",
      events: "full",
      actionMode: "simultaneous",
    });
    for (let n = 0; n < 6000 && g.phase !== "finished"; n++) {
      const { owner, command } = simBot(g);
      g = applyCommand(g, owner, command);
    }
    assert.equal(
      g.phase,
      "finished",
      `${count} players: ${g.phase} ${g.pending?.kind}`,
    );
    assert.deepEqual(replayGame(g), g);
  }
});
