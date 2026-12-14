import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import { summarizePlayers } from "./lib/tribe-statistics.mjs";
const args = process.argv.slice(2),
  option = (name, fallback) =>
    args.includes(name) ? args[args.indexOf(name) + 1] : fallback;
const manifest = option(
    "--manifest",
    "catalog/expansion/ultron-2-strength-manifest.json.gz",
  ),
  input = resolve(option("--records", "work/tribe-strength")),
  output = resolve(option("--output", "work/ultron2/strength-report"));
const raw = readFileSync(manifest),
  spec = JSON.parse(
    manifest.endsWith(".gz") ? gunzipSync(raw) : raw.toString("utf8"),
  );
mkdirSync(output, { recursive: true });
const records = spec.cases.map((c) => {
  const r = JSON.parse(
    gunzipSync(readFileSync(join(input, `${c.id}.json.gz`))),
  );
  assert.deepEqual(r.c, c);
  assert.deepEqual(r.sourceHashes, spec.sourceHashes);
  assert.equal(r.final.phase, "finished");
  return r;
});
const challengers = records.filter((r) => r.c.challenger !== null),
  rows = [];
for (const r of challengers) {
  const old = records.find(
    (old) =>
      old.c.challenger === null &&
      old.c.count === r.c.count &&
      old.c.board === r.c.board,
  );
  assert.ok(old, "Missing all-old counterfactual");
  assert.equal(old.c.seed, r.c.seed);
  assert.deepEqual(old.c.deal, r.c.deal);
  const seat = r.c.challenger,
    p = r.result.players[seat],
    previous = old.result.players[seat];
  rows.push({
    players: r.c.count,
    id: r.c.id,
    board: r.c.board,
    mode: r.c.actionMode,
    seat,
    objective: p.objective,
    animal: p.animal,
    new: p,
    old: previous,
    score_delta: p.score - previous.score,
  });
}
const summarize = (rs) => {
  const n = rs.length,
    newer = summarizePlayers(
      rs.map((r) => ({ ...r.new, mode: r.mode })),
      rs[0]?.players ?? 2,
    ),
    older = summarizePlayers(
      rs.map((r) => ({ ...r.old, mode: r.mode })),
      rs[0]?.players ?? 2,
    );
  return {
    games: n,
    new_wins: rs.filter((r) => r.new.win).length,
    old_wins: rs.filter((r) => r.old.win).length,
    new_win_share: rs.reduce((n, r) => n + r.new.winShare, 0),
    old_win_share: rs.reduce((n, r) => n + r.old.winShare, 0),
    new_win_share_pct: newer.win_share_pct,
    old_win_share_pct: older.win_share_pct,
    new_win_rate_pct: newer.win_rate_pct,
    old_win_rate_pct: older.win_rate_pct,
    new_objective_pct: newer.objective_completion_pct,
    old_objective_pct: older.objective_completion_pct,
    mean_score_delta: rs.reduce((n, r) => n + r.score_delta, 0) / n,
    improved_scores: rs.filter((r) => r.score_delta > 0).length,
    equal_scores: rs.filter((r) => r.score_delta === 0).length,
    worse_scores: rs.filter((r) => r.score_delta < 0).length,
  };
};
const byCount = [2, 3, 4, 5, 6, 7].map((players) => ({
  players,
  ...summarize(rows.filter((r) => r.players === players)),
}));
const summary = {
  strategy: "ultron-2",
  baseline: "frozen ultron-1 plus identical public input guards",
  description:
    "One revised Ultron is rotated through every seat against the previous version, with an all-previous-version counterfactual on each identical setup. Six independent boards per player count cover every Animal Power; half use normal turns and half simultaneous turns. Both versions receive the same public-input corrections for Chameleon production, Flexibility choice order and Patrol after ordinary-Ship limits.",
  sourceHashes: spec.sourceHashes,
  total_games: records.length,
  challenger_games: rows.length,
  counterfactual_games: records.length - rows.length,
  overall: summarize(rows),
  byCount,
  limitations: [
    "Small controlled comparison; observed changes are descriptive, not proof of a universal improvement.",
    "The all-old counterfactual is reused for each rotated seat on its board; observations are dependent.",
    "Animal and Objective margins are balanced or near-balanced in this comparison, but it is separate from the all-144-Tribes balance campaign.",
  ],
  pairs: rows,
};
writeFileSync(
  join(output, "strength-comparison.json"),
  JSON.stringify(summary, null, 2) + "\n",
);
writeFileSync(
  join(output, "strength-games.jsonl.gz"),
  gzipSync(records.map((r) => JSON.stringify(r)).join("\n") + "\n", {
    level: 9,
  }),
);
writeFileSync(
  join(output, "strength-manifest.json.gz"),
  gzipSync(raw.toString().startsWith("{") ? raw : gunzipSync(raw), {
    level: 9,
  }),
);
console.log(
  JSON.stringify({ games: records.length, overall: summary.overall, byCount }),
);
