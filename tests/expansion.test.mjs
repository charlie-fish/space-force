import test from "node:test";
import assert from "node:assert/strict";
import {
  createGame,
  applyCommand,
  assertInvariants,
  canMove,
  production,
  system,
  scoreGame,
  purchaseReason,
  sabotageTargets,
  featureOptions,
  attackTargetAllowed,
  eventIs,
  boardConnected,
} from "../work/compiled/engine.js";
import { computerObservation } from "../work/compiled/computer.js";
import { computerMove } from "../work/compiled/computer-expansion.js";
import {
  ANIMALS,
  OBJECTIVES,
  objectiveProgress,
  printedTechValue,
} from "../work/compiled/tribes.js";
import {
  legalHomeSystems,
  dolphinOptions,
  lionTechOptions,
  reinforcementSystems,
  ensureSizeThree,
} from "../work/compiled/expansion-engine.js";
import {
  simultaneousOwners,
  actionView,
} from "../work/compiled/simultaneous.js";
import { restoreGame } from "../work/compiled/persistence.js";
import { migrationPlan } from "../work/compiled/migration.js";
import { ART, CARD_MAP } from "../work/compiled/content.js";
import { harness } from "./ui-harness.mjs";
const config = {
  edition: "expansion",
  techPreset: "random",
  events: "full",
  scenario: "standard",
};
const step = (g, c) => applyCommand(g, g.turn, c);
function automatic(g, until = (g) => g.phase !== "homes") {
  for (let i = 0; i < 100; i++) {
    if (until(g)) return g;
    const m = computerMove(g, g.turn);
    g = applyCommand(g, m.owner, m.command);
  }
  throw Error("Setup did not finish");
}
function animalGame(animal, n = 3, mode = "normal") {
  for (let seed = 0; seed < 1000; seed++) {
    let g = createGame(n, seed, [], {
      ...config,
      actionMode: mode,
      computerPlayers: Array.from({ length: n }, (_, i) => i),
    });
    if (g.players[0].tribe.animal !== animal) continue;
    g = automatic(g);
    g.config.computerPlayers = [];
    return g;
  }
  throw Error("No seed");
}
function fixture(animal, n = 3) {
  const g = animalGame(animal, n);
  g.phase = "actions";
  g.turn = 0;
  g.pending = null;
  g.context = null;
  for (const p of g.players) {
    p.unplaced = 0;
    p.used = [];
    p.investedActions = [];
  }
  for (const s of g.systems) s.tokens = [];
  system(g, g.players[0].home).tokens = [0];
  system(g, g.players[1].home).tokens = [1];
  return g;
}
const drain = (g) => {
  while (g.pending?.kind === "ack") g = step(g, { type: "acknowledge" });
  return g;
};
function addTech(g, id, tech) {
  g.players[id].techs.push(tech);
  g.players[id].reserve--;
}
function addShips(g, s, id, n) {
  s.ships[id] += n;
  g.players[id].reserve -= n;
}
function eventPosition(g, id, owner = 1) {
  g.phase = "event";
  g.turn = owner;
  g.context = null;
  g.pending = { kind: "eventSelect" };
  g.revealedEvents = [id, "event.ragnarok"].filter(
    (x, i, a) => a.indexOf(x) === i,
  );
  if (g.revealedEvents.length === 1)
    g.revealedEvents.push("event.capital-injection");
  g.auction = { bids: g.players.map(() => 0), winner: owner, paid: 0 };
  g.activeEvent = null;
  return g;
}

test("all 12 public Objectives and Power Animals are dealt without replacement before home choice", () => {
  assert.equal(Object.keys(OBJECTIVES).length, 12);
  assert.equal(Object.keys(ANIMALS).length, 12);
  for (let n = 2; n <= 7; n++)
    for (const homeSystems of ["normal", "symmetrical"]) {
      let g = createGame(n, 51, [], { ...config, homeSystems });
      assert.equal(g.pending.after.kind, "tribeIntro");
      assert.ok(g.players.every((p) => p.home === null));
      assert.equal(new Set(g.players.map((p) => p.tribe.animal)).size, n);
      g = automatic(g);
      assert.equal(g.phase, "plan");
      assertInvariants(g);
      assert.equal(
        g.players.find((p) => p.tribe.animal === "rats")?.reserve ?? 38,
        38,
      );
    }
});
test("the frozen Base game retains its original identity and has no expansion fields", () => {
  const g = createGame(3, 51);
  assert.equal(g.engine, "1.4.0");
  assert.equal(g.schema, 11);
  assert.equal(g.expansion, undefined);
  assert.ok(g.players.every((p) => !p.tribe && !p.sparkly));
});
test("all Objective boundaries use the requested player-count thresholds and +3 only at final scoring", () => {
  for (const n of [2, 3, 4, 7]) {
    const g = animalGame("rats", n),
      p = g.players[0];
    for (const s of g.systems) {
      p.reserve += s.ships[0] + s.planets.reduce((a, q) => a + q.owners[0], 0);
      s.ships[0] = 0;
      for (const q of s.planets) q.owners[0] = 0;
    }
    for (const [objective, target, metric, upper] of [
      ["cautious", 5, "reserve", false],
      ["wealthy", 6, "credits", false],
      ["economical", 8, "ships", true],
      ["sprawling", 8, "ships", false],
    ]) {
      p.tribe.objective = objective;
      const set = (v) => {
        if (metric === "ships") g.systems[0].ships[0] = v;
        else p[metric] = v;
      };
      set(target);
      assert.equal(objectiveProgress(g, 0).met, true, objective);
      set(target + (upper ? 1 : -1));
      assert.equal(objectiveProgress(g, 0).met, false, objective);
      set(target);
    }
    p.tribe.objective = "cautious";
    p.reserve = 6;
    assert.equal(scoreGame(g)[0].objective, 0);
    g.phase = "finished";
    const s = scoreGame(g)[0];
    assert.equal(s.objective, 3);
    assert.equal(s.total, s.planets + s.systems + s.techs + 3);
  }
});
test("Diverse, Fertile, Amicable, Invasive, Threatening and Ubiquitous count planets, ownership and systems correctly", () => {
  const g = animalGame("rats", 4),
    p = g.players[0];
  for (const s of g.systems) {
    s.ships[0] = 0;
    s.planets = [];
  }
  const owners = (n) => [n, 1, 0, 0];
  for (let i = 0; i < 4; i++)
    g.systems[i].planets = Array.from({ length: 4 }, (_, j) => ({
      id: `p${i}-${j}`,
      capacity: i === 0 ? 1 : i === 1 ? 2 : 3,
      owners: i === 0 ? [1, 0, 0, 0] : owners(1),
      home: false,
      blocked: false,
    }));
  for (const id of ["amicable", "diverse", "fertile"]) {
    p.tribe.objective = id;
    assert.equal(objectiveProgress(g, 0).met, true, id);
  }
  const opponent = system(g, g.players[1].home);
  opponent.planets = [
    {
      id: "enemy-home",
      capacity: 6,
      home: true,
      blocked: false,
      owners: owners(2),
    },
  ];
  p.tribe.objective = "invasive";
  assert.equal(objectiveProgress(g, 0).met, true);
  opponent.ships[0] = 4;
  p.tribe.objective = "threatening";
  assert.equal(objectiveProgress(g, 0).met, true);
  g.systems.slice(0, 3).forEach((s) => (s.ships[0] = 2));
  p.tribe.objective = "ubiquitous";
  assert.equal(objectiveProgress(g, 0).met, true);
});
test("Bright and Primitive exclude Lions starting Tech, use printed costs and value Sabotage at zero", () => {
  const g = animalGame("lions", 2),
    p = g.players[0];
  p.techs = [p.tribe.lionTech, "tech.sabotage", "tech.research-lab"];
  assert.equal(printedTechValue(p), Number(CARD_MAP["tech.research-lab"].cost));
  p.tribe.objective = "bright";
  assert.equal(objectiveProgress(g, 0).met, false);
  p.tribe.objective = "primitive";
  assert.equal(objectiveProgress(g, 0).met, true);
});
test("Ants have one home Settlement and two opponent-home Settlements; Rats have 45 rockets and 4 starting Ships", () => {
  for (const animal of ["ants", "rats"]) {
    const g = animalGame(animal),
      p = g.players[0],
      home = system(g, p.home);
    assert.equal(
      home.planets.find((p) => p.home).owners[0],
      animal === "ants" ? 1 : 3,
    );
    assert.equal(home.ships[0], animal === "rats" ? 4 : 3);
    if (animal === "ants")
      assert.equal(
        g.systems
          .filter((s) => s.id !== p.home)
          .flatMap((s) => s.planets)
          .reduce((a, p) => a + p.owners[0], 0),
        2,
      );
    assertInvariants(g);
  }
});
test("Dolphins have a separate connected three-planet warp system and never take Adams in seven-player games", () => {
  for (const homeSystems of ["normal", "symmetrical"]) {
    let g = createGame(7, 0, [], { ...config, homeSystems });
    g = automatic(g);
    const p = g.players.find((p) => p.tribe.animal === "dolphins");
    assert.ok(p);
    assert.notEqual(system(g, p.home).template, "system.adams");
    const s = g.systems.find((s) => s.role === "dolphin");
    assert.equal(s.planets.length, 3);
    assert.ok(s.planets.every((p) => p.capacity === 1));
    assert.equal(ART.systems[s.template].fixedWarps.length, 1);
    assert.equal(boardConnected(g), true);
    assertInvariants(g);
  }
});
test("Lions starting Tech is exclusive and protected from Sabotage and is a normal Tech point", () => {
  const g = animalGame("lions"),
    id = g.players[0].tribe.lionTech;
  assert.ok(id);
  assert.ok(!g.market.includes(id));
  assert.match(purchaseReason(g, id, 1), /exclusive/i);
  g.turn = 1;
  assert.ok(!sabotageTargets(g).some((t) => t.tech === id));
  assert.equal(scoreGame(g)[0].techs, 1);
});
test("Hares use a face-up two-step path and respect asteroid edges", () => {
  const g = animalGame("hares"),
    [a, b, c] = g.systems;
  Object.assign(a, { q: 0, r: 0, rotation: 0, extraEdges: [] });
  Object.assign(b, { q: 1, r: 0, rotation: 0, extraEdges: [] });
  Object.assign(c, { q: 2, r: 0, rotation: 0, extraEdges: [] });
  // Use a no-asteroid template so this tests the added path rule directly.
  for (const s of [a, b, c]) {
    s.template = Object.values(ART.systems).find(
      (a) => !a.blockedEdges.length && !a.fixedWarps.length,
    ).id;
    s.revealed = true;
  }
  for (const s of g.systems.slice(3)) {
    s.q += 100;
    s.r += 100;
  }
  assert.equal(canMove(g, 0, a, c), true);
  b.revealed = false;
  assert.equal(canMove(g, 0, a, c), false);
  b.revealed = true;
  a.extraEdges = [0];
  assert.equal(canMove(g, 0, a, c), false);
  addTech(g, 0, "tech.agility");
  assert.equal(canMove(g, 0, a, c), true);
});
test("Storks can allocate Reinforcements anywhere face-up, but Investments retain settlement restrictions", () => {
  const g = animalGame("storks"),
    s = g.systems.find(
      (s) => s.revealed && !s.planets.some((p) => p.owners[0]),
    );
  assert.ok(reinforcementSystems(g, 0).some((q) => q.id === s.id));
  g.phase = "reinforce";
  g.turn = 0;
  const next = step(g, { type: "allocate", credits: 0, ships: { [s.id]: 1 } });
  assert.equal(system(next, s.id).ships[0], s.ships[0] + 1);
  g.phase = "investments";
  g.players[0].reserve--;
  g.players[0].invested = 1;
  assert.throws(
    () => step(g, { type: "allocate", credits: 0, ships: { [s.id]: 1 } }),
    /Place Ships/,
  );
});
test("Chameleons pay permanent card markers, consume the original slot, and cannot reuse a printed slot", () => {
  let g = fixture("chameleons"),
    s = system(g, g.players[0].home);
  g = step(g, {
    type: "resolve",
    system: s.id,
    slot: "attack",
    action: "produce",
    power: { action: "produce" },
    credits: 0,
  });
  g = drain(g);
  assert.equal(g.players[0].tribe.tokens, 1);
  assert.deepEqual(g.players[0].tribe.actions, ["produce"]);
  assert.ok(g.players[0].used.includes("attack"));
  assertInvariants(g);
  g.phase = "actions";
  g.turn = 0;
  g.pending = null;
  g.context = null;
  system(g, s.id).tokens = [0];
  assert.throws(
    () =>
      step(g, {
        type: "resolve",
        system: s.id,
        slot: "move",
        action: "produce",
        power: { action: "produce" },
      }),
    /unused Chameleon/,
  );
});
test("Newts redirect the active system and leave spent markers on the card", () => {
  let g = fixture("newts"),
    home = system(g, g.players[0].home),
    other = system(g, g.players[1].home);
  addShips(g, other, 0, 1);
  const planet = other.planets.find(
    (p) => p.capacity > p.owners.reduce((a, b) => a + b, 0),
  );
  g = step(g, {
    type: "resolve",
    system: home.id,
    action: "settle",
    power: { system: other.id },
    settlements: { [planet.id]: 1 },
  });
  g = drain(g);
  assert.equal(
    system(g, other.id).planets.find((q) => q.id === planet.id).owners[0],
    1,
  );
  assert.equal(g.players[0].tribe.tokens, 1);
  assertInvariants(g);
});
test("Elephants can receive the selecting player benefit in player order and ignore losses", () => {
  let g = eventPosition(animalGame("elephants"), "event.capital-injection");
  g = step(g, { type: "selectEvent", event: "event.capital-injection" });
  assert.equal(g.turn, 0);
  assert.equal(g.pending.animal, "elephants");
  g = step(g, { type: "animal", mode: "apply" });
  const order = [];
  while (g.phase === "event") {
    if (g.pending?.kind === "eventChoice") {
      order.push(g.turn);
      g = step(g, { type: "eventChoice", amount: 10 });
    } else g = step(g, { type: "acknowledge" });
  }
  assert.deepEqual(order, [0, 1]);
  assert.equal(g.players[0].tribe.tokens, 1);
  assert.equal(g.players[0].credits, 10);
  assert.equal(g.players[1].credits, 10);
  g = eventPosition(g, "event.communist-decree");
  g = step(g, { type: "selectEvent", event: "event.communist-decree" });
  g = step(g, { type: "animal", mode: "ignore" });
  assert.equal(g.players[0].credits, 10);
  assert.equal(g.players[0].tribe.tokens, 2);
});
test("Elephants cannot modify any of the five excluded Events", () => {
  for (const id of [
    "ragnarok",
    "cyber-attack",
    "galactic-summit",
    "prophecy",
    "technological-singularity",
  ]) {
    let g = eventPosition(animalGame("elephants"), `event.${id}`);
    g = step(g, { type: "selectEvent", event: `event.${id}` });
    assert.notEqual(g.pending?.kind, "animal", id);
    assert.equal(g.players[0].tribe.tokens, 0);
  }
});
test("Elephant opt-out preserves Migration pieces and ongoing Event choices apply to extra beneficiaries", () => {
  const g = animalGame("elephants");
  g.engine = "2.0.0-expansion.7";
  g.content = "tribes-objectives-powers-7";
  g.activeEvent = { id: "event.migration", owner: 1, round: 1, ignore: [0] };
  const ids = [g.players[0].home, g.players[1].home],
    planet = system(g, ids[0]).planets.find((p) => p.owners[0]);
  const placements = {
    [planet.id]: planet.owners.map((n, id) => (id === 0 ? n - 1 : n)),
  };
  assert.throws(() => migrationPlan(g, ids, placements), /Elephants/);
  g.activeEvent = { id: "event.spacetime-rip", owner: 1, round: 1, apply: [0] };
  assert.equal(eventIs(g, "spacetime-rip", 0), true);
});
test("Minks react only to actual opponent Explore-credit gains", () => {
  let g = fixture("minks"),
    actor = 1,
    s = system(g, g.players[actor].home),
    q = s.planets.find((p) => !p.home);
  g.turn = actor;
  s.tokens = [actor];
  q.explore = "credit2";
  q.owners = g.players.map(() => 0);
  g = step(g, {
    type: "resolve",
    system: s.id,
    action: "settle",
    settlements: { [q.id]: 1 },
  });
  assert.equal(g.pending.kind, "ack");
  g = step(g, { type: "acknowledge" });
  assert.equal(g.pending.kind, "animal");
  assert.equal(g.turn, 0);
  const before = g.players[0].credits;
  g = step(g, { type: "animal", amount: 3 });
  assert.equal(g.players[0].credits, before + 3);
  g = drain(g);
  assertInvariants(g);
});
test("Pangolins can add a direct Settlement after an opponent ATTACK completes", () => {
  let g = fixture("pangolins"),
    s = system(g, g.players[0].home),
    target = s.planets.find((p) => p.home);
  g.turn = 1;
  s.tokens = [1];
  addShips(g, s, 1, 1);
  g = step(g, {
    type: "resolve",
    system: s.id,
    action: "attack",
    attack: { sacrifice: 1, ships: { 0: 1 }, settlements: {} },
  });
  assert.equal(g.pending.kind, "animal");
  assert.equal(g.turn, 0);
  const before = target.owners[0];
  g = step(g, { type: "animal", planet: target.id });
  g = drain(g);
  assert.equal(
    system(g, s.id).planets.find((q) => q.id === target.id).owners[0],
    before + 1,
  );
  assertInvariants(g);
});
test("Tortoises freely choose sparkly placements and ATTACK cannot sacrifice or destroy those rockets", () => {
  let g = fixture("tortoises"),
    s = system(g, g.players[0].home),
    n = production(g, s);
  g = step(g, { type: "resolve", system: s.id, action: "produce", credits: 0 });
  assert.equal(g.pending.kind, "sparkly");
  g = step(g, {
    type: "sparkly",
    placements: { reserve: 5 - n, [`ships:${s.id}`]: n },
  });
  assert.equal(g.players[0].sparkly[`ships:${s.id}`], n);
  assertInvariants(g);
  g.phase = "actions";
  g.pending = null;
  g.context = null;
  g.turn = 1;
  system(g, s.id).tokens = [1];
  addShips(g, system(g, s.id), 1, 10);
  const all = system(g, s.id).ships[0];
  assert.throws(
    () =>
      step(g, {
        type: "resolve",
        system: s.id,
        action: "attack",
        attack: { sacrifice: 10, ships: { 0: all }, settlements: {} },
      }),
    /Sparkly/,
  );
  g.turn = 0;
  system(g, s.id).tokens = [0];
  g.players[0].used = [];
  assert.throws(
    () =>
      step(g, {
        type: "resolve",
        system: s.id,
        action: "attack",
        attack: { sacrifice: all, ships: {}, settlements: {} },
      }),
    /Sparkly/,
  );
});
test("Newts resolve after all other actions, including opponent ATTACK, without waiting deadlocks", () => {
  let g = animalGame("newts", 3, "simultaneous");
  while (g.phase === "plan")
    g = step(g, { type: "plan", system: g.players[g.turn].home });
  for (const owner of [...simultaneousOwners(g)])
    g = applyCommand(g, owner, {
      type: "simSelect",
      system: g.players[owner].home,
      slot: owner === 0 ? "produce" : "attack",
    });
  for (const owner of [1, 2])
    if (g.simultaneous.frames[owner].choosePower)
      g = applyCommand(g, owner, { type: "simPower", skip: true });
  assert.ok(!simultaneousOwners(g).includes(0));
  for (const owner of [1, 2])
    g = applyCommand(g, owner, {
      type: "resolve",
      system: g.players[owner].home,
      action: "attack",
      invest: true,
    });
  assert.deepEqual(simultaneousOwners(g), [0]);
});
test("Chameleon simultaneous action replacement follows the performed action’s attack barrier", () => {
  let g = animalGame("chameleons", 3, "simultaneous");
  while (g.phase === "plan")
    g = step(g, { type: "plan", system: g.players[g.turn].home });
  for (const owner of [...simultaneousOwners(g)])
    g = applyCommand(g, owner, {
      type: "simSelect",
      system: g.players[owner].home,
      slot: owner === 0 ? "attack" : "produce",
    });
  g = applyCommand(g, 0, { type: "simPower", action: "produce" });
  assert.ok(simultaneousOwners(g).includes(0));
  assert.equal(g.simultaneous.choices[0].action, "produce");
  g = applyCommand(g, 0, {
    type: "resolve",
    system: g.players[0].home,
    action: "produce",
    slot: "attack",
    credits: 0,
  });
  assert.equal(g.players[0].tribe.tokens, 1);
});
test("expansion saves retain their separate rules identity and deterministic replay", () => {
  let g = createGame(3, 121, [], config);
  g = step(g, { type: "acknowledge" });
  assert.deepEqual(restoreGame(structuredClone(g)), g);
  assert.equal(g.engine, "2.0.0-expansion.8");
});
test("local setup exposes Base/Expansion, announces Tribes, and keeps their toggle below Players & supply", () => {
  const h = harness();
  h.input('[data-setting="edition"]', "expansion");
  h.root
    .querySelector("#setup-form")
    .dispatchEvent(
      new h.window.Event("submit", { bubbles: true, cancelable: true }),
    );
  assert.ok(h.root.querySelector(".tribe-intro"));
  assert.match(
    h.root.querySelector(".tribe-intro").textContent,
    /Other Tribes/,
  );
  const roster = h.root.querySelector(".player-roster"),
    tribes = h.root.querySelector(".tribes");
  assert.ok(
    roster.compareDocumentPosition(tribes) &
      h.window.Node.DOCUMENT_POSITION_FOLLOWING,
  );
  h.click('[data-action="acknowledge"]');
  assert.ok(h.root.querySelector(".tribe-intro"));
  h.close();
});

test("the two-player last reveal safeguard draws a size-3 tile from the unused box without moving pieces or tokens", () => {
  let g;
  for (let seed = 0; seed < 1000; seed++) {
    const candidate = createGame(2, seed, [], config);
    if (
      candidate.systems.every((s) => s.planets.every((p) => p.capacity !== 3))
    ) {
      g = candidate;
      break;
    }
  }
  assert.ok(g, "A valid all-small original map exists");
  const target = g.systems.find((s) => !s.revealed),
    used = g.systems.map((s) => s.template);
  for (const s of g.systems) if (s.id !== target.id) s.revealed = true;
  target.tokens = [0, 1];
  target.ships = [1, 2];
  const position = [target.id, target.q, target.r];
  ensureSizeThree(g, target);
  assert.ok(target.planets.some((p) => p.capacity === 3));
  assert.ok(!used.includes(target.template));
  assert.deepEqual([target.id, target.q, target.r], position);
  assert.deepEqual(target.tokens, [0, 1]);
  assert.deepEqual(target.ships, [1, 2]);
  assert.equal(target.revealed, false);
});
test("Tortoises start with all five sparkly rockets in Reserve for normal and mirrored homes", () => {
  for (const homeSystems of ["normal", "symmetrical"]) {
    let g;
    for (let seed = 0; seed < 1000; seed++) {
      g = createGame(3, seed, [], { ...config, homeSystems });
      if (g.players.some((p) => p.tribe.animal === "tortoises")) break;
    }
    g = automatic(g);
    const p = g.players.find((p) => p.tribe.animal === "tortoises");
    assert.deepEqual(p.sparkly, { reserve: 5 });
    assertInvariants(g);
  }
});
test("sparkly Settlements remain vulnerable to Planet Killer, and blue casualties can return as Credits", () => {
  let g = fixture("tortoises"),
    s = system(g, g.players[0].home),
    planet = s.planets.find((q) => !q.home);
  // Move a single existing ordinary home Settlement to this planet, with one sparkly Reserve rocket replacing it.
  const home = s.planets.find((q) => q.home);
  home.owners[0]--;
  planet.owners[0] = 1;
  g.players[0].sparkly = { reserve: 4, [`settlements:${planet.id}`]: 1 };
  addTech(g, 1, "tech.planet-killer");
  g.phase = "tech";
  g.turn = 1;
  g.pending = { kind: "feature", tech: "tech.planet-killer", optional: false };
  g.context = null;
  g = step(g, { type: "feature", system: s.id, planet: planet.id });
  assert.equal(
    system(g, s.id).planets.find((q) => q.id === planet.id).blocked,
    true,
  );
  assert.equal(
    system(g, s.id).planets.find((q) => q.id === planet.id).owners[0],
    0,
  );
  if (g.pending?.kind === "sparkly")
    g = step(g, { type: "sparkly", placements: g.players[0].sparkly });
  assertInvariants(g);
  assert.equal(
    Object.values(g.players[0].sparkly).reduce((a, b) => a + b, 0),
    5,
  );
});
test("sparkly allocation cannot relocate blue rockets between unchanged systems or change committed rocket counts", () => {
  let g = fixture("tortoises"),
    s = system(g, g.players[0].home);
  g = step(g, { type: "resolve", system: s.id, action: "produce", credits: 0 });
  assert.equal(g.pending.kind, "sparkly");
  const before = structuredClone(g.systems.map((s) => s.ships));
  assert.throws(
    () =>
      step(g, {
        type: "sparkly",
        placements: { reserve: 4, [`ships:${g.players[1].home}`]: 1 },
      }),
    /limits/,
  );
  g = step(g, { type: "sparkly", placements: { reserve: 5 } });
  assert.deepEqual(
    g.systems.map((s) => s.ships),
    before,
  );
});
test("Pangolin reactions can interrupt a simultaneous frame and return control to the original action", () => {
  let g = animalGame("pangolins", 3, "simultaneous"),
    home = system(g, g.players[0].home);
  addShips(g, home, 1, 2);
  while (g.phase === "plan")
    g = step(g, {
      type: "plan",
      system: g.turn === 1 ? home.id : g.players[g.turn].home,
    });
  for (const owner of [...simultaneousOwners(g)])
    g = applyCommand(g, owner, {
      type: "simSelect",
      system: g.systems.find((s) => s.tokens.at(-1) === owner).id,
      slot: "attack",
    });
  for (const owner of [...simultaneousOwners(g)])
    if (g.simultaneous.frames[owner].choosePower)
      g = applyCommand(g, owner, { type: "simPower", skip: true });
  g = applyCommand(g, 1, {
    type: "resolve",
    system: home.id,
    action: "attack",
    attack: { sacrifice: 1, ships: { 0: 1 }, settlements: {} },
  });
  assert.deepEqual(simultaneousOwners(g), [0]);
  assert.equal(actionView(g, 0).pending.animal, "pangolins");
  g = applyCommand(g, 0, { type: "animal", skip: true });
  assert.equal(g.simultaneous.frames[1].done, true);
  assertInvariants(g);
});
test("an Elephant opting out of Alliance is free of its imposed attack restriction", () => {
  const g = animalGame("elephants");
  g.activeEvent = {
    id: "event.alliance",
    owner: 1,
    round: 1,
    ally: 0,
    ignore: [0],
  };
  assert.equal(attackTargetAllowed(g, 0, 1, "ships"), true);
});
test("expansion computer decisions do not depend on hidden faces, deck order, RNG or another seat’s bid", () => {
  for (const animal of ["lions", "tortoises", "newts", "elephants"]) {
    const g = animalGame(animal),
      a = computerMove(g, 0),
      changed = structuredClone(g);
    changed.seed = 123;
    changed.rng = 123;
    changed.events.reverse();
    changed.exploreBag.reverse();
    for (const s of changed.systems.filter((s) => !s.revealed)) {
      s.template = "system.dolphin";
      s.rotation = 5;
      s.planets = [];
    }
    assert.deepEqual(computerMove(changed, 0), a, animal);
    assert.deepEqual(
      computerObservation(g, 0),
      computerObservation(changed, 0),
      animal,
    );
  }
});
test("Dolphin vector manifest has three valid settlement slots, one warp and no asteroid edge", () => {
  const art = ART.systems["system.dolphin"];
  assert.equal(art.planets.length, 3);
  assert.ok(art.planets.every((p) => p.settlementSlots.length === 1));
  assert.equal(art.fixedWarps.length, 1);
  assert.deepEqual(art.blockedEdges, []);
});

test("sparkly rocket identity follows separate chronological transfer paths, including net-zero turnover", async () => {
  const { sparklyFlow } = await import("../work/compiled/rocket-trace.js");
  const trace = {
    counts: { reserve: 10, credits: 0, "ships:a": 2, "settlements:p": 0 },
    blue: { reserve: 5 },
    steps: [
      { out: { reserve: 2 }, into: { credits: 2 }, protected: [] },
      { out: { "ships:a": 1 }, into: { "settlements:p": 1 }, protected: [] },
    ],
  };
  assert.equal(
    sparklyFlow(trace, { reserve: 3, credits: 1, "settlements:p": 1 }),
    null,
    "An Explore Credit cannot become an unrelated committed Settlement",
  );
  assert.ok(sparklyFlow(trace, { reserve: 3, credits: 2 }));
  const turnover = {
    counts: { reserve: 10, credits: 3 },
    blue: { credits: 3, reserve: 2 },
    steps: [
      { out: { credits: 3 }, into: { reserve: 3 }, protected: [] },
      { out: { reserve: 3 }, into: { credits: 3 }, protected: [] },
    ],
  };
  assert.ok(sparklyFlow(turnover, { reserve: 5 }));
  assert.ok(sparklyFlow(turnover, { reserve: 2, credits: 3 }));
});
test("sparkly transfer checkpoints contain no hidden planet identities or counts", () => {
  let g = fixture("tortoises"),
    s = system(g, g.players[0].home);
  g = step(g, { type: "resolve", system: s.id, action: "produce", credits: 0 });
  assert.equal(g.pending.kind, "sparkly");
  const serial = JSON.stringify(g.pending.flow);
  for (const hidden of g.systems.filter((s) => !s.revealed))
    for (const p of hidden.planets) assert.ok(!serial.includes(p.id));
});

test("Lions retain a visible exclusive starting card in the Techs view with no purchase controls", () => {
  const g = animalGame("lions"),
    id = g.players[0].tribe.lionTech,
    h = harness();
  h.app.setGame(g);
  h.click('[data-view="techs"]');
  const card = h.root.querySelector(`.tech-card[data-tech-id="${id}"]`);
  assert.ok(card);
  assert.match(card.textContent, /exclusive to/);
  assert.ok(!card.querySelector('[data-action="buy"]'));
  h.close();
});
test("Tortoises can finish the final physical colour choice before final scores are presented", () => {
  let g = fixture("tortoises"),
    home = system(g, g.players[0].home);
  addTech(g, 0, "tech.eminent-domain");
  g.players[0].sparkly = { reserve: 4, [`ships:${home.id}`]: 1 };
  g.phase = "endgame";
  g.turn = 0;
  g.endgameQueue = [];
  g.pending = { kind: "eminent" };
  g.context = null;
  g = step(g, { type: "eminent", use: true });
  assert.equal(g.pending.kind, "action");
  const planet = system(g, home.id).planets.find((p) => p.home);
  g = step(g, { type: "act", settlements: { [planet.id]: 1 } });
  assert.equal(g.pending.kind, "sparkly");
  assert.equal(g.phase, "endgame");
  g = step(g, { type: "sparkly", placements: g.players[0].sparkly });
  assert.equal(g.phase, "finished");
  assertInvariants(g);
});
