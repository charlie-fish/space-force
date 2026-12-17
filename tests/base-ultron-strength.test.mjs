import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  setup,
  system,
  applyCommand,
  assertInvariants,
  CARD_MAP,
} from "./helpers.mjs";
import {
  computerMove,
  computerStrategy,
} from "../work/compiled/computer-expansion.js";
import { computerObservation } from "../work/compiled/computer.js";
import { baseClosingValue } from "../work/compiled/computer-ultron-closing.js";
import { closingValue } from "../work/compiled/computer-closing.js";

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
  g.market = Object.values(CARD_MAP)
    .filter(
      (c) => c.type === "tech" && typeof c.cost === "number" && c.cost >= 6,
    )
    .slice(0, 10)
    .map((c) => c.id);
  for (const p of g.players) {
    p.unplaced = 0;
    p.used = ["move", "produce", "attack"];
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
  assert.equal(command.invest, false);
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

test("Base Ultron final spending restrictions do not restrict rivals hypothetical purchases", () => {
  const g = tactical();
  g.players[1].credits = 7;
  g.players[1].reserve -= 7;
  const view = computerObservation(g, 0);
  const restricted = baseClosingValue(view, () => false)(view);
  assert.equal(
    restricted,
    closingValue(view)(view),
    "Own zero-credit player cannot buy; rival retains full legal market",
  );
  assert.notEqual(
    restricted,
    closingValue({ ...view, market: [] })(view),
    "Removing rivals purchases would overvalue denial",
  );
});

test("Base Ultron can limit a Soylent removal to avoid funding a rivals final Tech", () => {
  const g = tactical();
  g.market = setup(2, 241, config).market;
  const move = computerMove(g, 0),
    command = move.command;
  assert.equal(command.invest, false);
  assert.equal(
    Object.values(command.replacements)
      .flatMap(Object.values)
      .reduce((a, b) => a + b, 0),
    1,
  );
  const after = applyCommand(g, move.owner, command);
  assertInvariants(after);
  assert.equal(after.players[1].credits, 1);
});

test("Base Ultron prioritises a useful early Population Explosion engine while retaining its combat Tech goal", () => {
  const g = setup(2, 241, config);
  g.phase = "tech";
  g.pending = null;
  g.turn = 0;
  for (const p of g.players) {
    p.unplaced = 0;
    p.used = ["move", "settle", "produce", "attack"];
  }
  g.players[0].credits = 15;
  g.players[0].reserve -= 15;
  g.market = Object.keys(CARD_MAP).filter((id) => id.startsWith("tech."));
  const move = computerMove(g, 0);
  assert.equal(move.command.tech, "tech.population-explosion");
  const after = applyCommand(g, move.owner, move.command);
  assertInvariants(after);
  assert.equal(computerStrategy(g, 0), "ultron-base-3");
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
