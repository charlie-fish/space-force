import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import {
  assertInvariants,
  replayGame,
  system,
} from "./helpers.mjs";
import { harness } from "./ui-harness.mjs";
import { planned, choose } from "./sim-helpers.mjs";

const checkpoint = () => JSON.parse(gunzipSync(readFileSync(
  "tests/fixtures/newts-simultaneous-4.4.1.json.gz",
)));
const boardSystem = (id) => `#game-panel .system[data-system="${id}"]`;

function invest(h, value) {
  const control = h.root.querySelector('[data-check="invest"]');
  assert.ok(control);
  control.checked = value;
  control.dispatchEvent(new h.window.Event("change", { bubbles: true }));
}
function commit(h) {
  h.click('[data-action="commit-action"]');
  if (h.root.querySelector('[data-action="confirm-command"]'))
    h.click('[data-action="confirm-command"]');
}
async function newtTurn(h) {
  const saved = checkpoint();
  // Let the last real computer action hand control to the human Newts.
  h.app.setGame(replayGame({ ...saved, commands: saved.commands.slice(0, -1) }));
  for (let i = 0; i < 300 && h.app.getGame().turn !== 0; i++)
    await new Promise((resolve) => setTimeout(resolve, 10));
  const g = h.app.getGame();
  assert.equal(g.turn, 0);
  assert.equal(g.pending, null);
  assert.equal(g.simultaneous.stage, "resolve");
  assert.deepEqual(g.players[0].tribe, {
    objective: "diverse", animal: "newts", tokens: 0, actions: [],
  });
  assert.equal(g.players[0].reserve, 34);
  assert.match(h.root.querySelector("#system-status").textContent, /in this attack slot/);
  return g;
}
function assertCommitted(before, after, invested) {
  const source = before.simultaneous.choices[0].system;
  assert.equal(after.revision, before.revision + 1);
  assert.equal(after.simultaneous.wave, before.simultaneous.wave + 1);
  assert.equal(after.players[0].reserve, before.players[0].reserve - Number(invested));
  assert.equal(after.players[0].investedActions.includes("attack"), invested);
  assert.equal(after.players[0].tribe.tokens, 0);
  assert.equal(system(after, source).revealed, false);
  const command = after.commands.at(-1).command;
  assert.equal(command.type, "resolve");
  assert.equal(command.action, "attack");
  assert.equal(command.slot, "attack");
  assert.equal(command.system, source);
  assert.equal(command.power, undefined);
  assertInvariants(after);
  assert.deepEqual(replayGame(after), after);
}

for (const invested of [true, false])
  test(`seven-player Diverse Newts can commit ${invested ? "an Investment" : "an empty ATTACK"} after inspecting another hex`, async () => {
    const h = harness();
    try {
      const before = await newtTurn(h);
      h.click(boardSystem(before.players[1].home));
      invest(h, invested);
      assert.equal(h.root.querySelector('[data-power="system"]').value, "");
      commit(h);
      assertCommitted(before, h.app.getGame(), invested);
    } finally { h.close(); }
  });

test("resuming a saved Newt ATTACK restores its committed slot and can continue the same game", () => {
  const saved = checkpoint(),
    data = new Map([["space-force.expansion.v3:space-force.local-family.v1", JSON.stringify(saved)]]),
    storage = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) },
    h = harness(storage);
  try {
    h.input('[data-setting="edition"]', "expansion");
    h.click('[data-action="resume"]');
    assert.deepEqual(h.app.getGame(), saved);
    commit(h);
    assertCommitted(saved, h.app.getGame(), true);
  } finally { h.close(); }
});

test("mounting an existing simultaneous game restores the locked action without requiring a stack click", () => {
  const saved = checkpoint(), h = harness(undefined, { initialGame: saved });
  try {
    commit(h);
    assertCommitted(saved, h.app.getGame(), true);
  } finally { h.close(); }
});

test("an enabled Newt redirect keeps its locked source and pays only once for the board-selected destination", async () => {
  const h = harness();
  try {
    const before = await newtTurn(h),
      source = before.simultaneous.choices[0].system,
      target = before.players[1].home;
    h.input('[data-power="system"]', before.players[0].home);
    h.click(boardSystem(target));
    assert.equal(h.root.querySelector('[data-power="system"]').value, target);
    commit(h);
    const after = h.app.getGame(), command = after.commands.at(-1).command;
    assert.equal(after.revision, before.revision + 1);
    assert.equal(command.system, source);
    assert.equal(command.action, "attack");
    assert.deepEqual(command.power, { system: target });
    assert.equal(after.players[0].tribe.tokens, 1);
    assert.equal(after.players[0].reserve, before.players[0].reserve - 1);
    assert.equal(after.players[0].investedActions.includes("attack"), false);
    assert.equal(system(after, source).revealed, false);
    assertInvariants(after);
    assert.deepEqual(replayGame(after), after);
  } finally { h.close(); }
});

test("inspecting the board preserves a local simultaneous PRODUCE allocation and commits it in the locked system", () => {
  const g = choose(planned(2), ["produce"]), h = harness();
  try {
    h.app.setGame(g);
    const owner = g.turn, source = g.simultaneous.choices[owner].system;
    h.input('[data-number="produce-credits"]', 1);
    h.click(boardSystem(g.players[1].home));
    assert.equal(h.root.querySelector('[data-number="produce-credits"]').value, "1");
    commit(h);
    const after = h.app.getGame();
    assert.equal(after.revision, g.revision + 1);
    assert.equal(after.commands.at(-1).command.system, source);
    assert.equal(after.players[owner].credits, g.players[owner].credits + 1);
    assertInvariants(after);
    assert.deepEqual(replayGame(after), after);
  } finally { h.close(); }
});
