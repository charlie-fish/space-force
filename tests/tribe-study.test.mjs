import test from "node:test";
import assert from "node:assert/strict";
import {
  TRIBES,
  scheduleBlock,
  createStudyGame,
  studyStep,
  studyMove,
  replayStudy,
  digest,
  shardCases,
} from "../scripts/lib/tribe-study.mjs";
import { applyCommand } from "../work/compiled/engine.js";

test("each study block deals every Tribe exactly once in every seat without repeating either deck card in a game", () => {
  for (let n = 2; n <= 7; n++) {
    const block = scheduleBlock(n, 0, 729217 + n, "normal");
    assert.equal(block.length, 144);
    assert.deepEqual(scheduleBlock(n, 0, 729217 + n, "normal"), block);
    for (const c of block) {
      assert.equal(new Set(c.deal.map((t) => t.objective)).size, n);
      assert.equal(new Set(c.deal.map((t) => t.animal)).size, n);
    }
    for (let seat = 0; seat < n; seat++)
      assert.equal(
        new Set(block.map((c) => JSON.stringify(c.deal[seat]))).size,
        TRIBES.length,
      );
  }
});

test("distributed shards cover every predeclared case exactly once", () => {
  const cases = Array.from({ length: 1440 }, (_, id) => ({ id }));
  const shards = Array.from({ length: 12 }, (_, i) =>
    shardCases(cases, `${i}/12`),
  );
  assert.ok(shards.every((s) => s.length === 120));
  assert.deepEqual(
    shards.flat().sort((a, b) => a.id - b.id),
    cases,
  );
  assert.throws(() => shardCases(cases, "12/12"));
  assert.throws(() => shardCases(cases, "-1/12"));
  assert.throws(() => shardCases(cases, "0/0"));
});

for (const mode of ["normal", "simultaneous"])
  test(`study history optimization exactly matches the authoritative engine through a complete ${mode} game`, () => {
    const c = scheduleBlock(2, 0, 44329, mode)[13];
    let g = createStudyGame(c);
    while (g.phase !== "finished") {
      const m = studyMove(g);
      const slow = applyCommand(g, m.owner, m.command),
        fast = studyStep(g, m.owner, m.command);
      assert.deepEqual(fast, slow);
      g = fast;
    }
    const record = { c, commands: g.commands, result: { digest: digest(g) } };
    assert.deepEqual(replayStudy(record), g);
  });
