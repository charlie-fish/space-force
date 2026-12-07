import test from "node:test";
import assert from "node:assert/strict";
import checkpoint from "./fixtures/v1.2.1-migration-checkpoint.json" with { type: "json" };
import { restoreGame } from "../work/compiled/persistence.js";
import { replayGame } from "./helpers.mjs";

test("the genuine v1.2.1 single-system Migration retains its committed board and exact replay", () => {
  assert.equal(checkpoint.engine, "1.2.1");
  assert.equal(checkpoint.commands.at(-1).command.type, "eventChoice");
  assert.equal(checkpoint.commands.at(-1).command.systems, undefined);
  const restored = restoreGame(structuredClone(checkpoint));
  assert.deepEqual(restored, {
    ...checkpoint,
    engine: "1.3.0",
    migrationRulesFrom: checkpoint.revision,
  });
  assert.deepEqual(replayGame(restored), restored);
  assert.deepEqual(restoreGame(JSON.parse(JSON.stringify(restored))), restored);
});
