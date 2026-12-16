import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import {
  createGame,
  applyCommand,
  replayGame,
  assertInvariants,
  system,
} from "../work/compiled/engine.js";
import { CARD_MAP, ART } from "../work/compiled/content.js";
import { cardTitle } from "../work/compiled/card-labels.js";
import {
  computerMove,
  computerStrategy,
} from "../work/compiled/computer-expansion.js";
import { computerObservation } from "../work/compiled/computer.js";
import {
  ultronBaseCommand,
  ULTRON_BASE_FORBIDDEN,
  ULTRON_BASE_VERSION,
} from "../work/compiled/computer-ultron-base.js";
import { restoreGame } from "../work/compiled/persistence.js";
import { harness } from "./ui-harness.mjs";
const step = (g, c) => applyCommand(g, g.turn, c);
function setup(n = 2) {
  let g = createGame(n, 241, [], {
    edition: "base",
    actionMode: "normal",
    techPreset: "random",
    events: "full",
    scenario: "standard",
    computerPlayers: Array.from({ length: n }, (_, i) => i),
    ultronComputerPlayers: [0],
  });
  while (g.phase === "homes")
    g = step(g, {
      type: "home",
      system: g.systems.find(
        (s) =>
          s.planets.some((p) => p.home) &&
          !g.players.some((p) => p.home === s.id),
      ).id,
    });
  return g;
}
function rich(g) {
  for (const p of g.players) {
    p.unplaced = 0;
    p.used = ["move", "settle", "produce", "attack"];
  }
  g.players[0].credits = 15;
  g.players[0].reserve -= 15;
  g.phase = "tech";
  g.pending = null;
  g.turn = 0;
  return g;
}
function freeze(x) {
  if (x && typeof x === "object") {
    Object.values(x).forEach(freeze);
    Object.freeze(x);
  }
  return x;
}

test("Compensation retains the same card ID, price and effect, with its own updated face", () => {
  const c = CARD_MAP["tech.insurance"],
    a = ART.cards["tech.insurance"];
  assert.equal(c.title, "Compensation");
  assert.equal(c.cost, 3);
  assert.match(c.text, /each time your turn is skipped/);
  assert.match(c.text, /gain 1 Credit or 1 Ship/);
  assert.equal(a.name, "Compensation");
  assert.match(a.image, /compensation-/);
  const file = new URL(
    `../public${a.image.replace(/^\./, "")}`,
    import.meta.url,
  );
  assert.equal(statSync(file).size, a.bytes);
  assert.equal(readFileSync(file).subarray(0, 4).toString(), "RIFF");
  assert.equal(cardTitle(setup(), "tech.insurance"), "Compensation");
});

test("new Compensation rewards use the new name and retain the skipped-turn reward rules", () => {
  let g = setup();
  g.phase = "actions";
  g.pending = { kind: "insurance", after: 0, remaining: 1 };
  for (const p of g.players) p.unplaced = 0;
  for (const s of g.systems) s.tokens = [];
  system(g, g.players[0].home).tokens = [0, 0, 0, 0, 1, 1, 1, 1];
  g.players[0].techs.push("tech.insurance");
  g.players[0].reserve--;
  const reserve = g.players[0].reserve,
    credits = g.players[0].credits;
  g = step(g, { type: "insurance" });
  assert.equal(g.players[0].reserve, reserve - 1);
  assert.equal(g.players[0].credits, credits + 1);
  assert.ok(
    g.log.some((e) => e.text.startsWith("Compensation: gained 1 Credit")),
  );
  assertInvariants(g);
});

test("old records retain Insurance wording and exactly restore/replay after the visible rename", () => {
  const g = JSON.parse(
    gunzipSync(readFileSync("tests/fixtures/compensation-legacy-game.json.gz")),
  );
  assert.ok(g.players.some((p) => p.techs.includes("tech.insurance")));
  assert.equal(g.config.techNames, undefined);
  assert.equal(cardTitle(g, "tech.insurance"), "Insurance");
  assert.deepEqual(restoreGame(structuredClone(g)), g);
  assert.deepEqual(replayGame(g), g);
});

test("Compensation headings and prompts use the new name in the Status Box", () => {
  const g = setup();
  g.phase = "actions";
  g.pending = { kind: "insurance", after: 0, remaining: 1 };
  g.config.computerPlayers = [];
  g.config.ultronComputerPlayers = [];
  for (const p of g.players) p.unplaced = 0;
  system(g, g.players[0].home).tokens = [0, 0, 0, 0, 1, 1, 1, 1];
  g.players[0].techs.push("tech.insurance");
  g.players[0].reserve--;
  const h = harness();
  try {
    h.app.setGame(g);
    assert.match(h.root.textContent, /Compensation · skipped turn/);
    assert.doesNotMatch(h.root.textContent, /Insurance · skipped turn/);
  } finally {
    h.close();
  }
});

test("Base Ultron cannot buy the three forbidden Techs; human purchases remain legal", () => {
  for (const tech of ULTRON_BASE_FORBIDDEN) {
    const g = rich(setup());
    g.market = [tech];
    assert.deepEqual(computerMove(g, 0).command, { type: "buy", tech: null });
    g.market = Object.keys(CARD_MAP).filter((id) => id.startsWith("tech."));
    const bought = step(g, { type: "buy", tech });
    assert.ok(bought.players[0].techs.includes(tech));
    assertInvariants(bought);
  }
  assert.equal(computerStrategy(setup(), 0), ULTRON_BASE_VERSION);
});

test("Base Ultron prefers an affordable Death Sun or Soylent Green before the last round", () => {
  for (const tech of ["tech.death-sun", "tech.soylent-green"]) {
    const g = rich(setup());
    g.market = ["tech.research-lab", tech, ...ULTRON_BASE_FORBIDDEN];
    const command = computerMove(g, 0).command;
    assert.equal(command.type, "buy");
    assert.equal(command.tech, tech);
    g.market = Object.keys(CARD_MAP).filter((id) => id.startsWith("tech."));
    assert.ok(step(g, command).players[0].techs.includes(tech));
  }
  const g = rich(setup());
  g.phase = "event";
  g.pending = { kind: "eventChoice", event: "event.vorsprung" };
  g.market = ["tech.rapid-advance", "tech.research-lab"];
  assert.equal(computerMove(g, 0).command.tech, "tech.research-lab");
});

test("Base Ultron selects one combat Tech and refuses the other on a later purchase", () => {
  let g = rich(setup());
  const pair = ["tech.death-sun", "tech.soylent-green"];
  g.market = [...pair, "tech.research-lab"];
  const first = computerMove(g, 0).command;
  assert.ok(pair.includes(first.tech));
  g.market = Object.keys(CARD_MAP).filter((id) => id.startsWith("tech."));
  g = step(g, first);
  g.turn = 0;
  g.round++;
  const extra = 15 - g.players[0].credits;
  g.players[0].credits += extra;
  g.players[0].reserve -= extra;
  const other = pair.find((id) => id !== first.tech);
  g.market = [other, "tech.research-lab"];
  assert.notEqual(computerMove(g, 0).command.tech, other);
  const affordable = rich(setup());
  affordable.players[0].credits -= 5;
  affordable.players[0].reserve += 5;
  affordable.market = pair;
  assert.equal(computerMove(affordable, 0).command.tech, "tech.soylent-green");
});

test("combat Tech exclusion follows ownership even during Luddite Decree, while human purchases remain legal", () => {
  const pair = ["tech.death-sun", "tech.soylent-green"];
  for (const owned of pair)
    for (const inactive of [false, true]) {
      const g = rich(setup());
      g.players[0].techs.push(owned);
      g.players[0].reserve--;
      const other = pair.find((id) => id !== owned);
      g.market = [other];
      if (inactive)
        g.activeEvent = {
          id: "event.luddite-decree",
          owner: 1,
          round: g.round,
        };
      assert.deepEqual(computerMove(g, 0).command, { type: "buy", tech: null });
      g.activeEvent = null;
      g.market = Object.keys(CARD_MAP).filter((id) => id.startsWith("tech."));
      const human = step(g, { type: "buy", tech: other });
      assert.ok(pair.every((id) => human.players[0].techs.includes(id)));
      assertInvariants(human);
    }
});

test("Base Ultron keeps existing forbidden ownership and cannot read hidden information or mutate state", () => {
  const g = setup();
  g.players[0].techs.push("tech.government-incentives");
  g.players[0].reserve--;
  const hidden = structuredClone(g);
  hidden.seed = 773;
  hidden.rng = 123;
  hidden.events.reverse();
  hidden.exploreBag.reverse();
  for (const s of hidden.systems)
    if (!s.revealed) {
      s.template = "system.adams";
      s.rotation = 5;
      s.extraHoles = 9;
      s.planets = [];
    }
  const before = JSON.stringify(g),
    a = computerMove(freeze(g), 0).command,
    b = computerMove(hidden, 0).command;
  assert.deepEqual(a, b);
  assert.equal(JSON.stringify(g), before);
  assert.ok(g.players[0].techs.includes("tech.government-incentives"));
  assert.deepEqual(ultronBaseCommand(computerObservation(g, 0)), a);
});

test("Expansion Ultron retains all 84 frozen decisions across 2–7 players and both action modes", () => {
  const fixture = JSON.parse(
    gunzipSync(
      readFileSync("tests/fixtures/ultron-expansion-4.2-decisions.json.gz"),
    ),
  );
  assert.equal(fixture.samples.length, 84);
  for (const { game, owner, command } of fixture.samples) {
    assert.deepEqual(computerMove(freeze(game), owner).command, command);
    assert.throws(() => ultronBaseCommand(game), /cannot control an Expansion/);
  }
});
