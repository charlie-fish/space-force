import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  setup,
  createGame,
  replayGame,
  system,
  applyCommand,
  assertInvariants,
  CARD_MAP,
  scoreGame,
} from "./helpers.mjs";
import {
  computerMove,
  computerStrategy,
} from "../work/compiled/computer-expansion.js";
import {
  publishedBaseCommand,
  strengthenPublishedBaseMove,
} from "../work/compiled/computer-ultron-base.js";
import { computerObservation } from "../work/compiled/computer.js";
import {
  finalActionCandidates,
  simulatePublicEnding,
  guardedFinalDecision,
} from "../work/compiled/computer-ultron-endgame.js";
import { gunzipSync } from "node:zlib";

const config = {
  edition: "base",
  scenario: "standard",
  actionMode: "normal",
  events: "full",
  techPreset: "random",
  computerPlayers: [0, 1],
  ultronComputerPlayers: [0],
};
const freeze = (x) => {
  if (x && typeof x === "object") {
    Object.values(x).forEach(freeze);
    Object.freeze(x);
  }
  return x;
};
function tactical() {
  const g = setup(2, 241, config);
  g.phase = "actions";
  g.turn = 0;
  g.round = g.roundLimit;
  g.events = [];
  g.market = Object.values(CARD_MAP)
    .filter(
      (c) => c.type === "tech" && typeof c.cost === "number" && c.cost >= 6,
    )
    .slice(0, 10)
    .map((c) => c.id);
  for (const p of g.players) {
    p.unplaced = 0;
    p.used =
      p.id === 0
        ? ["move", "produce", "attack"]
        : ["move", "produce", "attack", "settle"];
  }
  for (const s of g.systems) s.tokens = [];
  const s = system(g, g.players[0].home);
  s.tokens = [0];
  for (const q of s.planets) {
    q.owners[0] = Math.max(1, q.capacity - 1);
    q.owners[1] = q.capacity - q.owners[0];
    q.explore = null;
  }
  s.ships[0] = 4;
  g.players[0].techs = ["tech.soylent-green"];
  g.players[1].techs = [
    "tech.assembly-line",
    "tech.agility",
    "tech.gravity-drive",
  ];
  for (const p of g.players)
    p.reserve =
      40 -
      p.credits -
      p.techs.length -
      g.systems.reduce(
        (n, s) =>
          n + s.ships[p.id] + s.planets.reduce((n, q) => n + q.owners[p.id], 0),
        0,
      );
  assertInvariants(g);
  return g;
}

test("Base Ultron can deny rival planet points with legal Soylent replacements on already-shared planets", () => {
  const g = tactical(),
    before = JSON.stringify(g),
    s = system(g, g.players[0].home);
  const { owner, command } = computerMove(freeze(g), 0);
  assert.equal(command.type, "resolve");
  assert.equal(command.action, "settle");
  assert.notEqual(command.invest, true);
  assert.ok(
    Object.values(command.replacements).some((targets) => targets[1] > 0),
  );
  assert.equal(JSON.stringify(g), before);
  const after = applyCommand(g, owner, command);
  assertInvariants(after);
  const target = system(after, s.id);
  assert.ok(target.planets.every((q) => !q.owners[1]));
  assert.equal(target.ships[0], 1, "Preserves its patrol");
  assert.equal(
    after.players[1].credits - g.players[1].credits,
    3,
    "Normal casualty refunds apply to its opponent",
  );
});

test("Base Ultron chooses a winning Death Sun exchange over an Investment that only ties", () => {
  const g = setup(2, 241, config);
  g.phase = "actions";
  g.round = g.roundLimit;
  g.events = [];
  g.turn = 0;
  g.market = Object.values(CARD_MAP)
    .filter(
      (c) => c.type === "tech" && typeof c.cost === "number" && c.cost >= 6,
    )
    .slice(0, 10)
    .map((c) => c.id);
  for (const p of g.players) {
    p.unplaced = 0;
    p.used = ["move", "settle", "produce"];
  }
  for (const s of g.systems) {
    s.tokens = [];
    s.ships[0] = 0;
  }
  const target = system(g, g.players[1].home);
  target.tokens = [0];
  target.ships[0] = 2;
  target.ships[1] = 1;
  for (const [i, q] of target.planets.entries()) {
    q.owners[1] = i < 2 ? 1 : 0;
    q.explore = null;
  }
  g.players[0].techs = ["tech.death-sun"];
  g.players[1].techs = ["tech.patrol"];
  for (const p of g.players)
    p.reserve =
      40 -
      p.credits -
      p.techs.length -
      g.systems.reduce(
        (n, s) =>
          n + s.ships[p.id] + s.planets.reduce((n, q) => n + q.owners[p.id], 0),
        0,
      );
  assertInvariants(g);
  const move = computerMove(g, 0),
    command = move.command;
  assert.equal(command.action, "attack");
  assert.notEqual(command.invest, true);
  assert.equal(command.attack.sacrifice, 2);
  assert.equal(command.attack.ships[1], 1);
  const finish = (game) => {
    for (let i = 0; game.phase !== "finished" && i < 30; i++) {
      const next = computerMove(game);
      game = applyCommand(game, next.owner, next.command);
      assertInvariants(game);
    }
    assert.equal(game.phase, "finished");
    return game;
  };
  const before = scoreGame(g)[0].total;
  const win = finish(applyCommand(g, move.owner, command));
  assert.deepEqual(win.winners, [0]);
  assert.ok(
    win.scores[0].total < before,
    "Trading one own point can secure the win",
  );
  const invest = finish(
    applyCommand(g, 0, {
      type: "resolve",
      system: target.id,
      action: "attack",
      invest: true,
    }),
  );
  assert.deepEqual(
    invest.winners,
    [0, 1],
    "The larger own score only ties the rival",
  );
});

test("the revised Base tactical planner is immutable and cannot see hidden maps, Explore rewards or decks", () => {
  const g = tactical(),
    other = structuredClone(g);
  other.seed = 999;
  other.rng = 888;
  other.events.reverse();
  other.exploreBag.reverse();
  other.commands = [];
  other.log = [];
  for (const s of other.systems)
    if (!s.revealed) {
      s.template = "secret-canary";
      s.rotation = 5;
      s.extraHoles = 9;
      s.extraWarp = true;
      s.planets = [];
    }
  const before = JSON.stringify(g);
  assert.deepEqual(computerObservation(g, 0), computerObservation(other, 0));
  assert.deepEqual(computerMove(freeze(g), 0), computerMove(freeze(other), 0));
  assert.equal(JSON.stringify(g), before);
});

test("all rules and the HAL, Skynet and Expansion Ultron policies retain their published source bytes", () => {
  const hashes = JSON.parse(
    readFileSync("tests/fixtures/base-ultron-4.3.1-unchanged.json", "utf8"),
  );
  for (const [file, hash] of Object.entries(hashes))
    assert.equal(
      createHash("sha256").update(readFileSync(file)).digest("hex"),
      hash,
      file,
    );
});

test("the prior Base policy is byte-frozen beneath the guarded final-action wrapper", () => {
  let source = readFileSync("src/computer-ultron-base.ts", "utf8").split(
    "\n// Guarded public-information endgame challenger.",
  )[0];
  source = source
    .replace(
      'ULTRON_BASE_VERSION = "ultron-base-3"',
      'ULTRON_BASE_VERSION = "ultron-base-2"',
    )
    .replace(
      "function previousBasePolicy(",
      "export function ultronBaseCommand(",
    );
  assert.equal(
    createHash("sha256").update(source).digest("hex"),
    readFileSync(
      "tests/fixtures/base-ultron-4.3.1-policy.sha256",
      "utf8",
    ).trim(),
  );
});

test("the public endgame predictor refuses unknown Explore outcomes and preserves its input", () => {
  const g = setup(2, 241, config);
  g.phase = "actions";
  g.round = g.roundLimit;
  g.events = [];
  g.turn = 0;
  for (const p of g.players) {
    p.unplaced = 0;
    p.used =
      p.id === 0
        ? ["move", "produce", "attack"]
        : ["move", "produce", "attack", "settle"];
  }
  for (const s of g.systems) s.tokens = [];
  const home = system(g, g.players[0].home),
    q = home.planets.find((q) => !q.owners.some(Boolean));
  home.tokens = [0];
  q.explore = "credit3";
  q.exploreFaceUp = false;
  const command = {
    type: "resolve",
    system: home.id,
    action: "settle",
    settlements: { [q.id]: 1 },
  };
  const before = JSON.stringify(g);
  assert.equal(
    simulatePublicEnding(freeze(g), command, (v) => publishedBaseCommand(v)),
    null,
  );
  assert.equal(JSON.stringify(g), before);
  const changed = structuredClone(g);
  changed.seed = 777;
  changed.rng = 888;
  system(changed, home.id).planets.find((p) => p.id === q.id).explore =
    "blackHole";
  assert.equal(
    simulatePublicEnding(changed, command, (v) => publishedBaseCommand(v)),
    null,
  );
});

test("the optional search refuses non-final rounds, private simultaneous frames and failed continuations", () => {
  const g = tactical(),
    fallback = {
      type: "resolve",
      system: g.players[0].home,
      action: "settle",
      invest: true,
    };
  const sim = structuredClone(g);
  sim.simultaneous = { stage: "choose" };
  assert.equal(
    guardedFinalDecision(
      sim,
      fallback,
      (v) => publishedBaseCommand(v),
      () => true,
    ),
    null,
  );
  const earlier = structuredClone(g);
  earlier.round--;
  assert.equal(
    guardedFinalDecision(
      earlier,
      fallback,
      (v) => publishedBaseCommand(v),
      () => true,
    ),
    null,
  );
  assert.equal(
    guardedFinalDecision(
      g,
      fallback,
      () => {
        throw Error("Unavailable prediction");
      },
      () => true,
    ),
    null,
  );
});

test("the public predictor matches 12 recorded published endings across all player counts", () => {
  const samples = JSON.parse(
    gunzipSync(readFileSync("tests/fixtures/public-endings-4.3.1.json.gz")),
  );
  assert.equal(samples.length, 12);
  assert.deepEqual(
    [...new Set(samples.map((s) => s.view.players.length))],
    [2, 3, 4, 5, 6, 7],
  );
  for (const s of samples)
    assert.deepEqual(
      simulatePublicEnding(freeze(s.view), s.command, publishedBaseCommand),
      s.expected,
    );
});

for (const actionMode of ["normal", "simultaneous"])
  test(`a final Arcologies purchase secures an Eminent Domain win in ${actionMode} play`, () => {
    const g = setup(2, 241, { ...config, actionMode });
    g.phase = "tech";
    g.round = g.roundLimit;
    g.finalEconomy = true;
    g.events = [];
    g.turn = 0;
    g.first = 1;
    g.pending = null;
    g.simultaneous = undefined;
    for (const p of g.players) {
      p.unplaced = 0;
      p.used = ["move", "settle", "produce", "attack"];
    }
    for (const s of g.systems) s.tokens = [];
    const home = system(g, g.players[0].home);
    home.ships[0] = 2;
    for (const q of home.planets) {
      q.explore = null;
      if (!q.home) {
        q.owners[0] = q.capacity === 1 ? 0 : 1;
        q.owners[1] = q.capacity === 1 ? 1 : 0;
      }
    }
    g.players[0].techs = ["tech.eminent-domain"];
    g.players[1].techs = [
      "tech.assembly-line",
      "tech.agility",
      "tech.gravity-drive",
    ];
    g.players[0].credits = 5;
    g.players[1].credits = 4;
    g.market = [
      "tech.foresight",
      "tech.arcologies",
      ...Object.values(CARD_MAP)
        .filter(
          (c) => c.type === "tech" && typeof c.cost === "number" && c.cost >= 6,
        )
        .slice(0, 8)
        .map((c) => c.id),
    ];
    for (const p of g.players)
      p.reserve =
        40 -
        p.credits -
        p.techs.length -
        g.systems.reduce(
          (n, s) =>
            n +
            s.ships[p.id] +
            s.planets.reduce((n, q) => n + q.owners[p.id], 0),
          0,
        );
    assertInvariants(g);
    assert.equal(
      publishedBaseCommand(computerObservation(g, 0)).tech,
      "tech.foresight",
    );
    const move = computerMove(freeze(g), 0);
    assert.equal(move.command.tech, "tech.arcologies");
    let after = applyCommand(g, 0, move.command);
    for (let i = 0; after.phase !== "finished" && i < 30; i++) {
      const next = computerMove(after);
      after = applyCommand(after, next.owner, next.command);
      assertInvariants(after);
    }
    assert.equal(after.phase, "finished");
    assert.deepEqual(after.winners, [0]);
  });

test("paired prefix replay exactly matches a full direct run when the challenger changes a real recorded game", () => {
  const record = JSON.parse(
    gunzipSync(
      readFileSync("tests/fixtures/guarded-counterfactual-4.3.1.json.gz"),
    ),
  );
  const initial = () =>
    createGame(
      record.players.length,
      record.seed,
      record.players.map((p) => p.name),
      record.config,
    );
  let direct = initial();
  for (let i = 0; direct.phase !== "finished" && i < 4000; i++) {
    const move = computerMove(direct);
    direct = applyCommand(direct, move.owner, move.command);
  }
  let replay = initial(),
    diverged = false;
  for (let i = 0; replay.phase !== "finished" && i < 4000; i++) {
    let move;
    if (!diverged) {
      const recorded = record.commands[i];
      assert.ok(recorded);
      let command = recorded.command;
      if (replay.config.ultronComputerPlayers.includes(recorded.actor))
        command = strengthenPublishedBaseMove(
          computerObservation(replay, recorded.actor),
          recorded.command,
        );
      diverged = JSON.stringify(command) !== JSON.stringify(recorded.command);
      move = { owner: recorded.actor, command };
    } else move = computerMove(replay);
    replay = applyCommand(replay, move.owner, move.command);
  }
  assert.ok(diverged);
  assert.equal(direct.phase, "finished");
  assert.deepEqual(replay, direct);
  assert.deepEqual(replayGame(replay), replay);
});
