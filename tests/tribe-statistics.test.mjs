import test from "node:test";
import assert from "node:assert/strict";
import { summarizePlayers, csv } from "../scripts/lib/tribe-statistics.mjs";

test("balance report distinguishes sole wins, shared victories and fractional win shares", () => {
  const rows = [
    { win: true, winShare: 1, score: 30, objectiveMet: true, mode: "normal" },
    {
      win: true,
      winShare: 0.5,
      score: 25,
      objectiveMet: false,
      mode: "simultaneous",
    },
    { win: false, winShare: 0, score: 20, objectiveMet: true, mode: "normal" },
    {
      win: false,
      winShare: 0,
      score: 21,
      objectiveMet: false,
      mode: "simultaneous",
    },
  ];
  const r = summarizePlayers(rows, 4);
  assert.equal(r.win_rate_pct, 50);
  assert.equal(r.win_share_pct, 37.5);
  assert.equal(r.sole_wins, 1);
  assert.equal(r.shared_wins, 1);
  assert.equal(r.equal_win_share_pct, 25);
  assert.equal(r.objective_completion_pct, 50);
  assert.equal(r.median_score, 23);
  assert.equal(r.mean_score, 24);
  assert.ok(r.win_wilson95_low_pct < 50 && r.win_wilson95_high_pct > 50);
  assert.equal(r.normal_appearances, 2);
  assert.equal(r.simultaneous_appearances, 2);
});

test("zero victories still have uncertainty; missing observations never become zero-percent wins", () => {
  const r = summarizePlayers(
    [{ win: false, winShare: 0, score: 20, mode: "normal" }],
    7,
  );
  assert.equal(r.win_rate_pct, 0);
  assert.ok(r.win_wilson95_high_pct > 70);
  assert.equal(summarizePlayers([], 2).win_rate_pct, null);
  assert.equal(
    csv([{ name: 'A, "B"', value: 1 / 3 }]),
    '"name","value"\r\n"A, ""B""","0.333333"\r\n',
  );
});
