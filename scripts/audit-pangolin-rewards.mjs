import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import assert from "node:assert/strict";
import { Worker, isMainThread, parentPort } from "node:worker_threads";
import { applyCommand } from "../work/compiled/engine.js";
import { actionView } from "../work/compiled/simultaneous.js";
import { createStudyGame, digest } from "./lib/tribe-study.mjs";
function audit(r) {
  const p = r.final.players.find((p) => p.tribe.animal === "pangolins").id,
    rewards = [];
  let g = createStudyGame(r.c),
    scope = null;
  for (const m of r.commands) {
    const view = actionView(g, m.actor),
      c = m.command;
    if (
      m.actor === p &&
      view.pending?.kind === "animal" &&
      view.pending.animal === "pangolins" &&
      view.pending.stage === "reward" &&
      c.type === "animal" &&
      !c.skip &&
      c.planet
    ) {
      assert.equal(scope, null);
      scope = {
        revision: g.revision + 1,
        depth: g.expansion.returns.length,
        placed: 0,
        placement_logs: [],
      };
    }
    const next = applyCommand(
      {
        ...g,
        commands: new Array(g.revision).fill(null),
        log: [],
        decisions: [],
      },
      m.actor,
      c,
    );
    if (scope) {
      for (const l of next.log)
        if (l.player === p) {
          const match = l.text.match(/^Placed (\d+) Settlement/);
          if (match) {
            scope.placed += Number(match[1]);
            scope.placement_logs.push(l.text);
          }
        }
      // An Explore acknowledgement can hold the placement continuation after
      // the return stack has already popped. Count the actual placement log.
      if (scope.placement_logs.length) {
        rewards.push(scope);
        scope = null;
      }
    }
    g = next;
  }
  assert.equal(scope, null);
  assert.equal(digest(g), r.result.digest);
  return { game: r.c.id, players: r.c.count, player: p, rewards };
}
if (!isMainThread) {
  parentPort.on("message", (r) => {
    try {
      parentPort.postMessage({ result: audit(r) });
    } catch (e) {
      parentPort.postMessage({ error: e.stack, id: r.c.id });
    }
  });
} else {
  const games = gunzipSync(
    readFileSync("catalog/expansion/ultron-2/games.jsonl.gz"),
  )
    .toString("utf8")
    .trim()
    .split("\n")
    .map((l) => JSON.parse(l))
    .filter((r) => r.final.players.some((p) => p.tribe.animal === "pangolins"));
  const queue = [...games],
    results = [];
  await Promise.all(
    Array.from(
      { length: 2 },
      () =>
        new Promise((done, reject) => {
          const worker = new Worker(new URL(import.meta.url));
          const next = () => {
            const r = queue.shift();
            if (r) worker.postMessage(r);
            else worker.terminate().then(done, reject);
          };
          worker.on("message", (m) => {
            if (m.error) {
              worker.terminate();
              reject(Error(m.id + "\n" + m.error));
              return;
            }
            results.push(m.result);
            next();
          });
          worker.on("error", reject);
          next();
        }),
    ),
  );
  const counts = {};
  for (const r of results)
    for (const reward of r.rewards)
      counts[reward.placed] = (counts[reward.placed] ?? 0) + 1;
  assert.equal(results.length, 456);
  writeFileSync(
    "work/animal-power-usage/pangolin-audit.json",
    JSON.stringify({ counts, results }, null, 2) + "\n",
  );
  console.log(
    JSON.stringify({
      games: results.length,
      placements_per_accepted_reward: counts,
    }),
  );
}
