import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  createGame,
  applyCommand,
  replayGame,
  assertInvariants,
  system,
  scoreGame,
  purchaseReason,
  sabotageTargets,
} from "../work/compiled/engine.js";
import { computerMove } from "../work/compiled/computer-expansion.js";
import {
  objectiveProgress,
  printedTechValue,
  objectiveText,
  animalText,
} from "../work/compiled/tribes.js";
import { restoreGame } from "../work/compiled/persistence.js";
import { CARD_MAP } from "../work/compiled/content.js";
const old = JSON.parse(
  readFileSync("tests/fixtures/expansion2-lion-checkpoint.json"),
);
function setup(count = 3) {
  let g = createGame(count, old.seed, [], {
    ...old.config,
    computerPlayers: Array.from({ length: count }, (_, i) => i),
    ultronComputerPlayers: Array.from({ length: count }, (_, i) => i),
  });
  while (g.phase === "homes") {
    const m =
      g.pending?.kind === "animal" &&
      g.pending.stage === "setup" &&
      g.pending.animal === "lions"
        ? {
            owner: g.turn,
            command: { type: "animal", tech: "tech.frontier-pioneer" },
          }
        : computerMove(g);
    g = applyCommand(g, m.owner, m.command);
  }
  return g;
}
test("Bright awards its bonus at 24 printed value for 2–3 players and still 20 for 4–7, excluding the Lions Tech", () => {
  for (let count = 2; count <= 7; count++) {
    const g = setup(count),
      p = g.players[0];
    p.tribe.objective = "bright";
    p.tribe.lionTech = "tech.spice";
    // Pick real cards that sum to one below the threshold, with a separate
    // excluded Lions Tech and Sabotage. Research Lab cannot discount this sum.
    const target = count <= 3 ? 24 : 20;
    const candidates = Object.keys(CARD_MAP).filter(
      (t) =>
        t.startsWith("tech.") &&
        Number.isFinite(Number(CARD_MAP[t].cost)) &&
        !["tech.spice", "tech.research-lab"].includes(t),
    );
    const find = (at, left, chosen) => {
      if (left === 0) return chosen;
      for (let i = at; i < candidates.length; i++) {
        const value = Number(CARD_MAP[candidates[i]].cost);
        if (value > 0 && value <= left) {
          const r = find(i + 1, left - value, [...chosen, candidates[i]]);
          if (r) return r;
        }
      }
    };
    p.techs = [
      ...find(0, target - 1 - Number(CARD_MAP["tech.research-lab"].cost), []),
      "tech.research-lab",
      "tech.spice",
      "tech.sabotage",
    ];
    assert.equal(printedTechValue(p), target - 1);
    assert.equal(objectiveProgress(g, 0).met, false);
    // Exchange the test portfolio for a valid exact-threshold portfolio.
    p.techs = [
      ...find(0, target - Number(CARD_MAP["tech.research-lab"].cost), []),
      "tech.research-lab",
      "tech.spice",
      "tech.sabotage",
    ];
    assert.equal(printedTechValue(p), target);
    assert.equal(objectiveProgress(g, 0).met, true);
    g.phase = "finished";
    assert.equal(scoreGame(g)[0].objective, 3);
  }
});
test("Threatening requires three Ships summed across opponent homes, excluding own home and other systems", () => {
  for (const count of [2, 3, 7]) {
    const g = setup(count),
      p = g.players[0];
    const other = g.players.find(
      (q) => q.id !== 0 && q.tribe.objective === "threatening",
    );
    if (other) other.tribe.objective = p.tribe.objective;
    p.tribe.objective = "threatening";
    for (const s of g.systems) {
      p.reserve += s.ships[0];
      s.ships[0] = 0;
    }
    const a = system(g, g.players[1].home);
    a.ships[0] = 2;
    p.reserve -= 2;
    system(g, p.home).ships[0] = 4;
    p.reserve -= 4;
    assert.equal(objectiveProgress(g, 0).current, 2);
    assert.equal(objectiveProgress(g, 0).met, false);
    const b = count >= 3 ? system(g, g.players[2].home) : a;
    b.ships[0]++;
    p.reserve--;
    assert.equal(objectiveProgress(g, 0).current, 3);
    assert.equal(objectiveProgress(g, 0).met, true);
    assertInvariants(g);
  }
});
test("new Lions put three Reserve rockets on their starting Tech but still get one point, exclusivity and Sabotage protection", () => {
  const g = setup(),
    p = g.players[0];
  assert.equal(p.tribe.animal, "lions");
  assert.equal(p.tribe.lionMarkers, 3);
  assert.equal(p.reserve, 31);
  assert.equal(scoreGame(g)[0].techs, 1);
  assert.equal(printedTechValue(p), 0);
  assert.match(purchaseReason(g, p.tribe.lionTech, 1), /exclusive/);
  g.turn = 1;
  assert.ok(!sabotageTargets(g).some((t) => t.tech === p.tribe.lionTech));
  assertInvariants(g);
  g.turn = 0;
  assert.deepEqual(replayGame(g), g);
});
test("the genuine expansion.6 checkpoint retains its 1-marker Lions Tech, 25-point Bright and 3-Ship Threatening rules and exact replay", () => {
  assert.equal(old.content, "tribes-objectives-powers-2");
  assert.equal(old.players[0].tribe.lionMarkers, 1);
  assert.deepEqual(restoreGame(structuredClone(old)), old);
  assert.deepEqual(replayGame(old), old);
  const g = structuredClone(old),
    p = g.players[0];
  p.tribe.objective = "bright";
  assert.equal(objectiveProgress(g, 0).target, 25);
  assert.match(objectiveText(g, "bright"), /25/);
  assert.match(animalText(g, "lions"), /1 at value 6/);
  p.tribe.objective = "threatening";
  assert.equal(objectiveProgress(g, 0).target, 3);
  assert.match(objectiveText(g, "threatening"), /At least 3/);
  // Continuing a real older game keeps the original rule identity.
  const next = applyCommand(old, old.turn, {
    type: "plan",
    system: old.players[old.turn].home,
  });
  assert.equal(next.content, old.content);
  assert.equal(next.engine, old.engine);
  assert.deepEqual(replayGame(next), next);
});
