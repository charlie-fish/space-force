import test from "node:test";
import assert from "node:assert/strict";
import oldReview from "./fixtures/v1.3-review-checkpoint.json" with { type: "json" };
import newMigration from "./fixtures/v1.3-two-system-migration-checkpoint.json" with { type: "json" };
import { restoreGame } from "../work/compiled/persistence.js";
import { applyCommand, replayGame } from "./helpers.mjs";
import { simultaneousOwners } from "../work/compiled/simultaneous.js";

test("a genuine v1.3 review checkpoint resumes directly without changing committed choices, components or history", () => {
  assert.equal(oldReview.engine, "1.3.0");
  assert.equal(oldReview.simultaneous.stage, "review");
  assert.equal(oldReview.simultaneous.ordered, true);
  const original = JSON.stringify(oldReview),
    restored = restoreGame(oldReview);
  assert.equal(JSON.stringify(oldReview), original);
  assert.equal(restored.engine, "1.4.0");
  assert.equal(restored.simultaneousFlowFrom, oldReview.revision);
  assert.equal(restored.simultaneous.stage, "resolve");
  assert.equal(restored.simultaneous.ordered, false);
  assert.deepEqual(restored.simultaneous.dependencies, []);
  for (const key of ["players", "systems", "commands", "log"])
    assert.deepEqual(restored[key], oldReview[key], key);
  assert.deepEqual(simultaneousOwners(restored), [1, 2]);
  assert.deepEqual(replayGame(restored), restored);
  assert.deepEqual(restoreGame(restored), restored);
  let g = restored;
  for (const owner of [2, 1, 0])
    g = applyCommand(g, owner, {
      type: "resolve",
      ...g.simultaneous.choices[owner],
      invest: true,
    });
  assert.equal(g.simultaneous.wave, 2);
  assert.deepEqual(replayGame(g), g);
});

test("upgrading v1.3 two-system Migration never reinterprets it as a historical single-system action", () => {
  assert.equal(newMigration.engine, "1.3.0");
  assert.equal(newMigration.commands.at(-1).command.systems.length, 2);
  const restored = restoreGame(newMigration);
  assert.deepEqual(restored, { ...newMigration, engine: "1.4.0" });
  assert.equal(restored.migrationRulesFrom, undefined);
  assert.deepEqual(replayGame(restored), restored);
});
