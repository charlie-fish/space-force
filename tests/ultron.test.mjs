import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import {
  createGame,
  applyCommand,
  assertInvariants,
  replayGame,
  system,
  availableSystems,
  canPlan,
  scoreGame,
} from "../work/compiled/engine.js";
import {
  computerMove,
  computerStrategy,
} from "../work/compiled/computer-expansion.js";
import {
  computerObservation,
  chooseComputerCommand,
} from "../work/compiled/computer.js";
import { computerMove as previous } from "./fixtures/expansion2-computer.mjs";
import { computerLabel } from "../work/compiled/computer-labels.js";
import { restoreGame } from "../work/compiled/persistence.js";
import { dolphinOptions } from "../work/compiled/expansion-engine.js";
import { OBJECTIVE_IDS, objectiveProgress } from "../work/compiled/tribes.js";
import {
  ultronCommand,
  ultronObjectiveValue,
  ultronInputGuard,
} from "../work/compiled/computer-ultron.js";
import { sqliteStore } from "../server/sqlite.mjs";
import { OnlineService } from "../work/compiled/online/service.js";
import { JSDOM } from "jsdom";
import { OnlineClient } from "../work/compiled/online/client.js";
import { mountGameClient } from "../work/compiled/lobby.js";
import { harness } from "./ui-harness.mjs";
const options = (n = 3, mode = "normal") => ({
  edition: "expansion",
  techPreset: "random",
  events: "full",
  scenario: "standard",
  actionMode: mode,
  computerPlayers: Array.from({ length: n }, (_, i) => i),
  harderComputerPlayers: Array.from({ length: n - 1 }, (_, i) => i + 1),
  ultronComputerPlayers: [0],
});
function setup(seed = 173, n = 3, mode = "normal") {
  let g = createGame(n, seed, [], options(n, mode));
  for (let i = 0; g.phase === "homes" && i < 100; i++) {
    const m = computerMove(g, g.turn);
    g = applyCommand(g, m.owner, m.command);
  }
  assert.equal(g.phase, "plan");
  return g;
}
function objective(g, value) {
  const old = g.players[0].tribe.objective,
    other = g.players.find((p) => p.id !== 0 && p.tribe.objective === value);
  if (other) other.tribe.objective = old;
  g.players[0].tribe.objective = value;
}
function freeze(v) {
  if (v && typeof v === "object") {
    Object.values(v).forEach(freeze);
    Object.freeze(v);
  }
  return v;
}
function secrets(g) {
  const other = structuredClone(g);
  other.seed = 112233;
  other.rng = 998877;
  other.commands = [];
  other.log = [];
  other.events = other.events.map((id, i) =>
    g.players[0].techs.includes("tech.foresight") && i < 2
      ? id
      : "unobservable-event",
  );
  other.exploreBag = other.exploreBag.map(() => "blackHole");
  for (const s of other.systems)
    if (!s.revealed) {
      s.template = "unobservable-system";
      s.rotation = 5;
      s.extraHoles = 3;
      s.planets = [];
    } else
      for (const q of s.planets)
        if (q.explore && !q.exploreFaceUp) q.explore = "blackHole";
  if (other.auction)
    other.auction.bids = other.auction.bids.map((b, id) =>
      id !== 0 && b !== null ? b + 2 : b,
    );
  if (
    other.simultaneous &&
    ["choose", "insurance"].includes(other.simultaneous.stage)
  )
    for (const p of other.players)
      if (p.id !== 0)
        other.simultaneous.choices[p.id] = {
          system: other.systems[0].id,
          slot: "attack",
          action: "attack",
        };
  return other;
}
test("local Edition follows Events, all three controllers are distinct, and Ultron persists without enabling Skynet", () => {
  const h = harness();
  try {
    const controls = [...h.root.querySelectorAll(".setup-options select")].map(
      (el) => el.dataset.setting,
    );
    assert.ok(controls.indexOf("edition") > controls.indexOf("event-mode"));
    assert.equal(
      controls.indexOf("edition"),
      controls.indexOf("event-mode") + 1,
    );
    h.input('[data-setting="edition"]', "expansion");
    h.input('[data-controller="1"]', "ultron");
    assert.equal(
      h.root.querySelector('[data-controller="1"]').selectedOptions[0]
        .textContent,
      "Computer (Ultron)",
    );
    h.root
      .querySelector("#setup-form")
      .dispatchEvent(
        new h.window.Event("submit", { bubbles: true, cancelable: true }),
      );
    const g = h.app.getGame();
    assert.deepEqual(g.config.computerPlayers, [1]);
    assert.deepEqual(g.config.ultronComputerPlayers, [1]);
    assert.equal(g.config.harderComputerPlayers, undefined);
    const intro = h.root.querySelector(".tribe-intro");
    assert.equal(intro.querySelectorAll("strong").length, 4);
    assert.equal(
      (intro.textContent.match(/Endgame objective:/g) || []).length,
      2,
    );
    assert.equal((intro.textContent.match(/Power:/g) || []).length, 2);
    assert.deepEqual(restoreGame(structuredClone(g)), g);
  } finally {
    h.close();
  }
  assert.equal(computerLabel("easier"), "Computer (HAL)");
  assert.equal(computerLabel("harder"), "Computer (Skynet)");
  assert.equal(computerLabel("ultron"), "Computer (Ultron)");
});
for (const mode of ["live", "async"])
  test(`${mode} lobby puts Edition after Events and offers Ultron without contacting production`, async () => {
    const dom = new JSDOM('<div id="app"></div>', {
        url: "https://isolated.test/",
      }),
      root = dom.window.document.querySelector("#app");
    dom.window.scrollTo = () => {};
    const client = new OnlineClient(
      dom.window.localStorage,
      async () =>
        new Response(JSON.stringify({ rooms: [] }), {
          headers: { "content-type": "application/json" },
        }),
      "/isolated-api",
    );
    const app = mountGameClient(root, dom.window.localStorage, client);
    try {
      await app.ready;
      root
        .querySelector(`[data-mode="${mode}"]`)
        .dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
      const select = [
        ...root.querySelectorAll("#create-room [data-room-setting]"),
      ];
      const index = (k) =>
        select.findIndex((el) => el.dataset.roomSetting === k);
      assert.equal(index("edition"), index("events") + 1);
      const computers = root.querySelector('[data-room-setting="computers"]');
      computers.value = "1";
      computers.dispatchEvent(
        new dom.window.Event("change", { bubbles: true }),
      );
      assert.equal(
        root.querySelector('[data-room-computer="0"] option[value="ultron"]')
          .textContent,
        "Computer (Ultron)",
      );
    } finally {
      app.destroy();
      dom.window.close();
    }
  });
test("new Dolphins are automatically placed at seeded random valid locations, without a player decision", () => {
  const seen = new Set(),
    selectedIndices = new Set();
  let games = 0;
  for (const n of [2, 3, 4, 5, 6, 7])
    for (const homeSystems of ["normal", "symmetrical"])
      for (let seed = 0; seed < 18; seed++) {
        let g = createGame(n, seed, [], { ...options(n), homeSystems });
        if (!g.players.some((p) => p.tribe.animal === "dolphins")) continue;
        for (let i = 0; g.phase === "homes" && i < 100; i++) {
          assert.ok(
            !(g.pending?.kind === "animal" && g.pending.animal === "dolphins"),
          );
          const m = computerMove(g, g.turn);
          g = applyCommand(g, m.owner, m.command);
        }
        assert.equal(g.phase, "plan");
        const p = g.players.find((p) => p.tribe.animal === "dolphins"),
          s = g.systems.find((s) => s.id === `dolphin-${p.id}`);
        assert.ok(s);
        assert.equal(s.planets.length, 3);
        assert.ok(s.planets.every((q) => q.capacity === 1 && !q.home));
        const before = {
          ...g,
          systems: g.systems.filter((t) => t.id !== s.id),
        };
        const positions = dolphinOptions(before, p.id);
        assert.ok(positions.some((o) => o.q === s.q && o.r === s.r));
        if (positions.length > 1)
          selectedIndices.add(
            positions.findIndex((o) => o.q === s.q && o.r === s.r),
          );
        assert.deepEqual(replayGame(g), g);
        assertInvariants(g);
        seen.add(`${s.q},${s.r}`);
        games++;
      }
  assert.ok(games > 20);
  assert.ok(seen.size > 3);
  assert.ok(selectedIndices.size > 1);
});
test("historical expansion games with the approved Dolphin art still accept and replay manual placement", () => {
  let g = createGame(3, 0, [], options());
  delete g.config.dolphinPlacement;
  let decisions = 0;
  while (g.phase === "homes") {
    if (g.pending?.kind === "animal" && g.pending.animal === "dolphins")
      decisions++;
    const m = computerMove(g, g.turn);
    g = applyCommand(g, m.owner, m.command);
  }
  assert.equal(decisions, 1);
  assert.deepEqual(replayGame(g), g);
  assert.deepEqual(restoreGame(structuredClone(g)), g);
});
test("Ultron cannot be assigned to humans, duplicate seats or a Skynet seat", () => {
  for (const ultronComputerPlayers of [[0], [1, 1]])
    assert.throws(
      () =>
        createGame(2, 1, [], {
          ...options(2),
          computerPlayers: [1],
          ultronComputerPlayers,
        }),
      /Ultron seats/,
    );
  assert.throws(
    () =>
      createGame(2, 1, [], {
        ...options(2),
        harderComputerPlayers: [0],
        ultronComputerPlayers: [0],
      }),
    /Ultron seats/,
  );
  const g = setup();
  assert.equal(computerStrategy(g, 0), "ultron-2-cards-5");
  assert.equal(computerStrategy(g, 1), 6);
  g.config.harderComputerPlayers = [];
  assert.equal(computerStrategy(g, 1), 3);
  g.players[0].forfeited = true;
  g.config.ultronComputerPlayers = [1];
  assert.equal(computerStrategy(g, 0), "ultron-2-cards-5");
});
test("HAL and Skynet retain their exact expansion decisions and frozen source files", () => {
  for (const mode of ["normal", "simultaneous"]) {
    let g = createGame(3, 741, [], {
      ...options(3, mode),
      ultronComputerPlayers: [],
      harderComputerPlayers: [1, 2],
    });
    for (let i = 0; i < 125; i++) {
      const move = computerMove(g);
      assert.deepEqual(move, previous(g));
      g = applyCommand(g, move.owner, move.command);
    }
  }
  const hashes = JSON.parse(
    readFileSync(
      new URL("./fixtures/ultron-baseline-sha256.json", import.meta.url),
    ),
  );
  for (const [file, expected] of Object.entries(hashes))
    assert.equal(
      createHash("sha256").update(readFileSync(file)).digest("hex"),
      expected,
      file,
    );
});
test("Ultron decisions are deterministic, immutable and independent of private maps, RNG, bags, bids and simultaneous selections", () => {
  for (const mode of ["normal", "simultaneous"]) {
    let g = setup(31, 3, mode);
    const states = [g];
    const foresight = structuredClone(g);
    foresight.players[0].techs.push("tech.foresight");
    states.push(foresight);
    if (mode === "simultaneous") {
      let sealed = structuredClone(g);
      for (let i = 0; sealed.phase === "plan" && i < 20; i++) {
        const home = system(sealed, sealed.players[sealed.turn].home);
        const target = canPlan(sealed, home)
          ? home
          : sealed.systems.find((s) => canPlan(sealed, s));
        sealed = applyCommand(sealed, sealed.turn, {
          type: "plan",
          system: target.id,
        });
      }
      assert.equal(sealed.simultaneous.stage, "choose");
      states.push(sealed);
    }
    g = structuredClone(g);
    g.round = g.roundLimit;
    states.push(g);
    g = structuredClone(g);
    g.phase = "event";
    g.pending = { kind: "bid" };
    g.auction = { bids: [null, 2, 1], winner: null, paid: 0 };
    states.push(g);
    for (const state of states) {
      const snapshot = JSON.stringify(state),
        expected = computerMove(freeze(state), 0);
      assert.deepEqual(computerMove(freeze(secrets(state)), 0), expected);
      assert.equal(JSON.stringify(state), snapshot);
    }
  }
});
test("Objective evaluation uses all twelve public criteria and never includes Lions starting Tech printed value", () => {
  const g = setup();
  g.round = g.roundLimit;
  for (const id of OBJECTIVE_IDS) {
    objective(g, id);
    const value = ultronObjectiveValue(g);
    assert.ok(Number.isFinite(value));
    assert.equal(value === 12, objectiveProgress(g, 0).met);
  }
  objective(g, "bright");
  g.players[0].techs = ["tech.spice"];
  g.players[0].tribe.lionTech = "tech.spice";
  assert.equal(ultronObjectiveValue(g), 0);
});
test("Ultron preserves a Wealthy scoring bonus instead of spending it on one Tech point", () => {
  const g = setup(),
    p = g.players[0];
  objective(g, "wealthy");
  g.round = g.roundLimit;
  g.phase = "tech";
  g.turn = 0;
  g.pending = null;
  g.context = null;
  p.reserve += p.credits - 7;
  p.credits = 7;
  p.techs = [];
  g.market = ["tech.research-lab"];
  const c = computerMove(g, 0).command;
  assert.deepEqual(c, { type: "buy", tech: null });
});
test("Ultron Storks obey normal Investment placement restrictions while Reinforcements can go anywhere face up", () => {
  let g;
  for (let seed = 0; seed < 100; seed++) {
    g = setup(seed);
    if (g.players[0].tribe.animal === "storks") break;
  }
  assert.equal(g.players[0].tribe.animal, "storks");
  g.phase = "investments";
  g.pending = null;
  g.turn = 0;
  g.players[0].reserve -= 2;
  g.players[0].invested = 2;
  const c = computerMove(g, 0).command;
  assert.equal(c.type, "allocate");
  assert.equal(
    c.credits + Object.values(c.ships).reduce((a, b) => a + b, 0),
    2,
  );
  assert.ok(
    Object.keys(c.ships).every((id) =>
      availableSystems(g).some((s) => s.id === id),
    ),
  );
  applyCommand(g, 0, c);
});
test("Ultron Base mode uses the unchanged Skynet policy through the same observation boundary", () => {
  const g = createGame(2, 41, [], {
    techPreset: "random",
    scenario: "standard",
    computerPlayers: [0, 1],
    ultronComputerPlayers: [0],
  });
  const view = computerObservation(g, 0);
  view.config.harderComputerPlayers = [0];
  assert.deepEqual(computerMove(g, 0).command, chooseComputerCommand(view));
});
for (const [n, mode, seed] of [
  [2, "normal", 81263],
  [3, "simultaneous", 92419],
  [7, "simultaneous", 811],
  [6, "normal", 81263],
])
  test(`all-Ultron ${n}-player ${mode} expansion finishes, conserves rockets, restores and exactly replays`, () => {
    const ids = Array.from({ length: n }, (_, i) => i);
    let g = createGame(n, seed, [], {
      ...options(n, mode),
      ultronComputerPlayers: ids,
      harderComputerPlayers: [],
    });
    for (let i = 0; g.phase !== "finished" && i < 3000; i++) {
      const m = computerMove(g);
      assert.ok(m);
      g = applyCommand(g, m.owner, m.command);
      if (i === 70) g = restoreGame(structuredClone(g));
    }
    assert.equal(g.phase, "finished");
    assertInvariants(g);
    assert.deepEqual(replayGame(g), g);
    assert.deepEqual(g.scores, scoreGame(g));
  });
for (const format of ["live", "async"])
  test(`isolated ${format} room stores and serves Ultron separately from HAL and Skynet`, async () => {
    const db = sqliteStore(),
      api = new OnlineService(db.store);
    try {
      const h = await api.create({
        name: "Human",
        secret: Buffer.from(
          crypto.getRandomValues(new Uint8Array(32)),
        ).toString("base64url"),
        settings: {
          edition: "expansion",
          capacity: 2,
          format,
          visibility: "private",
          techPreset: "random",
          events: "full",
          actionMode: "simultaneous",
          computers: 1,
          computerDifficulties: ["ultron"],
          responseHours: 24,
          graceHours: 24,
        },
      });
      assert.equal(
        h.room.members.find((m) => m.computer).computerDifficulty,
        "ultron",
      );
      await api.lobbyAction(h.room.id, h.you, "ready", {
        ready: true,
        settings: h.room.settings,
      });
      await api.lobbyAction(h.room.id, h.you, "start", {
        version: (await db.store.get(h.room.id)).version,
      });
      const room = await db.store.get(h.room.id);
      assert.equal(room.game.config.ultronComputerPlayers.length, 1);
      assert.equal(room.game.config.harderComputerPlayers, undefined);
      assert.ok(room.game.players.every((p) => p.tribe));
      assert.deepEqual(replayGame(room.game), room.game);
    } finally {
      db.close();
    }
  });

function animalSetup(animal) {
  for (let seed = 0; seed < 200; seed++) {
    let g = createGame(3, seed, [], options());
    if (g.players[0].tribe.animal !== animal) continue;
    while (g.phase === "homes") {
      const m = computerMove(g, g.turn);
      g = applyCommand(g, m.owner, m.command);
    }
    return g;
  }
  throw Error("No animal setup found");
}
function actionPosition(animal) {
  const g = animalSetup(animal),
    own = g.players[0],
    home = system(g, own.home);
  g.phase = "actions";
  g.turn = 0;
  g.pending = null;
  g.context = null;
  for (const p of g.players) {
    p.unplaced = 0;
    p.used = [];
  }
  for (const s of g.systems) s.tokens = [];
  system(g, g.players[1].home).tokens = [0];
  system(g, g.players[2].home).tokens = [1, 2];
  // A reached, productive home whose output can replace an empty action.
  own.reserve += home.ships[0];
  home.ships[0] = 0;
  for (const q of home.planets.filter((q) => !q.home)) {
    const add = q.capacity - q.owners.reduce((a, b) => a + b, 0);
    q.owners[0] += add;
    own.reserve -= add;
  }
  return g;
}
test("Ultron Newts redirect an empty action to productive face-up territory, using a legal permanent slot", () => {
  const g = actionPosition("newts"),
    source = system(g, g.players[1].home);
  g.round = g.roundLimit;
  objective(g, "sprawling");
  system(g, g.players[1].home).ships[0] += 4;
  g.players[0].reserve -= 4;

  const c = ultronCommand(computerObservation(g, 0), () => ({
    type: "resolve",
    system: source.id,
    action: "produce",
    invest: true,
  }));
  assert.equal(c.invest, false);
  assert.equal(c.power.system, g.players[0].home);
  const after = applyCommand(g, 0, c);
  assert.equal(after.players[0].tribe.tokens, 1);
  assert.ok(system(after, g.players[0].home).ships[0] > 0);
});
test("Ultron Chameleons can turn an empty ATTACK slot into PRODUCE while keeping the normal action slot accounting", () => {
  const g = actionPosition("chameleons"),
    home = system(g, g.players[0].home);
  g.round = g.roundLimit;
  objective(g, "sprawling");
  system(g, g.players[1].home).ships[0] += 4;
  g.players[0].reserve -= 4;

  for (const s of g.systems) s.tokens = s.tokens.filter((id) => id !== 0);
  home.tokens = [0];
  const c = ultronCommand(computerObservation(g, 0), () => ({
    type: "resolve",
    system: home.id,
    action: "attack",
    invest: true,
  }));
  assert.equal(c.invest, false);
  assert.equal(c.power.action, "produce");
  const after = applyCommand(g, 0, c);
  assert.equal(after.players[0].tribe.tokens, 1);
  assert.ok(after.players[0].used.includes("attack"));
  assert.ok(after.players[0].tribe.actions.includes("produce"));
});
test("Ultron Elephants keep their slots for useful Event changes rather than paying for an already-global benefit", () => {
  const g = animalSetup("elephants");
  g.phase = "event";
  g.pending = { kind: "animal", animal: "elephants", stage: "event" };
  g.turn = 0;
  g.activeEvent = { id: "event.economic-boom", owner: 1 };
  assert.deepEqual(computerMove(g, 0).command, {
    type: "animal",
    mode: "normal",
  });
  g.activeEvent.id = "event.capital-injection";
  assert.deepEqual(computerMove(g, 0).command, {
    type: "animal",
    mode: "apply",
  });
});

test("Ultron Chameleons declare the performed action and preserve the spent slot under Recession", () => {
  const g = actionPosition("chameleons"),
    home = system(g, g.players[0].home),
    p = g.players[0];
  for (const s of g.systems) s.tokens = s.tokens.filter((id) => id !== 0);
  home.tokens = [0];
  const q = home.planets.find((q) => !q.home);
  p.reserve += q.owners[0];
  q.owners[0] = 0;
  home.ships[0] += 2;
  p.reserve -= 2;
  g.activeEvent = { id: "event.recession", owner: 1, round: g.round };
  const c = ultronCommand(computerObservation(g, 0), () => ({
    type: "resolve",
    system: home.id,
    action: "produce",
    invest: true,
  }));
  assert.equal(c.slot, "produce");
  assert.equal(c.action, c.power.action);
  assert.notEqual(c.action, "produce");
  const next = applyCommand(g, 0, c);
  assert.ok(next.players[0].used.includes("produce"));
  assert.equal(next.players[0].tribe.tokens, 1);
});

test("Ultron can return Credits through Flexible Economy to complete Cautious before final scoring", () => {
  const g = setup(),
    p = g.players[0];
  objective(g, "cautious");
  g.round = g.roundLimit;
  g.phase = "tech";
  g.pending = null;
  g.context = null;
  g.turn = 0;
  p.reserve = 3;
  p.credits = 6;
  p.techs = ["tech.flexible-economy"];
  g.market = ["tech.flexible-economy"];
  const c = computerMove(g, 0).command;
  assert.deepEqual(c, { type: "returnCredits", count: 2 });
});

test("Ultron keeps enough Credits for Wealthy when making its last sealed bid", () => {
  const g = setup(),
    p = g.players[0];
  objective(g, "wealthy");
  g.round = g.roundLimit;
  g.phase = "event";
  g.pending = { kind: "bid" };
  g.turn = 0;
  p.credits = 6;
  g.revealedEvents = ["event.all-your-base", "event.spacetime-rip"];
  const c = ultronCommand(computerObservation(g, 0), () => ({
    type: "bid",
    amount: 3,
  }));
  assert.deepEqual(c, { type: "bid", amount: 0 });
});
test("Ultron can legally sacrifice surplus ordinary Ships for Economical while preserving a patrol", () => {
  const g = actionPosition("hares"),
    p = g.players[0],
    home = system(g, p.home);
  objective(g, "economical");
  g.round = g.roundLimit;
  g.phase = "actions";
  g.pending = null;
  g.turn = 0;
  for (const s of g.systems) {
    p.reserve += s.ships[0];
    s.ships[0] = 0;
    s.tokens = s.tokens.filter((id) => id !== 0);
  }
  home.ships[0] = 9;
  p.reserve -= 9;
  home.tokens = [0];
  p.used = ["move", "settle", "produce"];
  const c = computerMove(g, 0).command;
  assert.equal(c.type, "resolve");
  assert.equal(c.action, "attack");
  assert.ok(c.attack.sacrifice >= 3);
  assert.equal(c.invest, false);
  const after = applyCommand(g, 0, c);
  assert.ok(system(after, home.id).ships[0] > 0);
  assert.ok(objectiveProgress(after, 0).met);
});

test("Ultron scores unmet Objectives as zero at the actual endgame boundary", () => {
  const g = setup();
  g.phase = "endgame";
  objective(g, "cautious");
  g.players[0].reserve = 4;
  assert.equal(ultronObjectiveValue(g, 0), 0);
  g.players[0].reserve = 5;
  assert.equal(ultronObjectiveValue(g, 0), 12);
});

test("Ultron considers complete two-Ship garrisons when allocating final Investments", () => {
  const g = animalSetup("hares"),
    p = g.players[0];
  objective(g, "ubiquitous");
  g.phase = "investments";
  g.round = g.roundLimit;
  g.turn = 0;
  g.pending = null;
  g.context = null;
  p.techs = [];
  p.credits = 0;
  p.invested = 4;
  for (const s of g.systems) s.ships[0] = 0;
  const homes = g.players.map((p) => system(g, p.home));
  homes[0].ships[0] = 2;
  for (const s of homes.slice(1)) s.planets.find((q) => q.home).owners[0]++;
  p.reserve =
    40 -
    p.invested -
    g.systems.reduce(
      (n, s) => n + s.ships[0] + s.planets.reduce((n, q) => n + q.owners[0], 0),
      0,
    );
  const c = computerMove(g, 0).command;
  assert.equal(c.type, "allocate");
  assert.equal(c.credits, 0);
  assert.deepEqual(
    c.ships,
    Object.fromEntries(homes.slice(1).map((s) => [s.id, 2])),
  );
  const end = applyCommand(g, 0, c);
  assert.ok(objectiveProgress(end, 0).met);
});

test("a Chameleon's last Reserve rocket cannot also be allocated as production", () => {
  const g = actionPosition("chameleons");
  g.players[0].reserve = 1;
  const command = {
    type: "resolve",
    system: g.players[0].home,
    action: "produce",
    slot: "attack",
    credits: 1,
  };
  g.simultaneous = {
    stage: "resolve",
    choices: { 0: { power: { action: "produce" } } },
    frames: { 0: { started: false } },
  };
  const corrected = ultronInputGuard(g, Object.freeze(command));
  assert.equal(corrected.credits, 0);
  assert.equal(command.credits, 1);
  g.simultaneous.frames[0].started = true;
  assert.equal(ultronInputGuard(g, command), command);
});

test("Ultron completes Flexibility's performed-action choice before submitting an action payload", () => {
  const g = actionPosition("storks");
  g.simultaneous = {
    stage: "resolve",
    participants: [0],
    choices: {
      0: { system: g.players[0].home, slot: "attack", action: "attack" },
    },
    frames: {
      0: {
        chooseAction: true,
        started: false,
        done: false,
        pending: null,
        context: null,
      },
    },
  };
  const resolve = {
    type: "resolve",
    system: g.players[0].home,
    action: "produce",
    credits: 1,
  };
  assert.deepEqual(ultronInputGuard(g, resolve), {
    type: "simAction",
    action: "produce",
  });
  const command = ultronCommand(computerObservation(g, 0), () => ({
    type: "simAction",
    action: "settle",
  }));
  assert.equal(command.type, "simAction");
});

test("Ultron rebuilds a Patrol-blocked attack after capping ordinary Ships, preserving sparkly rockets", () => {
  const r = JSON.parse(
    gunzipSync(
      readFileSync(
        new URL("./fixtures/ultron-patrol-failure.json.gz", import.meta.url),
      ),
    ),
  );
  assert.throws(
    () => applyCommand(r.game, r.move.owner, r.move.command),
    /Patrol protects/,
  );
  const c = ultronInputGuard(
    computerObservation(r.game, r.move.owner),
    r.move.command,
  );
  assert.notDeepEqual(c, r.move.command);
  const next = applyCommand(r.game, r.move.owner, c);
  assertInvariants(next);
  assert.ok(c.attack.sacrifice <= 2);
});

test("Ultron Minks preserve Reserve when their visible next Tech is funded, and collect toward an unaffordable one", () => {
  const g = animalSetup("minks"),
    p = g.players[0];
  g.phase = "actions";
  g.turn = 0;
  g.pending = { kind: "animal", animal: "minks", stage: "reward" };
  p.reserve = 15;
  p.credits = 7;
  const buy = (view) => {
    assert.equal(view.phase, "tech");
    assert.equal(view.seed, 0);
    return {
      type: "buy",
      tech: view.players[0].credits >= 7 ? "tech.government-incentives" : null,
    };
  };
  assert.deepEqual(ultronCommand(computerObservation(g, 0), buy), {
    type: "animal",
    amount: 0,
  });
  p.credits = 5;
  assert.deepEqual(ultronCommand(computerObservation(g, 0), buy), {
    type: "animal",
    amount: 2,
  });
  p.credits = 0;
  assert.deepEqual(ultronCommand(computerObservation(g, 0), buy), {
    type: "animal",
    amount: 3,
  });
});

test("Ultron Elephants keep an opt-in slot when Hive Mind has no shared planet to reward", () => {
  const g = animalSetup("elephants");
  for (const s of g.systems)
    for (const q of s.planets)
      if (q.owners[0]) q.owners = q.owners.map((n, id) => (id === 0 ? n : 0));
  g.phase = "event";
  g.turn = 0;
  g.pending = { kind: "animal", animal: "elephants", stage: "event" };
  g.activeEvent = { id: "event.hive-mind", owner: 1 };
  assert.deepEqual(computerMove(g, 0).command, {
    type: "animal",
    mode: "normal",
  });
});

test("two-player Ultron Lions can choose an ongoing starting engine instead of only a one-off effect", () => {
  let g;
  for (let seed = 0; seed < 200; seed++) {
    g = createGame(2, seed, [], options(2));
    if (g.players[0].tribe.animal === "lions") break;
  }
  assert.equal(g.players[0].tribe.animal, "lions");
  for (
    let i = 0;
    i < 80 &&
    !(
      g.pending?.kind === "animal" &&
      g.pending.stage === "setup" &&
      g.turn === 0
    );
    i++
  ) {
    const m = computerMove(g);
    g = applyCommand(g, m.owner, m.command);
  }
  g.config.ultronLionRotation = 0;
  const c = computerMove(g, 0).command;
  assert.deepEqual(c, { type: "animal", tech: "tech.government-incentives" });
  const next = applyCommand(g, 0, c);
  assert.equal(next.players[0].tribe.lionTech, "tech.government-incentives");
});

test("Ultron skips a Chameleon choice when its Reserve runs out after the wave was revealed", () => {
  const r=JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/ultron-chameleon-empty.json.gz',import.meta.url))));
  assert.throws(()=>applyCommand(r.game,r.move.owner,r.move.command),/unused Chameleon/);
  const corrected=ultronInputGuard(computerObservation(r.game,r.move.owner),r.move.command);
  assert.deepEqual(corrected,{type:'simPower',skip:true});
  assertInvariants(applyCommand(r.game,r.move.owner,corrected));
  const g = animalSetup("chameleons");
  g.players[0].reserve = 0;
  assert.deepEqual(
    ultronInputGuard(g, { type: "simPower", action: "produce" }),
    { type: "simPower", skip: true },
  );
  g.players[0].reserve = 1;
  g.players[0].tribe.actions = ["produce"];
  assert.deepEqual(
    ultronInputGuard(g, { type: "simPower", action: "produce" }),
    { type: "simPower", skip: true },
  );
  const c = { type: "simPower", action: "settle" };
  assert.equal(ultronInputGuard(g, c), c);
});
