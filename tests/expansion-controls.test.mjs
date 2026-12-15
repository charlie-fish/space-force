import test from "node:test";
import assert from "node:assert/strict";
import {
  createGame,
  applyCommand,
  assertInvariants,
  canMove,
  system,
} from "../work/compiled/engine.js";
import { computerMove } from "../work/compiled/computer-expansion.js";
import { tribeName } from "../work/compiled/tribes.js";
import { adjustSparklyDraft } from "../work/compiled/sparkly-draft.js";
import { sparklyFlow } from "../work/compiled/rocket-trace.js";
import { harness } from "./ui-harness.mjs";
const config = {
  edition: "expansion",
  techPreset: "random",
  scenario: "standard",
  events: "full",
};
function setup(animal) {
  for (let seed = 0; seed < 100; seed++) {
    let g = createGame(3, seed, [], config);
    if (animal && g.players[0].tribe.animal !== animal) continue;
    for (let i = 0; g.phase === "homes" && i < 80; i++) {
      const m = computerMove(g, g.turn);
      g = applyCommand(g, m.owner, m.command);
    }
    assert.equal(g.phase, "plan");
    return g;
  }
  throw Error("No matching setup");
}
function actions() {
  const g = setup("tortoises");
  g.phase = "actions";
  g.turn = 0;
  g.pending = null;
  g.context = null;
  for (const p of g.players) p.unplaced = 0;
  for (const s of g.systems) s.tokens = [];
  system(g, g.players[1].home).tokens = [1, 2];
  return g;
}
function productionChoice() {
  let g = actions();
  const p = g.players[0],
    home = system(g, p.home),
    other = system(g, g.players[1].home);
  p.reserve--;
  other.ships[0]++;
  p.sparkly = { reserve: 4, [`ships:${other.id}`]: 1 };
  home.tokens = [0];
  g = applyCommand(g, 0, {
    type: "resolve",
    system: home.id,
    action: "produce",
    credits: 0,
  });
  assert.equal(g.pending.kind, "sparkly");
  return { g, zone: `ships:${home.id}`, fixed: `ships:${other.id}` };
}
const selector = (z) => `[data-sparkly-zone="${z}"]`;
const total = (values) => Object.values(values).reduce((a, b) => a + b, 0);
test("sparkly plus/minus buttons link movable locations to Reserve and stop at their bounds", () => {
  const h = harness();
  try {
    const { g, zone, fixed } = productionChoice();
    h.app.setGame(g);
    const target = () => h.root.querySelector(selector(zone));
    const plus = () => target().closest(".quantity-row").querySelector('[data-delta="1"]');
    const minus = () => target().closest(".quantity-row").querySelector('[data-delta="-1"]');
    const reserve = Number(h.root.querySelector(selector("reserve")).value), value = Number(target().value);
    assert.equal(h.root.querySelector(selector(fixed)), null);
    plus().click();
    assert.equal(Number(target().value), value + 1);
    assert.equal(Number(h.root.querySelector(selector("reserve")).value), reserve - 1);
    minus().click();
    assert.equal(Number(target().value), value);
    assert.equal(Number(h.root.querySelector(selector("reserve")).value), reserve);
    for (let i = 0; i < 8; i++) plus().click();
    assert.equal(Number(target().value), Number(target().max));
    assert.equal(plus().disabled, true);
    for (let i = 0; i < 8; i++) minus().click();
    assert.equal(Number(target().value), Number(target().min));
    assert.equal(minus().disabled, true);
    assert.equal(h.app.getGame(), g);
  } finally { h.close(); }
});
test("the Status Box and page header show the displayed player’s Tribe, and update on a turn change", () => {
  const h = harness();
  try {
    const g = setup();
    g.players[0].name = "<Pilot & friends>";
    h.app.setGame(g);
    for (const target of [
      "#status-box .turn-bar > .player-badge",
      ".header-player > .player-badge",
    ]) {
      const badge = h.root.querySelector(target);
      assert.ok(badge.textContent.includes(g.players[0].name));
      assert.equal(
        badge.querySelector(".player-tribe").textContent,
        tribeName(g.players[0]),
      );
      assert.equal(badge.querySelector("pilot"), null);
    }
    g.turn = 1;
    h.app.setGame(g);
    assert.equal(
      h.root.querySelector(".header-player .player-tribe").textContent,
      tribeName(g.players[1]),
    );
    assert.equal(
      h.root.querySelector("#status-box .turn-bar .player-tribe").textContent,
      tribeName(g.players[1]),
    );
  } finally {
    h.close();
  }
});
test("Base-game player badges retain their name and have no Tribe label", () => {
  const h = harness();
  try {
    const g = createGame(2, 13);
    h.app.setGame(g);
    assert.equal(h.root.querySelector(".player-tribe"), null);
    assert.equal(
      h.root.querySelector(".header-player .player-badge").textContent,
      g.players[0].name,
    );
  } finally {
    h.close();
  }
});
test("sparkly inputs hide fixed locations, link both ways to Reserve, retain focus and commit all five physical colours", () => {
  const h = harness();
  try {
    const { g, zone, fixed } = productionChoice(),
      before = JSON.stringify(g);
    h.app.setGame(g);
    const bounds = g.pending.bounds;
    const inputs = [...h.root.querySelectorAll("[data-sparkly-zone]")];
    assert.ok(inputs.length >= 2);
    assert.ok(
      inputs.every(
        (el) =>
          bounds[el.dataset.sparklyZone].min <
          bounds[el.dataset.sparklyZone].max,
      ),
    );
    assert.equal(h.root.querySelector(selector(fixed)), null);
    const reserve = Number(h.root.querySelector(selector("reserve")).value),
      old = Number(h.root.querySelector(selector(zone)).value);
    const target = h.root.querySelector(selector(zone));
    target.focus();
    h.input(selector(zone), old + 1, "input");
    assert.equal(
      h.root.querySelector(selector("reserve")).value,
      String(reserve - 1),
    );
    assert.equal(h.window.document.activeElement, target);
    assert.equal(h.app.getGame(), g);
    assert.equal(JSON.stringify(g), before);
    h.input(selector("reserve"), reserve, "input");
    assert.equal(h.root.querySelector(selector(zone)).value, String(old));
    h.input(selector(zone), old + 1, "change");
    const allocations = Object.fromEntries(
      [...h.root.querySelectorAll("[data-sparkly-zone]")].map((el) => [
        el.dataset.sparklyZone,
        Number(el.value),
      ]),
    );
    assert.equal(total(allocations) + 1, 5);
    assert.equal(
      h.root.querySelector('[data-action="commit-sparkly"]').disabled,
      false,
    );
    h.click('[data-action="commit-sparkly"]');
    const after = h.app.getGame();
    assert.equal(after.players[0].sparkly[fixed], 1);
    assert.equal(after.players[0].sparkly[zone], old + 1);
    assert.equal(total(after.players[0].sparkly), 5);
    assertInvariants(after);
  } finally {
    h.close();
  }
});
test("when Reserve is fixed, only movable locations are shown and changing one balances the other", () => {
  let g = actions();
  const p = g.players[0],
    from = system(g, p.home);
  const to = g.systems.find((s) => !s.revealed && canMove(g, 0, from, s));
  assert.ok(to);
  p.sparkly = { reserve: 3, [`ships:${from.id}`]: 2 };
  to.tokens = [0];
  g = applyCommand(g, 0, {
    type: "resolve",
    system: to.id,
    action: "move",
    sources: { [from.id]: 2 },
    reveal: true,
  });
  assert.equal(g.pending.kind, "orient");
  g = applyCommand(g, 0, { type: "orient", rotation: g.pending.rotations[0] });
  assert.equal(g.pending.kind, "move");
  g = applyCommand(g, 0, { type: "move", sources: { [from.id]: 2 } });
  assert.equal(g.pending.kind, "sparkly");
  assert.deepEqual(g.pending.bounds.reserve, { min: 3, max: 3 });
  const h = harness();
  try {
    h.app.setGame(g);
    assert.equal(h.root.querySelector(selector("reserve")), null);
    h.input(selector(`ships:${from.id}`), 0, "input");
    assert.equal(
      [...h.root.querySelectorAll("[data-sparkly-zone]")].reduce(
        (n, el) => n + Number(el.value),
        0,
      ),
      2,
    );
    h.click('[data-action="commit-sparkly"]');
    const after = h.app.getGame();
    assert.equal(after.players[0].sparkly.reserve, 3);
    assert.equal(after.players[0].sparkly[`ships:${from.id}`] ?? 0, 0);
    assertInvariants(after);
  } finally {
    h.close();
  }
});
test("linked edits retain independent transfer paths, protected blue rockets and fixed assignments", () => {
  const flow = {
    counts: { reserve: 10, credits: 0, "ships:a": 2, "settlements:p": 0 },
    blue: { reserve: 4, "ships:a": 1 },
    steps: [
      { out: { reserve: 2 }, into: { credits: 2 }, protected: [] },
      { out: { "ships:a": 1 }, into: { "settlements:p": 1 }, protected: [] },
    ],
  };
  const zones = Object.keys(flow.counts),
    bounds = Object.fromEntries(
      zones.map((z) => [
        z,
        {
          min: sparklyFlow(flow, undefined, z, false)[z] ?? 0,
          max: sparklyFlow(flow, undefined, z, true)[z] ?? 0,
        },
      ]),
    );
  const pending = { kind: "sparkly", owner: 0, flow, bounds, restore: {} };
  let draft = { reserve: 3, credits: 1, "ships:a": 1 };
  assert.ok(sparklyFlow(flow, draft));
  draft = adjustSparklyDraft(pending, draft, "settlements:p", 1);
  assert.equal(draft["settlements:p"], 1);
  assert.equal(draft["ships:a"] ?? 0, 0);
  assert.equal(draft.reserve, 3);
  assert.equal(draft.credits, 1);
  assert.equal(total(draft), 5);
  assert.ok(sparklyFlow(flow, draft));
  for (const z of zones)
    for (let n = -1; n <= 6; n++) {
      const next = adjustSparklyDraft(pending, draft, z, n);
      assert.equal(total(next), 5);
      assert.ok(sparklyFlow(flow, next));
      assert.equal(
        next[z] ?? 0,
        Math.max(bounds[z].min, Math.min(bounds[z].max, n)),
      );
    }
  const protectedFlow = {
    ...flow,
    steps: [flow.steps[0], { ...flow.steps[1], protected: ["ships:a"] }],
  };
  assert.equal(
    sparklyFlow(protectedFlow, { reserve: 3, credits: 1, "settlements:p": 1 }),
    null,
  );
});
test("older colour checkpoints without a trace link Reserve while keeping hidden fixed assignments", () => {
  const pending = {
    kind: "sparkly",
    owner: 0,
    bounds: {
      reserve: { min: 2, max: 4 },
      "ships:a": { min: 0, max: 2 },
      "tech:x": { min: 1, max: 1 },
    },
    restore: {},
  };
  const current = { reserve: 4, "tech:x": 1 };
  const next = adjustSparklyDraft(pending, current, "ships:a", 2);
  assert.deepEqual(next, { reserve: 2, "ships:a": 2, "tech:x": 1 });
  assert.equal(total(next), 5);
  assert.deepEqual(current, { reserve: 4, "tech:x": 1 });
  assert.deepEqual(adjustSparklyDraft(pending, next, "reserve", 4), {
    reserve: 4,
    "ships:a": 0,
    "tech:x": 1,
  });
  assert.equal(adjustSparklyDraft(pending, current, "tech:x", 0), current);
  assert.equal(adjustSparklyDraft(pending, current, "reserve", NaN), current);
});
