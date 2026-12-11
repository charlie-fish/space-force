import test from "node:test";
import assert from "node:assert/strict";
import {
  setup,
  applyCommand,
  assertInvariants,
  scoreGame,
  tech,
} from "./helpers.mjs";
import {
  computerMove,
  computerObservation,
} from "../work/compiled/computer.js";
import { computerMove as previous } from "./fixtures/computer-v4.mjs";
import { createOpponentModel } from "../work/compiled/computer-opponents.js";
import { closingValue } from "../work/compiled/computer-closing.js";
import { hardTechValue } from "../work/compiled/computer-hard.js";
import { positionValue } from "../work/compiled/computer-search.js";

const config = {
  techPreset: "random",
  events: "full",
  scenario: "standard",
  actionMode: "normal",
  computerPlayers: [0, 1],
  harderComputerPlayers: [0, 1],
};
function holdingPosition() {
  const g = setup(2, 173, config);
  g.phase = "actions";
  g.turn = 0;
  for (const p of g.players) {
    p.unplaced = 0;
    p.used = ["settle", "produce"];
  }
  for (const s of g.systems) {
    s.tokens = [];
    for (const p of g.players) {
      p.reserve += s.ships[p.id];
      s.ships[p.id] = 0;
    }
    for (const planet of s.planets) {
      for (const p of g.players) p.reserve += planet.owners[p.id];
      planet.owners.fill(0);
    }
  }
  const factory = g.systems.find((s) => s.revealed && s.planets.length > 1);
  const neutral = g.systems.find((s) => s.revealed && s !== factory);
  for (const p of factory.planets) {
    p.owners[1] = p.capacity;
    g.players[1].reserve -= p.capacity;
  }
  g.players[1].used = ["move", "attack"];
  factory.tokens = [1, 0];
  neutral.tokens = [1, 0];
  assertInvariants(g);
  return { g, factory, neutral };
}
function freeze(value) {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) freeze(child);
  }
  return value;
}

test("Skynet's final forecast restores patrols only with actual Investments, with no free final Reinforcements", () => {
  const { g } = holdingPosition();
  g.round = g.roundLimit;
  for (const p of g.players) {
    p.reserve += p.credits;
    p.credits = 0;
    p.used = ["move", "settle", "produce", "attack"];
  }
  const value = closingValue(computerObservation(g, 0));
  const raw = scoreGame(g);
  assert.equal(value(g), raw[0].total * 4 - raw[1].total * 2.5);
  g.players[0].reserve--;
  g.players[0].invested++;
  assert.equal(value(g), raw[0].total * 4 - raw[1].total * 2.5 + 4);
  g.round--;
  assert.equal(closingValue(g), positionValue);
  assertInvariants(g);
});

test("buying Eminent Domain in the final Economy requires real Ships or an owned before-effect", () => {
  const { g } = holdingPosition();
  g.round = g.roundLimit;
  assert.equal(hardTechValue(g, "tech.eminent-domain", 99), 4);
  tech(g, 0, "frontier-pioneer");
  assert.equal(hardTechValue(g, "tech.eminent-domain", 99), 8);
  assertInvariants(g);
});

test("Skynet holds its blocking action token while spending a spare slot elsewhere", () => {
  const { g, factory, neutral } = holdingPosition();
  const before = JSON.stringify(g);
  assert.equal(previous(g, 0).command.system, factory.id);
  const move = computerMove(freeze(g), 0);
  assert.equal(move.command.type, "resolve");
  assert.equal(move.command.system, neutral.id);
  assert.equal(move.command.invest, true);
  assert.equal(JSON.stringify(g), before);
  const next = applyCommand(g, 0, move.command);
  assert.equal(next.systems.find((s) => s.id === factory.id).tokens.at(-1), 0);
  assert.equal(next.players[0].invested, 1);
  assertInvariants(next);
});

test("a spare PLAN token can interrupt a visible opponent plan without granting resources or extra actions", () => {
  const g = setup(2, 173, config);
  g.turn = 0;
  const own = g.systems.find((s) => s.id === g.players[0].home);
  const factory = g.systems.find((s) => s.id === g.players[1].home);
  for (const p of g.players) p.unplaced = 0;
  for (const s of g.systems) s.tokens = [];
  g.players[0].unplaced = 1;
  own.tokens = [0, 0, 0];
  factory.tokens = [1];
  for (const p of factory.planets) {
    const n = p.capacity - p.owners[1];
    p.owners[1] += n;
    g.players[1].reserve -= n;
  }
  let remaining = 3;
  for (const s of g.systems)
    if (s !== own && s !== factory && remaining) {
      s.tokens = [1];
      remaining--;
    }
  assertInvariants(g);
  const predictions = createOpponentModel(
    computerObservation(g, 0),
  ).predictions();
  const move = computerMove(g, 0),
    target = g.systems.find((s) => s.id === move.command.system);
  assert.equal(move.command.type, "plan");
  assert.equal(target.tokens.at(-1), 1);
  assert.ok(predictions.some((p) => p.player === 1 && p.system === target.id));
  assert.equal(target.ships[0], 0);
  assert.ok(!target.planets.some((p) => p.owners[0]));
  const next = applyCommand(g, 0, move.command);
  assert.equal(next.systems.find((s) => s.id === target.id).tokens.at(-1), 0);
  assert.equal(next.players[0].reserve, g.players[0].reserve);
  assert.equal(next.players[0].credits, g.players[0].credits);
  assert.equal(next.players[0].unplaced, 0);
});

test("opponent predictions respect public token budgets, used slots and empty Reserve", () => {
  const { g } = holdingPosition();
  const predict = (state) =>
    createOpponentModel(computerObservation(state, 0)).predictions();
  const planned = predict(g);
  assert.ok(planned.some((p) => p.action === "produce"));
  assert.ok(!planned.some((p) => p.action === "move" || p.action === "attack"));
  assert.ok(planned.length <= 2);
  assert.equal(new Set(planned.map((p) => p.action)).size, planned.length);
  g.systems[0].ships[1] += g.players[1].reserve;
  g.players[1].reserve = 0;
  assert.ok(!predict(g).some((p) => p.action === "produce"));
});

test("Skynet discounts blocking an otherwise trapped opponent who would earn Insurance", () => {
  const { g } = holdingPosition();
  const before = createOpponentModel(computerObservation(g, 0)).quickValue(
    g,
    true,
  );
  tech(g, 1, "insurance");
  const after = createOpponentModel(computerObservation(g, 0)).quickValue(
    g,
    true,
  );
  assert.ok(before > 0);
  assert.ok(after < before);
  assert.ok(after < 0);
  assertInvariants(g);
});

test("Cyber Attack removes the blocking benefit and allows public predictions on any player's top token", () => {
  const { g } = holdingPosition();
  g.activeEvent = { id: "event.cyber-attack", owner: 1, round: g.round };
  const model = createOpponentModel(computerObservation(g, 0));
  assert.equal(model.quickValue(g, true), 0);
  assert.equal(model.tempo(g, false), 0);
  assert.equal(model.consumeAnyToken, true);
  assert.ok(
    model.predictions().some((p) => p.player === 1 && p.action === "produce"),
  );
  const move = computerMove(g, 0);
  applyCommand(g, move.owner, move.command);
});

test("public attack estimates respect Patrol protection, Death Sun damage and Black Cloud", () => {
  const { g, factory } = holdingPosition();
  for (const p of factory.planets) {
    p.owners[0] = p.owners[1];
    p.owners[1] = 0;
  }
  // Transfer the same physical rockets between players' Reserves to keep totals.
  const colonies = factory.planets.reduce((n, p) => n + p.owners[0], 0);
  g.players[0].reserve -= colonies;
  g.players[1].reserve += colonies;
  factory.ships[0] = 5;
  g.players[0].reserve -= 5;
  factory.ships[1] = 2;
  g.players[1].reserve -= 2;
  g.players[1].used = ["move", "produce"];
  const value = () =>
    createOpponentModel(computerObservation(g, 0)).evaluate(g);
  const unprotected = value();
  tech(g, 0, "patrol");
  const protectedValue = value();
  assert.ok(protectedValue > unprotected);
  tech(g, 1, "death-sun");
  const deathSun = value();
  assert.ok(deathSun < protectedValue);
  g.activeEvent = { id: "event.black-cloud", owner: 1, round: g.round };
  assert.ok(value() > deathSun);
  assertInvariants(g);
});

test("public predictions do not depend on sealed choices, deck order, history or an opponent's configured controller", () => {
  const { g } = holdingPosition();
  const visible = computerObservation(g, 0);
  const predict = (observation) =>
    createOpponentModel(freeze(observation)).predictions();
  const expected = predict(visible);
  const other = structuredClone(visible);
  other.events.reverse();
  other.seed = 982734;
  other.rng = 4294967294;
  other.config.computerPlayers = [0];
  other.config.harderComputerPlayers = [0];
  other.auction = { bids: [9, 11], winner: null, paid: 0 };
  other.commands = [
    { actor: 1, command: { type: "plan", system: other.systems.at(-1).id } },
  ];
  other.simultaneous = {
    stage: "choose",
    choices: {
      1: { system: other.systems[0].id, slot: "attack", action: "attack" },
    },
    frames: {},
    participants: [0, 1],
  };
  assert.deepEqual(predict(other), expected);
});
