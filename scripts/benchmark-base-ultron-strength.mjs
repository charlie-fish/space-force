import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { availableParallelism } from "node:os";
import { resolve } from "node:path";
import { performance } from "node:perf_hooks";
import {
  Worker,
  isMainThread,
  parentPort,
  workerData,
} from "node:worker_threads";
import { gzipSync, gunzipSync } from "node:zlib";
import {
  createGame,
  applyCommand,
  replayGame,
  assertInvariants,
} from "../work/compiled/engine.js";
import {
  computerMove,
  computerStrategy,
} from "../work/compiled/computer-expansion.js";
import {
  computerMove as previousMove,
  computerStrategy as previousStrategy,
} from "../work/ultron-base-before-4.3.1/computer-expansion.js";
import {
  computerDecisionOwner,
  computerObservation,
} from "../work/compiled/computer.js";
import {
  ultronBaseCommand,
  strengthenPublishedBaseMove,
  ULTRON_BASE_POLICY,
  ULTRON_BASE_FORBIDDEN,
} from "../work/compiled/computer-ultron-base.js";
import { computerName } from "../work/compiled/computer-labels.js";
import {
  RELEASE_VERSION,
  ENGINE_VERSION,
  GAME_CONTENT,
} from "../work/compiled/version.js";

const arg = (name, fallback) =>
  process.argv
    .find((x) => x.startsWith(`--${name}=`))
    ?.slice(name.length + 3) ?? fallback;
const suite = arg("suite", "development");
const repeats = Number(arg("games", suite === "development" ? "6" : "60"));
const profiles = arg("profiles", "previous,candidate").split(",");
const counts = arg("counts", "2,3,4,5,6,7").split(",").map(Number);
const modes = arg("modes", "normal").split(",");
const seedBase = Number(
  arg("seed", suite === "development" ? "171600031" : "271600063"),
);
const policies = JSON.parse(arg("policies", "{}"));
const pairedReplay =
  profiles.length === 2 &&
  profiles.includes("previous") &&
  profiles.includes("candidate") &&
  Object.keys(policies).length === 0;
if (pairedReplay) {
  let frozen = readFileSync("src/computer-ultron-base.ts", "utf8").split(
    "\n// Guarded public-information endgame challenger.",
  )[0];
  frozen = frozen
    .replace(
      'ULTRON_BASE_VERSION = "ultron-base-3"',
      'ULTRON_BASE_VERSION = "ultron-base-2"',
    )
    .replace(
      "function previousBasePolicy(",
      "export function ultronBaseCommand(",
    );
  assert.equal(
    createHash("sha256").update(frozen).digest("hex"),
    readFileSync(
      "tests/fixtures/base-ultron-4.3.1-policy.sha256",
      "utf8",
    ).trim(),
  );
  for (const [file, hash] of Object.entries(
    JSON.parse(
      readFileSync("tests/fixtures/base-ultron-4.3.1-unchanged.json", "utf8"),
    ),
  ))
    assert.equal(
      createHash("sha256").update(readFileSync(file)).digest("hex"),
      hash,
      file,
    );
}
const types = ["easier", "harder", "ultron"];
const labels = { easier: "HAL", harder: "Skynet", ultron: "Ultron" };
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const sourceFiles = [
  "engine",
  "events",
  "types",
  "content",
  "migration",
  "persistence",
  "simultaneous",
  "version",
  "geometry",
  "expansion-engine",
  "tribes",
  "sparkly",
  "rocket-trace",
  "computer",
  "computer-expansion",
  "computer-ultron",
  "computer-ultron-base",
  "computer-ultron-endgame",
  "computer-search",
  "computer-hard",
  "computer-opponents",
  "computer-response",
  "computer-closing",
  "computer-territory",
  "computer-labels",
  "card-labels",
];
const fingerprints = Object.fromEntries(
  sourceFiles
    .flatMap((name) => [`src/${name}.ts`, `work/compiled/${name}.js`])
    .concat(
      [
        "src/cards-data.json",
        "src/art-data.json",
        "work/ultron-base-before-4.3.1/BASELINE.json",
        "scripts/benchmark-base-ultron-strength.mjs",
      ],
      sourceFiles
        .filter((n) => n !== "computer-ultron-endgame")
        .map((n) => `work/ultron-base-before-4.3.1/${n}.js`),
    )
    .map((file) => [file, sha(readFileSync(file))]),
);
const identity = sha(
  JSON.stringify({
    fingerprints,
    suite,
    repeats,
    profiles,
    counts,
    modes,
    seedBase,
    policies,
  }),
);

export function studyCases(games = repeats) {
  const cases = [];
  for (const players of counts) {
    for (let index = 0; index < games; index++) {
      const mix = Array.from(
        { length: players },
        (_, seat) => types[(seat + (index % 3)) % 3],
      );
      const rotation = Math.floor(index / 3) % players;
      const controllers = [...mix.slice(rotation), ...mix.slice(0, rotation)];
      for (const profile of profiles)
        cases.push({
          id: `${players}-${String(index + 1).padStart(3, "0")}-${profile}`,
          players,
          index,
          profile,
          mode: modes[index % modes.length],
          seed: (seedBase + players * 100003 + index * 1009) >>> 0,
          controllers,
        });
    }
  }
  return cases;
}

function play(scenario, control) {
  const counts = { easier: 0, harder: 0, ultron: 0 };
  const names = scenario.controllers.map((type) =>
    computerName(type, ++counts[type]),
  );
  const ids = scenario.controllers.map((_, id) => id);
  const config = {
    edition: "base",
    actionMode: scenario.mode,
    homeSystems: "normal",
    techPreset: "random",
    events: "full",
    scenario: "standard",
    computerPlayers: ids,
    harderComputerPlayers: ids.filter(
      (id) => scenario.controllers[id] === "harder",
    ),
    ultronComputerPlayers: ids.filter(
      (id) => scenario.controllers[id] === "ultron",
    ),
  };
  let game = createGame(scenario.players, scenario.seed, names, config);
  const started = performance.now();
  const strategy =
    scenario.profile === "previous" ? previousStrategy : computerStrategy;
  const decide = scenario.profile === "previous" ? previousMove : computerMove;
  const strategies = ids.map((id) => strategy(game, id));
  const timings = [],
    guardTimings = [];
  let diverged = false;
  const purchases = [],
    attacks = [];
  for (let i = 0; game.phase !== "finished" && i < 4000; i++) {
    const tick = performance.now();
    let move,
      reusedMs = 0;
    if (control && !diverged) {
      const recorded = control.game.commands[i];
      assert.ok(recorded, "Frozen prefix must exist");
      const owner = computerDecisionOwner(game);
      assert.equal(owner, recorded.actor);
      const original = JSON.parse(JSON.stringify(recorded.command));
      let command = original;
      if (scenario.controllers[owner] === "ultron") {
        const view = computerObservation(game, owner),
          start = performance.now();
        command = strengthenPublishedBaseMove(view, original);
        guardTimings.push([
          owner,
          performance.now() - start,
          game.phase,
          game.round,
        ]);
      }
      move = { owner, command };
      reusedMs = control.timings[i][1];
      diverged = JSON.stringify(command) !== JSON.stringify(original);
    } else {
      const owner = computerDecisionOwner(game);
      move =
        policies[scenario.profile] &&
        owner !== null &&
        scenario.controllers[owner] === "ultron" &&
        !(
          game.pending?.kind === "eventChoice" &&
          game.pending.event === "event.multicultural-tension"
        )
          ? {
              owner,
              command: ultronBaseCommand(computerObservation(game, owner), {
                ...ULTRON_BASE_POLICY,
                ...policies[scenario.profile],
              }),
            }
          : decide(game);
    }
    if (move) {
      timings.push([move.owner, performance.now() - tick + reusedMs]);
      if (
        scenario.controllers[move.owner] === "ultron" &&
        (move.command.type === "buy" || move.command.type === "eventChoice") &&
        move.command.tech
      ) {
        assert.ok(!ULTRON_BASE_FORBIDDEN.includes(move.command.tech));
        if (
          ["tech.death-sun", "tech.soylent-green"].includes(move.command.tech)
        )
          assert.ok(
            !game.players[move.owner].techs.some(
              (t) =>
                t !== move.command.tech &&
                ["tech.death-sun", "tech.soylent-green"].includes(t),
            ),
          );
        purchases.push([move.owner, move.command.tech]);
      }
      if (move?.command.attack?.sacrifice)
        attacks.push([move.owner, move.command.attack.sacrifice]);
    }
    assert.ok(
      move,
      `No computer decision: ${scenario.id}/${game.phase}/${game.pending?.kind}`,
    );
    try {
      game = applyCommand(game, move.owner, move.command);
    } catch (cause) {
      writeFileSync(
        resolve(workerData.output, `failure-${scenario.id}.json`),
        JSON.stringify({ scenario, move, game }, null, 2),
      );
      throw cause;
    }
  }
  assert.equal(game.phase, "finished", `Unfinished game ${scenario.id}`);
  assertInvariants(game);
  assert.deepEqual(replayGame(game), game);
  return {
    scenario,
    identity,
    strategies,
    timingMode: control
      ? "Identical-prefix baseline timings are reused plus measured guard overhead; after divergence decisions are measured directly"
      : "Direct decision measurements",
    pairedReplay: Boolean(control),
    guardTimings,
    timings,
    purchases,
    attacks,
    elapsedMs: performance.now() - started,
    game,
  };
}

function summary(records) {
  const rows = [];
  for (const players of counts) {
    for (const profile of profiles) {
      const games = records.filter(
        (r) => r.scenario.players === players && r.scenario.profile === profile,
      );
      for (const type of types) {
        const seats = games.flatMap((r) =>
          r.game.scores
            .filter((s) => r.scenario.controllers[s.player] === type)
            .map((s) => ({
              ...s,
              share: r.game.winners.includes(s.player)
                ? 1 / r.game.winners.length
                : 0,
            })),
        );
        const wins = seats.reduce((n, s) => n + s.share, 0);
        const scores = seats.map((s) => s.total).sort((a, b) => a - b);
        rows.push({
          players,
          profile,
          computer: labels[type],
          games: games.length,
          seats: seats.length,
          winShare: wins,
          winRate: seats.length ? wins / seats.length : 0,
          expectedWinRate: 1 / players,
          meanScore: scores.reduce((a, b) => a + b, 0) / scores.length,
          medianScore:
            (scores[Math.floor((scores.length - 1) / 2)] +
              scores[Math.floor(scores.length / 2)]) /
            2,
          minimumScore: scores[0],
          maximumScore: scores.at(-1),
          meanCredits: seats.reduce((n, s) => n + s.credits, 0) / seats.length,
        });
      }
    }
  }
  return rows;
}

if (!isMainThread) {
  parentPort.on("message", (scenario) => {
    try {
      if (pairedReplay) {
        const { missingCount, ...cleanScenario } = scenario;
        const prior = {
          ...cleanScenario,
          profile: "previous",
          id: scenario.id.replace(/-candidate$/, "-previous"),
        };
        const candidate = {
          ...prior,
          profile: "candidate",
          id: prior.id.replace(/-previous$/, "-candidate"),
        };
        let control;
        if (existsSync(resolve(workerData.output, `${prior.id}.json.gz`)))
          control = JSON.parse(
            gunzipSync(
              readFileSync(resolve(workerData.output, `${prior.id}.json.gz`)),
            ),
          );
        else {
          control = play(prior);
          writeFileSync(
            resolve(workerData.output, `${prior.id}.json.gz`),
            gzipSync(JSON.stringify(control), { level: 6 }),
          );
        }
        if (
          !existsSync(resolve(workerData.output, `${candidate.id}.json.gz`))
        ) {
          const record = play(candidate, control);
          writeFileSync(
            resolve(workerData.output, `${candidate.id}.json.gz`),
            gzipSync(JSON.stringify(record), { level: 6 }),
          );
        }
        parentPort.postMessage({
          id: prior.id.replace(/-previous$/, "-pair"),
          count: missingCount ?? 2,
        });
      } else {
        const record = play(scenario);
        writeFileSync(
          resolve(workerData.output, `${scenario.id}.json.gz`),
          gzipSync(JSON.stringify(record), { level: 6 }),
        );
        parentPort.postMessage({
          id: scenario.id,
          elapsedMs: record.elapsedMs,
          count: 1,
        });
      }
    } catch (error) {
      parentPort.postMessage({
        id: scenario.id,
        error: error.stack ?? String(error),
      });
    }
  });
} else {
  const cases = studyCases();
  const output = resolve(
    arg("out", `work/base-ultron-strength-${suite}-${identity.slice(0, 10)}`),
  );
  mkdirSync(output, { recursive: true });
  const manifest = {
    pairedReplay,
    suite,
    repeats,
    seedBase,
    profiles,
    policies,
    application: RELEASE_VERSION,
    engine: ENGINE_VERSION,
    content: GAME_CONTENT,
    baseCommit: execFileSync("git", ["rev-parse", "HEAD"], {
      encoding: "utf8",
    }).trim(),
    identity,
    fingerprints,
    cases,
    settings: {
      actionMode: "normal",
      homeSystems: "normal",
      techPreset: "random",
      events: "full",
      edition: "base",
    },
    method:
      "Paired games use the same seeds, controllers and seats. Previous is published v4.3.1; candidate changes only Base Ultron. HAL/Skynet are frozen. Balanced controller populations and rotated seats; two-player games rotate all three pairings. Ties split one win equally; win rates use seat appearances. Every game uses the normal engine, finishes, passes invariants and exactly replays. All AI input is masked. The candidate reuses the byte-frozen published policy prefix by replaying control commands until the optional public-state challenger changes a move, then runs actual current decisions. Shared rules, adapters and other policies are fingerprinted; baseline Core bytes are verified. Reused decision timing samples are labelled and are not independent speed measurements. Development seeds are separate from final validation seeds.",
  };
  const manifestFile = resolve(output, "manifest.json");
  if (existsSync(manifestFile))
    assert.equal(
      JSON.parse(readFileSync(manifestFile)).identity,
      identity,
      "Source changed; retain the old study and choose a new output path.",
    );
  writeFileSync(manifestFile, JSON.stringify(manifest, null, 2) + "\n");
  writeFileSync(
    resolve(output, "sources.json.gz"),
    gzipSync(
      JSON.stringify(
        Object.fromEntries(
          Object.keys(fingerprints).map((f) => [f, readFileSync(f, "utf8")]),
        ),
      ),
      { level: 9 },
    ),
  );
  let done = 0,
    cursor = 0;
  const pending = cases.filter((s) => {
    const file = resolve(output, `${s.id}.json.gz`);
    if (!existsSync(file)) return true;
    const record = JSON.parse(gunzipSync(readFileSync(file)));
    assert.equal(record.identity, identity);
    assert.deepEqual(record.scenario, s);
    assert.equal(record.game.phase, "finished");
    done++;
    return false;
  });
  console.log(
    JSON.stringify({
      started: true,
      total: cases.length,
      resumed: done,
      workers: Math.min(2, availableParallelism()),
      identity,
    }),
  );
  const jobs = pairedReplay
    ? cases
        .filter((s) => s.profile === "previous")
        .flatMap((s) => {
          const ids = [s.id, s.id.replace(/-previous$/, "-candidate")];
          const missingCount = ids.filter(
            (id) => !existsSync(resolve(output, `${id}.json.gz`)),
          ).length;
          return missingCount ? [{ ...s, missingCount }] : [];
        })
    : pending;
  if (jobs.length)
    await new Promise((resolveAll, reject) => {
      const workers = [];
      const stop = () => workers.forEach((worker) => worker.terminate());
      const assign = (worker) => {
        if (cursor < jobs.length) worker.postMessage(jobs[cursor++]);
        else if (done === cases.length) {
          stop();
          resolveAll();
        }
      };
      for (
        let i = 0;
        i < Math.min(2, availableParallelism(), jobs.length);
        i++
      ) {
        const worker = new Worker(new URL(import.meta.url), {
          workerData: { output },
          argv: process.argv.slice(2),
        });
        workers.push(worker);
        worker.on("error", (error) => {
          stop();
          reject(error);
        });
        worker.on("message", (result) => {
          if (result.error) {
            stop();
            reject(Error(result.error));
            return;
          }
          done += result.count ?? 1;
          console.log(
            JSON.stringify({ completed: done, total: cases.length, ...result }),
          );
          assign(worker);
        });
        assign(worker);
      }
    });
  assert.deepEqual(
    Object.fromEntries(
      Object.keys(fingerprints).map((file) => [file, sha(readFileSync(file))]),
    ),
    fingerprints,
    "Sources changed during benchmark",
  );
  const records = cases.map((s) =>
    JSON.parse(gunzipSync(readFileSync(resolve(output, `${s.id}.json.gz`)))),
  );
  const rows = summary(records);
  writeFileSync(
    resolve(output, "summary.json"),
    JSON.stringify({ ...manifest, completed: records.length, rows }, null, 2) +
      "\n",
  );
  const fields = Object.keys(rows[0]);
  writeFileSync(
    resolve(output, "summary.csv"),
    [
      fields.join(","),
      ...rows.map((row) => fields.map((key) => row[key]).join(",")),
    ].join("\n") + "\n",
  );
  writeFileSync(
    resolve(output, "games.ndjson.gz"),
    gzipSync(records.map((r) => JSON.stringify(r)).join("\n") + "\n", {
      level: 9,
    }),
  );
  console.log(JSON.stringify({ complete: records.length, output, rows }));
}
