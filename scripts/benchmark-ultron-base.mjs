import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { availableParallelism } from "node:os";
import {
  Worker,
  isMainThread,
  parentPort,
  workerData,
} from "node:worker_threads";
import { performance } from "node:perf_hooks";
import { gzipSync, gunzipSync } from "node:zlib";
import {
  createGame,
  applyCommand,
  replayGame,
  assertInvariants,
} from "../work/compiled/engine.js";
import {
  computerDecisionOwner,
  computerObservation,
} from "../work/compiled/computer.js";
import { computerMove as current } from "../work/compiled/computer-expansion.js";
import { computerMove as previous } from "../work/ultron-base-before-4.2.0/computer-expansion.js";
import {
  ultronBaseCommand,
  ULTRON_BASE_POLICY,
  ULTRON_BASE_FORBIDDEN,
} from "../work/compiled/computer-ultron-base.js";
const arg = (name, fallback) =>
  process.argv
    .find((x) => x.startsWith(`--${name}=`))
    ?.split("=")
    .slice(1)
    .join("=") ?? fallback;
const suite = arg("suite", "development"),
  counts = arg("counts", "2,3,4,5,6,7").split(",").map(Number);
const repeats = Number(arg("games", suite === "validation" ? "12" : "4"));
const profiles = arg("profiles", "previous,restricted,tactical").split(",");
const tactical = { ...ULTRON_BASE_POLICY, ...JSON.parse(arg("weights", "{}")) };
const policies = { restricted: { ...tactical, planning: false }, tactical };
const sha = (x) => createHash("sha256").update(x).digest("hex");
const sources = [
  "engine",
  "card-labels",
  "computer",
  "computer-expansion",
  "computer-ultron",
  "computer-ultron-base",
  "computer-search",
  "computer-hard",
  "computer-opponents",
  "computer-response",
  "computer-territory",
  "computer-closing",
]
  .flatMap((n) => [`src/${n}.ts`, `work/compiled/${n}.js`])
  .concat([
    "scripts/benchmark-ultron-base.mjs",
    "work/compiled/cards-data.json",
  ]);
const hashes = Object.fromEntries(
  sources.map((f) => [f, sha(readFileSync(f))]),
);
const identity = sha(
  JSON.stringify({ suite, repeats, counts, profiles, policies, hashes }),
);
const output = isMainThread
  ? arg("out", `work/ultron-base-${suite}-${identity.slice(0, 10)}`)
  : workerData.output;
const cases = [];
for (const players of counts)
  for (let index = 0; index < repeats; index++) {
    const mode = index % 4 === 3 ? "simultaneous" : "normal",
      seat =
        suite === "validation"
          ? index % players
          : (index * 3 + Math.floor(index / players)) % players;
    const scenario = {
      players,
      index,
      seat,
      seed:
        ((suite === "validation" ? 93000017 : 710003) +
          players * 100003 +
          index * 1009) >>>
        0,
      mode,
    };
    for (const profile of profiles)
      cases.push({
        ...scenario,
        profile,
        id: `${players}-${index}-${profile}`,
      });
  }
function play(c) {
  const ids = Array.from({ length: c.players }, (_, i) => i);
  const hard = ids.filter(
    (i) => i !== c.seat && (c.index % 2 === 0 || i % 2 === 0),
  );
  let game = createGame(c.players, c.seed, [], {
    edition: "base",
    actionMode: c.mode,
    homeSystems: "normal",
    techPreset: "random",
    events: "full",
    scenario: "standard",
    computerPlayers: ids,
    harderComputerPlayers: hard,
    ultronComputerPlayers: [c.seat],
  });
  const times = [];
  let purchases = 0,
    attacks = 0,
    preferred = 0;
  for (let step = 0; game.phase !== "finished" && step < 4000; step++) {
    const owner = computerDecisionOwner(game);
    assert.notEqual(owner, null);
    let move;
    const started = performance.now();
    if (owner === c.seat && c.profile !== "previous") {
      if (
        game.pending?.kind === "eventChoice" &&
        game.pending.event === "event.multicultural-tension"
      )
        move = current(game, owner);
      else
        move = {
          owner,
          command: ultronBaseCommand(
            computerObservation(game, owner),
            policies[c.profile],
          ),
        };
    } else move = previous(game, owner);
    if (owner === c.seat) {
      times.push(performance.now() - started);
      if (move.command.type === "buy" && move.command.tech) {
        purchases++;
        preferred += ["tech.death-sun", "tech.soylent-green"].includes(
          move.command.tech,
        );
        if (c.profile !== "previous")
          assert.ok(!ULTRON_BASE_FORBIDDEN.includes(move.command.tech));
      }
      if (
        (move.command.type === "resolve" || move.command.type === "act") &&
        move.command.attack?.sacrifice
      )
        attacks++;
    }
    try {
      game = applyCommand(game, owner, move.command);
    } catch (e) {
      writeFileSync(
        `${output}/failure-${c.id}.json`,
        JSON.stringify({ scenario: c, move, game }, null, 2),
      );
      throw e;
    }
  }
  assert.equal(game.phase, "finished", c.id);
  assertInvariants(game);
  assert.deepEqual(replayGame(game), game);
  const own = game.scores.find((s) => s.player === c.seat),
    rivals = game.scores.filter((s) => s.player !== c.seat);
  return {
    scenario: c,
    identity,
    score: own.total,
    credits: own.credits,
    margin: own.total - Math.max(...rivals.map((s) => s.total)),
    winShare: game.winners.includes(c.seat) ? 1 / game.winners.length : 0,
    purchases,
    preferred,
    attacks,
    times,
    game,
  };
}
if (!isMainThread) {
  parentPort.on("message", (c) => {
    try {
      const record = play(c);
      writeFileSync(
        `${output}/${c.id}.json.gz`,
        gzipSync(JSON.stringify(record)),
      );
      parentPort.postMessage({
        id: c.id,
        profile: c.profile,
        score: record.score,
        margin: record.margin,
        winShare: record.winShare,
      });
    } catch (e) {
      parentPort.postMessage({ error: e.stack, id: c.id });
    }
  });
} else {
  mkdirSync(output, { recursive: true });
  const manifest = {
    identity,
    suite,
    policies,
    cases,
    hashes,
    method:
      "Paired common seeds and seats; current masked observation for the focal Ultron, pre-change HAL/Skynet opponents. Previous is the old unrestricted Ultron; restricted applies the same new Tech preferences/bans with the old round planner. Tactical adds the new round/combat/economy planning. Original 600 games are not rerun.",
  };
  if (existsSync(`${output}/manifest.json`))
    assert.equal(
      JSON.parse(readFileSync(`${output}/manifest.json`)).identity,
      identity,
    );
  writeFileSync(
    `${output}/manifest.json`,
    JSON.stringify(manifest, null, 2) + "\n",
  );
  const pending = cases.filter((c) => !existsSync(`${output}/${c.id}.json.gz`));
  let next = 0,
    done = cases.length - pending.length;
  console.log(
    JSON.stringify({ output, identity, total: cases.length, resumed: done }),
  );
  if (pending.length)
    await new Promise((resolve, reject) => {
      const workers = [];
      const stop = () => workers.forEach((w) => w.terminate());
      const assign = (w) => {
        if (next < pending.length) w.postMessage(pending[next++]);
        else if (done === cases.length) {
          stop();
          resolve();
        }
      };
      for (
        let i = 0;
        i < Math.min(2, availableParallelism(), pending.length);
        i++
      ) {
        const w = new Worker(new URL(import.meta.url), {
          workerData: { output },
          argv: process.argv.slice(2),
        });
        workers.push(w);
        w.on("error", (e) => {
          stop();
          reject(e);
        });
        w.on("message", (r) => {
          if (r.error) {
            stop();
            reject(Error(r.error));
            return;
          }
          done++;
          console.log(JSON.stringify({ done, total: cases.length, ...r }));
          assign(w);
        });
        assign(w);
      }
    });
  const records = cases.map((c) =>
    JSON.parse(gunzipSync(readFileSync(`${output}/${c.id}.json.gz`))),
  );
  const rows = [];
  for (const players of counts)
    for (const profile of profiles) {
      const rs = records.filter(
          (r) =>
            r.scenario.players === players && r.scenario.profile === profile,
        ),
        mean = (k) => rs.reduce((n, r) => n + r[k], 0) / rs.length;
      const times = rs.flatMap((r) => r.times).sort((a, b) => a - b);
      rows.push({
        players,
        profile,
        games: rs.length,
        winRate: mean("winShare"),
        meanScore: mean("score"),
        meanMargin: mean("margin"),
        meanCredits: mean("credits"),
        preferredPurchases: mean("preferred"),
        attacks: mean("attacks"),
        p95DecisionMs: times[Math.floor(times.length * 0.95)],
        maxDecisionMs: times.at(-1),
      });
    }
  assert.deepEqual(
    Object.fromEntries(sources.map((f) => [f, sha(readFileSync(f))])),
    hashes,
    "Source changed during the comparison.",
  );
  writeFileSync(
    `${output}/summary.json`,
    JSON.stringify({ ...manifest, rows }, null, 2) + "\n",
  );
  console.log(JSON.stringify({ complete: true, output, rows }));
}
