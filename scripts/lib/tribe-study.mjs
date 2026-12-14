import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  createGame,
  applyCommand,
  assertInvariants,
} from "../../work/compiled/engine.js";
import { nextTribeIntro } from "../../work/compiled/expansion-engine.js";
import {
  OBJECTIVE_IDS,
  ANIMAL_IDS,
  objectiveProgress,
  printedTechValue,
  rocketSupply,
} from "../../work/compiled/tribes.js";
import {
  computerDecisionOwner,
  computerActor,
  computerObservation,
} from "../../work/compiled/computer.js";
import { expansionComputerCommand } from "../../work/compiled/computer-expansion.js";
import {
  ultronCommand,
  ultronInputGuard,
} from "../../work/compiled/computer-ultron.js";
import { ultronCommand as ultron1 } from "../../tests/fixtures/ultron1.mjs";
export const TRIBES = OBJECTIVE_IDS.flatMap((objective) =>
  ANIMAL_IDS.map((animal) => ({ objective, animal })),
);
const sourceFiles = [
  "computer-ultron.js",
  "computer-expansion.js",
  "computer.js",
  "computer-search.js",
  "computer-opponents.js",
  "computer-response.js",
  "computer-territory.js",
  "computer-hard.js",
  "computer-closing.js",
  "engine.js",
  "expansion-engine.js",
  "tribes.js",
  "events.js",
  "migration.js",
  "version.js",
  "lion-rotation.js",
  "content.js",
  "art-data.json",
];
export const studySources = Object.fromEntries(
  sourceFiles.map((name) => [
    name,
    createHash("sha256")
      .update(
        readFileSync(new URL(`../../work/compiled/${name}`, import.meta.url)),
      )
      .digest("hex"),
  ]),
);
studySources["ultron1.mjs"] = createHash("sha256")
  .update(
    readFileSync(new URL("../../tests/fixtures/ultron1.mjs", import.meta.url)),
  )
  .digest("hex");
export function prng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function shuffled(values, random) {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
export function shardCases(cases, shard) {
  if (!shard) return cases;
  assert.match(shard, /^\d+\/\d+$/, "Use zero-based shard/total");
  const [index, total] = shard.split("/").map(Number);
  assert.ok(total >= 1 && index >= 0 && index < total, "Invalid study shard");
  return cases.filter((_, i) => i % total === index);
}
/** Each block has 144 games, with each Tribe appearing once in every seat.
 * Randomized bipartite matchings mix opponents while keeping each deck unique. */
export function scheduleBlock(count, block, seed, actionMode) {
  const random = prng(seed),
    indices = TRIBES.map((_, i) => i),
    deals = Array.from({ length: 144 }, () => []);
  for (let seat = 0; seat < count; seat++) {
    const allowed = deals.map((deal) =>
      shuffled(
        indices.filter((i) =>
          deal.every(
            (other) =>
              TRIBES[other].objective !== TRIBES[i].objective &&
              TRIBES[other].animal !== TRIBES[i].animal,
          ),
        ),
        random,
      ),
    );
    const owner = new Array(144).fill(-1);
    const augment = (game, seen) => {
      for (const tribe of allowed[game])
        if (!seen[tribe]) {
          seen[tribe] = true;
          if (owner[tribe] === -1 || augment(owner[tribe], seen)) {
            owner[tribe] = game;
            return true;
          }
        }
      return false;
    };
    for (const game of shuffled(indices, random))
      assert.ok(
        augment(game, new Array(144).fill(false)),
        "No balanced legal matching",
      );
    for (const [tribe, game] of owner.entries()) deals[game][seat] = tribe;
  }
  return deals.map((deal, index) => ({
    id: `${count}-${block}-${index}`,
    count,
    block,
    index,
    actionMode,
    homeSystems: "normal",
    seed: Math.floor(random() * 2 ** 32),
    deal: deal.map((i) => TRIBES[i]),
  }));
}
/** Controlled, legal study draws. Production setup and random dealing are untouched. */
export function createStudyGame(c) {
  const ids = Array.from({ length: c.count }, (_, i) => i);
  assert.equal(new Set(c.deal.map((t) => t.objective)).size, c.count);
  assert.equal(new Set(c.deal.map((t) => t.animal)).size, c.count);
  const g = createGame(c.count, c.seed, [], {
    edition: "expansion",
    techPreset: "random",
    scenario: "standard",
    events: "full",
    actionMode: c.actionMode,
    homeSystems: c.homeSystems ?? "normal",
    computerPlayers: ids,
    ultronComputerPlayers: ids,
    ...(c.lionRotation !== undefined
      ? { ultronLionRotation: c.lionRotation }
      : {}),
  });
  g.players.forEach((p, i) => {
    const t = c.deal[i];
    assert.ok(
      OBJECTIVE_IDS.includes(t.objective) && ANIMAL_IDS.includes(t.animal),
    );
    p.tribe = { ...t, tokens: 0, actions: [] };
    p.reserve = rocketSupply(p, g);
    delete p.sparkly;
    if (t.animal === "tortoises") p.sparkly = { reserve: 5 };
  });
  g.expansion = { stage: "intro", queue: ids, returns: [] };
  g.pending = null;
  g.turn = 0;
  const entry = g.log.find((l) => l.text.startsWith("Expansion: dealt"));
  entry.text =
    "Study: assigned public Objective and Power Animal cards without replacement.";
  nextTribeIntro(g);
  assertInvariants(g);
  return g;
}
/** Avoid repeatedly cloning irrelevant history; the engine still validates every
 * command. Reattach full histories immediately, before the next AI observation. */
export function studyStep(g, owner, command) {
  const input = {
    ...g,
    commands: new Array(g.revision).fill(null),
    log: [],
    decisions: [],
  };
  const next = applyCommand(input, owner, command);
  next.commands = [...g.commands, next.commands.at(-1)];
  next.log = [...g.log, ...next.log];
  next.decisions = [...g.decisions, ...next.decisions];
  return next;
}
export function stateData(g) {
  const { commands, log, decisions, ...state } = g;
  return state;
}
export const digest = (g) =>
  createHash("sha256")
    .update(JSON.stringify(stateData(g)))
    .digest("hex");
export function studyMove(g, policies = []) {
  const owner = computerDecisionOwner(g);
  assert.notEqual(owner, null);
  const policy = policies[computerActor(g, owner)] ?? "current";
  const observation = computerObservation(g, owner);
  return {
    owner,
    command: ultronInputGuard(
      observation,
      (policy === "ultron-1" ? ultron1 : ultronCommand)(
        observation,
        expansionComputerCommand,
      ),
    ),
  };
}
export function metrics(g) {
  return g.players.map((p) => ({
    player: p.id,
    objective: p.tribe.objective,
    animal: p.tribe.animal,
    win: g.winners.includes(p.id),
    winShare: g.winners.includes(p.id) ? 1 / g.winners.length : 0,
    score: g.scores[p.id].total,
    objectiveMet: objectiveProgress(g, p.id).met,
    reserve: p.reserve,
    credits: p.credits,
    techValue: printedTechValue(p),
    ships: g.systems.reduce((n, s) => n + s.ships[p.id], 0),
    settlements: g.systems.reduce(
      (n, s) => n + s.planets.reduce((n, q) => n + q.owners[p.id], 0),
      0,
    ),
    powerSlots: p.tribe.tokens,
    techs: [...p.techs],
  }));
}
export function playStudy(c, policies = [], options = {}) {
  let g = createStudyGame(c);
  const start = performance.now();
  let decisionMs = 0;
  for (let n = 0; g.phase !== "finished" && n < 4000; n++) {
    const time = performance.now(),
      move = studyMove(g, policies);
    decisionMs += performance.now() - time;
    if (options.checkSlow) {
      const slow = applyCommand(g, move.owner, move.command),
        fast = studyStep(g, move.owner, move.command);
      assert.deepEqual(
        fast,
        slow,
        "Accelerated harness differs from ordinary engine",
      );
      g = fast;
    } else {
      try {
        g = studyStep(g, move.owner, move.command);
      } catch (error) {
        error.study = { c, policies, move, game: g };
        throw error;
      }
    }
  }
  assert.equal(g.phase, "finished", "Study did not finish");
  assertInvariants(g);
  return {
    c,
    policies,
    sourceHashes: studySources,
    result: {
      count: c.count,
      mode: c.actionMode,
      seconds: (performance.now() - start) / 1000,
      decisionMs,
      commands: g.revision,
      players: metrics(g),
      digest: digest(g),
    },
    commands: g.commands,
    final: stateData(g),
  };
}
export function replayStudy(record) {
  let g = createStudyGame(record.c);
  for (const move of record.commands)
    g = studyStep(g, move.actor, move.command);
  assert.equal(digest(g), record.result.digest);
  return g;
}
