import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import {
  setup,
  ships,
  tech,
  featureOptions,
  canMove,
  system,
  createGame,
  applyCommand,
  scoreGame,
} from "./helpers.mjs";
import {
  computerObservation,
  computerMove,
  computerDecisionOwner,
} from "../work/compiled/computer.js";
import { computerMove as previous } from "./fixtures/computer-v5.mjs";
import {
  TERRITORY_WEIGHTS,
  beltValue,
  mobilityChange,
  orientationValue,
  orientationPreservesRoutes,
} from "../work/compiled/computer-territory.js";

const config = {
  scenario: "standard",
  techPreset: "random",
  events: "full",
  actionMode: "normal",
  homeSystems: "symmetrical",
  computerPlayers: [0],
  harderComputerPlayers: [0],
};
function frontier() {
  return computerObservation(setup(2, 173, config), 0);
}
function border() {
  const g = setup(4, 173, config);
  for (const s of g.systems) if (s.revealed) ships(g, s, 1, 3);
  return computerObservation(g, 0);
}
function freeze(value) {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}

test("the new territory evaluators do not inspect hidden faces, Explore results, RNG or deck order", () => {
  const raw = setup(4, 173, config),
    changed = structuredClone(raw);
  changed.seed = 999;
  changed.rng = 888;
  changed.events.reverse();
  changed.exploreBag.reverse();
  for (const s of changed.systems) {
    if (!s.revealed) {
      s.template = "secret-canary";
      s.rotation = 5;
      s.extraHoles = 9;
      s.planets = [];
    } else
      for (const p of s.planets)
        if (p.explore && !p.exploreFaceUp) p.explore = "blackHole";
  }
  const a = computerObservation(raw, 0),
    b = computerObservation(changed, 0);
  assert.deepEqual(a, b);
  assert.deepEqual(
    computerMove(freeze(raw), 0).command,
    computerMove(freeze(changed), 0).command,
  );
});

test("Kessler targets actual rival mobility rather than an outside edge or its own expansion route", () => {
  const g = border(),
    options = featureOptions(g, "tech.kessler-syndrome");
  const ranked = options
    .map((o) => ({ ...o, value: beltValue(g, o) }))
    .sort((a, b) => b.value - a.value);
  assert.ok(ranked[0].value > 0);
  assert.ok(
    ranked.some((o) => o.value < 0),
    "The model recognises routes that hurt its own expansion.",
  );
  assert.ok(
    ranked.some((o) => o.value === 0),
    "An outside edge has no mobility effect.",
  );
  g.pending = {
    kind: "feature",
    tech: "tech.kessler-syndrome",
    optional: true,
  };
  const before = JSON.stringify(g),
    command = computerMove(freeze(g), 0).command;
  assert.equal(command.type, "feature");
  assert.ok(
    options.some((o) => o.system === command.system && o.edge === command.edge),
  );
  assert.equal(beltValue(g, command), ranked[0].value);
  assert.equal(JSON.stringify(g), before);
});

test("mobility control respects Agility and the current Event rather than inventing blocked moves", () => {
  const g = border();
  for (const p of g.players) tech(g, p.id, "agility");
  for (const o of featureOptions(g, "tech.kessler-syndrome"))
    assert.equal(beltValue(g, o), 0);
  const lens = {
    ...border(),
    round: 5,
    roundLimit: 5,
    activeEvent: { id: "event.gravitational-lensing", owner: 1 },
  };
  for (const o of featureOptions(lens, "tech.kessler-syndrome"))
    assert.equal(beltValue(lens, o), 0);
  const earlier = { ...lens, round: 2 };
  assert.ok(
    featureOptions(earlier, "tech.kessler-syndrome").some(
      (o) => beltValue(earlier, o) > 0,
    ),
    "Its known expiry can matter next round, without peeking at the next Event.",
  );
  const penultimate = { ...lens, round: lens.roundLimit - 1 };
  assert.ok(
    featureOptions(penultimate, "tech.kessler-syndrome").some(
      (o) => beltValue(penultimate, o) > 0,
    ),
  );
});

test("a warp route is retained when an asteroid blocks the shared geometric edge", () => {
  const g = frontier();
  // A public two-system fixture isolates the warp route from alternate routes.
  const a = { ...g.systems[0], q: 0, r: 0, extraWarp: true };
  const b = { ...g.systems[1], q: 1, r: 0, extraWarp: true };
  const board = { ...g, systems: [a, b] };
  const blocked = { ...board, systems: [{ ...a, extraEdges: [0] }, b] };
  assert.equal(canMove(board, 1, b, a), true);
  assert.equal(canMove(blocked, 1, b, blocked.systems[0]), true);
  assert.equal(mobilityChange(board, blocked), 0);
});

test("orientation control is immutable and compares only the visible geometry", () => {
  const raw = setup(4, 173, { ...config, homeSystems: "normal" });
  const target = raw.systems.find((s) => !s.revealed);
  target.revealed = true;
  const g = computerObservation(raw, 0),
    visible = system(g, target.id);
  const before = JSON.stringify(g);
  assert.equal(orientationValue(freeze(g), visible, visible.rotation), 0);
  for (let r = 0; r < 6; r++)
    assert.ok(Number.isFinite(orientationValue(g, visible, r)));
  assert.equal(JSON.stringify(g), before);
});

test("Skynet rotates a revealed asteroid belt to deny a rival's next entry while keeping its own legal route", () => {
  let g = setup(2, 173, {
    ...config,
    computerPlayers: [0, 1],
    harderComputerPlayers: [0, 1],
  });
  g.phase = "actions";
  g.turn = 0;
  for (const p of g.players) p.unplaced = 0;
  for (const s of g.systems) s.tokens = [];
  const own = system(g, g.players[0].home),
    rival = system(g, g.players[1].home);
  tech(g, 0, "agility");
  const target = g.systems.find((s) => !s.revealed && canMove(g, 0, own, s));
  ships(g, rival, 1, 5);
  target.tokens = [0, 1, 0];
  g = applyCommand(g, 0, {
    type: "resolve",
    system: target.id,
    action: "move",
    sources: { [own.id]: 1 },
    reveal: true,
    bank: true,
  });
  assert.equal(g.pending.kind, "orient");
  const old = previous(g, 0).command,
    selected = computerMove(freeze(g), 0).command;
  assert.ok(g.pending.rotations.includes(selected.rotation));
  assert.equal(
    canMove(g, 1, system(g, rival.id), {
      ...system(g, target.id),
      rotation: old.rotation,
    }),
    true,
  );
  g = applyCommand(g, 0, selected);
  assert.equal(canMove(g, 0, system(g, own.id), system(g, target.id)), true);
  assert.equal(canMove(g, 1, system(g, rival.id), system(g, target.id)), false);
  g = applyCommand(g, 0, computerMove(g, 0).command);
  assert.equal(g.turn, 1);
  assert.throws(
    () =>
      applyCommand(g, 1, {
        type: "resolve",
        system: target.id,
        action: "move",
        sources: { [rival.id]: 1 },
        bank: true,
      }),
    /legal entry route/,
  );
});

test("frozen strategy 5 and unchanged Base content stay intact alongside separately versioned expansion rules", () => {
  const frozen = JSON.parse(
    readFileSync("tests/fixtures/computer-v5-frozen.json", "utf8"),
  );
  // These shared rule files now contain explicitly selected expansion branches.
  // Exact Base final-state/replay fixtures are retained by major-milestone.test.mjs.
  for (const [file, expected] of Object.entries({
    ...frozen.frozenSHA256,
    ...Object.fromEntries(
      Object.entries(frozen.rulesSHA256).filter(
        ([file]) =>
          ![
            "src/engine.ts",
            "src/events.ts",
            "src/simultaneous.ts",
            "src/migration.ts",
            "src/types.ts",
            "src/art-data.json",
          ].includes(file),
      ),
    ),
  }))
    assert.equal(
      createHash("sha256").update(file === "src/cards-data.json"
        ? readFileSync(file, "utf8").replace('"title": "Compensation"','"title": "Insurance"').replace("Immediately, the player who selected this Event may add 1 Settlement from their Reserve onto an opponent’s home planet, if there is capacity.", "Immediately, the player who selected this Event may add 1 Settlement from their Reserve onto the home planet of the player to their left, if there is capacity.")
        : readFileSync(file)).digest("hex"),
      expected,
      file,
    );
});

test("an agile Government Incentives relay brings enough Ships to improve actual action-phase points", () => {
  let g = setup(2, 3, {
    ...config,
    computerPlayers: [0, 1],
    harderComputerPlayers: [0, 1],
  });
  g.phase = "actions";
  g.turn = 0;
  g.round = 2;
  for (const p of g.players) p.unplaced = 0;
  g.players[0].used = ["produce", "attack"];
  g.players[1].used = ["move", "settle", "produce", "attack"];
  for (const s of g.systems) s.tokens = [];
  // Isolate the fleet/settlement tactic from unrelated Explore rewards.
  for (const s of g.systems)
    for (const planet of s.planets) {
      if (planet.explore) g.exploreBag.push(planet.explore);
      planet.explore = null;
    }
  tech(g, 0, "government-incentives");
  tech(g, 0, "agility");
  const origin = system(g, g.players[0].home),
    destination = system(g, g.players[1].home);
  const bridge = g.systems.find((s) => !s.revealed);
  ships(g, origin, 0, 5);
  bridge.tokens = [0];
  destination.tokens = [0];
  const initial = structuredClone(g);
  assert.equal(canMove(g, 0, origin, destination), false);
  assert.equal(previous(g, 0).command.action, "settle");
  const first = computerMove(g, 0).command;
  assert.equal(first.action, "move");
  assert.equal(first.system, bridge.id);
  const secret = structuredClone(g);
  system(secret, bridge.id).template = "secret-canary";
  assert.deepEqual(computerMove(secret, 0).command, first);
  let freeMove = false;
  for (let i = 0; i < 15 && g.phase === "actions"; i++) {
    const move = computerMove(g, 0);
    if (
      move.command.type === "act" &&
      (move.command.sources?.[bridge.id] ?? 0) > 0
    )
      freeMove = true;
    g = applyCommand(g, move.owner, move.command);
  }
  assert.equal(freeMove, true);
  assert.ok(
    system(g, destination.id).planets.filter((p) => p.owners[0] > 0).length >=
      4,
  );
  assert.equal(g.players[0].used.filter((a) => a === "move").length, 1);
  let legacy = initial;
  for (let i = 0; i < 40 && legacy.phase === "actions"; i++) {
    const owner = computerDecisionOwner(legacy);
    legacy = applyCommand(legacy, owner, previous(legacy, owner).command);
  }
  assert.notEqual(g.phase, "actions");
  assert.notEqual(legacy.phase, "actions");
  assert.ok(
    scoreGame(g)[0].total > scoreGame(legacy)[0].total,
    `Relay should improve actual points: ${scoreGame(g)[0].total} vs ${scoreGame(legacy)[0].total}`,
  );
});

for (const kind of ["placement", "orientation", "response"])
  test(`Skynet avoids the recorded overconfident ${kind} forecast`, () => {
    const checkpoint = JSON.parse(
      readFileSync(`tests/fixtures/skynet-v6-${kind}-checkpoint.json`, "utf8"),
    );
    const { game, scenario, expected } = checkpoint;
    assert.deepEqual(previous(game, scenario.seat).command, expected);
    assert.deepEqual(
      computerMove(freeze(game), scenario.seat).command,
      expected,
    );
  });

test("rotation counterplay preserves own routes, including after a public movement Event expires", () => {
  const checkpoint = JSON.parse(
    readFileSync(
      "tests/fixtures/skynet-v6-orientation-checkpoint.json",
      "utf8",
    ),
  );
  const g = computerObservation(checkpoint.game, checkpoint.scenario.seat);
  g.players[g.turn].techs = [];
  const target = system(g, g.pending.system),
    reference = checkpoint.expected.rotation;
  const blocked = g.pending.rotations.find((rotation) =>
    g.systems.some(
      (s) =>
        canMove(g, g.turn, { ...target, rotation: reference }, s) &&
        !canMove(g, g.turn, { ...target, rotation }, s),
    ),
  );
  assert.notEqual(blocked, undefined);
  assert.equal(
    orientationPreservesRoutes(g, target, blocked, reference),
    false,
  );
  const lens = {
    ...g,
    config: { ...g.config, events: "full" },
    activeEvent: { id: "event.gravitational-lensing", owner: 1 },
  };
  assert.equal(
    orientationPreservesRoutes(lens, target, blocked, reference),
    false,
  );
  assert.equal(
    orientationPreservesRoutes(
      { ...lens, round: lens.roundLimit },
      target,
      blocked,
      reference,
    ),
    true,
  );
  g.players[g.turn].techs = ["tech.agility"];
  assert.equal(orientationPreservesRoutes(g, target, blocked, reference), true);
});

test("disabling the experimental weights recovers the complete previous Skynet decisions", () => {
  const weights = { ...TERRITORY_WEIGHTS };
  try {
    Object.assign(TERRITORY_WEIGHTS, { belts: 0, contest: 0, beliefs: 0 });
    for (const actionMode of ["normal", "simultaneous"]) {
      let g = createGame(2, 977, [], {
        ...config,
        actionMode,
        computerPlayers: [0, 1],
        harderComputerPlayers: [0, 1],
      });
      for (let n = 0; n < 130 && g.phase !== "finished"; n++) {
        const owner = computerDecisionOwner(g),
          move = computerMove(g, owner);
        assert.deepEqual(
          move.command,
          previous(g, owner).command,
          `${actionMode} choice ${n}`,
        );
        g = applyCommand(g, owner, move.command);
      }
    }
  } finally {
    Object.assign(TERRITORY_WEIGHTS, weights);
  }
});
