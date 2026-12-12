import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { performance } from "node:perf_hooks";
import { gzipSync } from "node:zlib";
import { Worker, isMainThread, parentPort } from "node:worker_threads";
import {
  createGame,
  applyCommand,
  replayGame,
} from "../work/compiled/engine.js";
import * as previous from "../tests/fixtures/computer-v5.mjs";
import { TERRITORY_WEIGHTS } from "../work/compiled/computer-territory.js";

// Separate workers are ordinary benchmark threads. Controllers never run concurrently
// within a game, and all commands still go through the unchanged rules engine.
const profiles = {
  frontier: { explore: 1.2, belts: 0 },
  control: { explore: 0, belts: 1 },
  balanced: { explore: 0.65, belts: 0.7 },
  forward: { explore: 1.2, belts: 1 },
  cautious: { explore: 0.25, belts: 0.35 },
  scout: { explore: 0.35, belts: 0.7 },
  "control-light": { explore: 0, belts: 0.35 },
  "follow-through": { explore: 0, belts: 0, followThrough: 1 },
  selective: { explore: 0.25, belts: 0.35, followThrough: 1 },
  corridors: { explore: 0, belts: 0.7, followThrough: 1 },
  "entry-race": { explore: 0.25, belts: 0.35, contest: 1 },
  cutoff: { explore: 0.25, belts: 0.35, contest: 2.5 },
  "entry-control": { explore: 0, belts: 0.35, contest: 2.5 },
  "bridge-only": { belts: 0, contest: 0, beliefs: 1 },
  "bridge-terrain": { belts: 0.35, contest: 2.5, beliefs: 1 },
  "terrain-only": { belts: 0.35, contest: 2.5, beliefs: 0 },
};
const runtime = "work/territory-runtime";
const hash = (x) => createHash("sha256").update(x).digest("hex");
const hashes = (paths) =>
  Object.fromEntries(paths.map((p) => [p, hash(readFileSync(p))]));

if (!isMainThread) {
  const modules = new Map();
  parentPort.on("message", async ({ profile, scenario, key, states }) => {
    try {
      let controller = previous;
      if (profile !== "baseline") {
        if (!modules.has(profile))
          modules.set(
            profile,
            await import(`../${runtime}/computer-${profile}.mjs`),
          );
        controller = modules.get(profile);
      }
      const { count, seed, seat, ...config } = scenario;
      const ids = Array.from({ length: count }, (_, id) => id);
      let g = createGame(count, seed, [], {
        ...config,
        scenario: "standard",
        computerPlayers: ids,
        harderComputerPlayers: ids,
      });
      const times = [],
        discoveries = ids.map(() => 0),
        belts = ids.map(() => 0),
        rotations = ids.map(() => 0);
      for (let n = 0; n < 2500 && g.phase !== "finished"; n++) {
        const owner = controller.computerDecisionOwner(g),
          start = performance.now();
        const move = (owner === seat ? controller : previous).computerMove(
          g,
          owner,
        );
        if (owner === seat) times.push(performance.now() - start);
        const next = applyCommand(g, owner, move.command);
        discoveries[owner] += next.systems.filter(
          (s, i) => s.revealed && !g.systems[i].revealed,
        ).length;
        belts[owner] += next.systems.reduce(
          (v, s, i) => v + s.extraEdges.length - g.systems[i].extraEdges.length,
          0,
        );
        rotations[owner] += Number(move.command.type === "orient");
        g = next;
      }
      assert.equal(g.phase, "finished", JSON.stringify(scenario));
      assert.deepEqual(replayGame(g), g);
      const state = `${states}/${key}.json.gz`;
      writeFileSync(state, gzipSync(JSON.stringify(g)));
      parentPort.postMessage({
        key,
        profile,
        scenario,
        times,
        result: {
          ...scenario,
          score: g.scores[seat].total,
          margin:
            g.scores[seat].total -
            Math.max(
              ...g.scores.filter((s) => s.player !== seat).map((s) => s.total),
            ),
          share: g.winners.includes(seat) ? 1 / g.winners.length : 0,
          discoveries,
          belts,
          rotations,
          commands: g.commands.length,
          state,
          stateSHA256: hash(readFileSync(state)),
          scores: g.scores,
        },
      });
    } catch (error) {
      parentPort.postMessage({ key, error: error.stack });
    }
  });
} else {
  const exitDiagnostic = process.argv.includes("--exit-diagnostic");
  const responseDiagnostic = process.argv.includes("--response-diagnostic");
  const placementDiagnostic = process.argv.includes("--placement-diagnostic");
  const bridgeDiagnostic = process.argv.includes("--bridge-diagnostic");
  const entryDiagnostic = process.argv.includes("--entry-diagnostic");
  const diagnostic = process.argv.includes("--diagnostic");
  const validation =
    process.argv.includes("--validation") ||
    diagnostic ||
    entryDiagnostic ||
    bridgeDiagnostic ||
    placementDiagnostic ||
    responseDiagnostic ||
    exitDiagnostic;
  const templateFile = exitDiagnostic
    ? "skynet-v6-exit-diagnostic-template.json"
    : responseDiagnostic
      ? "skynet-v6-response-diagnostic-template.json"
      : placementDiagnostic
        ? "skynet-v6-placement-diagnostic-template.json"
        : bridgeDiagnostic
          ? "skynet-v6-bridge-diagnostic-template.json"
          : entryDiagnostic
            ? "skynet-v6-entry-diagnostic-template.json"
            : diagnostic
              ? "skynet-v6-bonus-template.json"
              : process.argv.includes("--bridge-development")
                ? "skynet-v6-bridge-template.json"
                : process.argv.includes("--entry-development")
                  ? "skynet-v6-entry-template.json"
                  : process.argv.includes("--follow-through-development")
                    ? "skynet-v6-follow-through-template.json"
                    : process.argv.includes("--frozen-development")
                      ? "skynet-v6-development-template.json"
                      : null;
  const template = templateFile
    ? JSON.parse(readFileSync(`tests/fixtures/${templateFile}`, "utf8"))
    : null;
  const currentWeights =
    bridgeDiagnostic ||
    placementDiagnostic ||
    responseDiagnostic ||
    exitDiagnostic
      ? profiles["bridge-terrain"]
      : entryDiagnostic
        ? { belts: 0.35, contest: 2.5 }
        : diagnostic
          ? profiles.cautious
          : TERRITORY_WEIGHTS;
  assert.ok(
    diagnostic ||
      entryDiagnostic ||
      bridgeDiagnostic ||
      placementDiagnostic ||
      responseDiagnostic ||
      exitDiagnostic ||
      !validation ||
      !template,
    "Current validation uses the production policy.",
  );
  const suite = exitDiagnostic
    ? "exit-diagnostic"
    : responseDiagnostic
      ? "response-diagnostic"
      : placementDiagnostic
        ? "placement-diagnostic"
        : bridgeDiagnostic
          ? "bridge-diagnostic"
          : entryDiagnostic
            ? "entry-diagnostic"
            : diagnostic
              ? "diagnostic"
              : validation
                ? "validation"
                : "development";
  const selected = process.argv
    .find((s) => s.startsWith("--profile="))
    ?.split("=")[1];
  const names = selected
    ? selected.split(",")
    : validation
      ? ["baseline", "current"]
      : templateFile === "skynet-v6-follow-through-template.json"
        ? ["follow-through", "selective", "corridors"]
        : templateFile === "skynet-v6-bridge-template.json"
          ? ["bridge-only", "bridge-terrain", "terrain-only"]
          : templateFile === "skynet-v6-entry-template.json"
            ? ["entry-race", "cutoff", "entry-control"]
            : templateFile === "skynet-v6-development-template.json"
              ? [
                  "baseline",
                  ...Object.keys(profiles).filter(
                    (name) =>
                      !profiles[name].followThrough &&
                      !profiles[name].contest &&
                      !("beliefs" in profiles[name]),
                  ),
                ]
              : ["baseline", "current"];
  assert.ok(
    names.every((p) => p === "baseline" || p === "current" || profiles[p]),
  );
  mkdirSync(runtime, { recursive: true });
  for (const file of readdirSync("work/compiled").filter((f) =>
    /\.(js|json)$/.test(f),
  )) {
    rmSync(`${runtime}/${file}`, { force: true });
    writeFileSync(`${runtime}/${file}`, readFileSync(`work/compiled/${file}`));
  }
  const main =
      template?.main ?? readFileSync("work/compiled/computer.js", "utf8"),
    territory =
      template?.territory ??
      readFileSync("work/compiled/computer-territory.js", "utf8");
  for (const name of names.filter((p) => p !== "baseline")) {
    const model =
      name === "current"
        ? territory
        : territory.replace(
            /export const TERRITORY_WEIGHTS = \{[^;]+;/,
            `export const TERRITORY_WEIGHTS = ${JSON.stringify(profiles[name])};`,
          );
    assert.ok(
      name === "current" || model !== territory,
      "Weights must be explicit.",
    );
    for (const path of [
      `${runtime}/computer-territory-${name}.mjs`,
      `${runtime}/computer-${name}.mjs`,
    ])
      rmSync(path, { force: true });
    writeFileSync(`${runtime}/computer-territory-${name}.mjs`, model);
    writeFileSync(
      `${runtime}/computer-${name}.mjs`,
      main.replace(
        'from "./computer-territory.js"',
        `from "./computer-territory-${name}.mjs"`,
      ),
    );
  }
  const cases = [];
  const presets = [
    "random",
    "family",
    "aggressive",
    "cunning",
    "economic",
    "peaceful",
  ];
  for (const count of validation ? [2, 3, 4, 5, 6, 7] : [2, 4, 6])
    for (const [m, actionMode] of ["normal", "simultaneous"].entries())
      for (const [h, homeSystems] of ["normal", "symmetrical"].entries())
        for (let i = 0; i < (validation ? 3 : 2); i++)
          cases.push({
            count,
            actionMode,
            homeSystems,
            seed:
              (validation
                ? diagnostic
                  ? 61001
                  : entryDiagnostic
                    ? 71059
                    : bridgeDiagnostic
                      ? 91033
                      : placementDiagnostic
                        ? 111019
                        : responseDiagnostic
                          ? 131071
                          : 151121
                : 601) +
              count * 997 +
              m * 101 +
              h * 37 +
              i * 7919,
            techPreset: validation ? presets[(i * 2 + h + m) % 6] : "random",
            events: validation && (i + h + m) % 2 ? "simpler" : "full",
            seat: (validation ? i + h * 3 + m * 6 : i + h * 2 + m) % count,
          });
  const sourceSHA256 =
    template?.sourceSHA256 ??
    hashes([
      "src/computer.ts",
      "src/computer-territory.ts",
      "src/computer-search.ts",
      "src/computer-hard.ts",
      "src/computer-opponents.ts",
      "src/computer-response.ts",
      "src/computer-closing.ts",
    ]);
  const compiledSHA256 = hashes([
    "work/compiled/computer-search.js",
    "work/compiled/computer-hard.js",
    "work/compiled/computer-opponents.js",
    "work/compiled/computer-response.js",
    "work/compiled/computer-closing.js",
  ]);
  const rulesSHA256 = hashes([
    "src/engine.ts",
    "src/events.ts",
    "src/simultaneous.ts",
    "src/migration.ts",
    "src/content.ts",
    "src/types.ts",
    "src/art-data.json",
    "src/cards-data.json",
    "src/layouts-data.json",
  ]);
  const frozen = JSON.parse(
    readFileSync("tests/fixtures/computer-v5-frozen.json"),
  );
  assert.deepEqual(
    rulesSHA256,
    frozen.rulesSHA256,
    "This experiment must not change the rules.",
  );
  const file = `work/skynet-v6-${suite}.json`;
  const fingerprints = Object.fromEntries(
    names.map((name) => [
      name,
      hash(
        JSON.stringify({
          cases,
          rulesSHA256,
          sourceSHA256:
            name === "baseline" ? frozen.sourceSHA256 : sourceSHA256,
          module:
            name === "baseline"
              ? frozen.frozenSHA256
              : hashes([
                  `${runtime}/computer-${name}.mjs`,
                  `${runtime}/computer-territory-${name}.mjs`,
                ]),
        }),
      ),
    ]),
  );
  const existing = existsSync(file)
    ? JSON.parse(readFileSync(file, "utf8"))
    : {};
  const results = {},
    times = {};
  for (const name of names) {
    const valid = existing.fingerprints?.[name] === fingerprints[name];
    results[name] = valid ? existing.results[name] : [];
    times[name] = valid ? existing.times[name] : [];
  }
  // Keep completed profiles available when a run selects just one profile.
  for (const name of Object.keys(existing.results ?? {}))
    if (!names.includes(name)) {
      results[name] = existing.results[name];
      times[name] = existing.times[name];
      fingerprints[name] = existing.fingerprints[name];
    }
  const states = `work/skynet-v6-states/${suite}`;
  mkdirSync(states, { recursive: true });
  const tasks = names.flatMap((profile) =>
    cases.flatMap((scenario, index) =>
      results[profile].some(
        (r) =>
          JSON.stringify(
            r.scenario ??
              Object.fromEntries(Object.keys(scenario).map((k) => [k, r[k]])),
          ) === JSON.stringify(scenario),
      )
        ? []
        : [{ profile, scenario, key: `${profile}-${index}`, states }],
    ),
  );
  const save = () => {
    writeFileSync(
      `${file}.tmp`,
      JSON.stringify({
        suite,
        ...(existing.baselineReusedFrom
          ? { baselineReusedFrom: existing.baselineReusedFrom }
          : {}),
        strategy: 6,
        baseline: 5,
        sourceSHA256,
        compiledSHA256,
        rulesSHA256,
        cases,
        profiles: { ...profiles, current: currentWeights, baseline: null },
        fingerprints,
        results,
        times,
      }),
    );
    renameSync(`${file}.tmp`, file);
  };
  console.log(
    JSON.stringify({
      suite,
      queued: tasks.length,
      cases: cases.length,
      profiles: names,
    }),
  );
  let completed = 0,
    failed = false;
  const workers = Array.from(
    { length: Math.min(3, tasks.length) },
    () => new Worker(new URL(import.meta.url)),
  );
  const next = (worker) => {
    const task = tasks.shift();
    if (task && !failed) worker.postMessage(task);
    else worker.terminate();
  };
  await Promise.all(
    workers.map(
      (worker) =>
        new Promise((res, rej) => {
          worker.on("error", rej);
          worker.on("exit", (code) => {
            if (!failed) res();
          });
          worker.on("message", (message) => {
            if (message.error) {
              failed = true;
              for (const w of workers) w.terminate();
              rej(new Error(`${message.key}: ${message.error}`));
              return;
            }
            results[message.profile].push(message.result);
            times[message.profile].push(...message.times);
            save();
            completed++;
            console.log(
              JSON.stringify({
                complete: completed,
                remaining: tasks.length + workers.length - 1,
                profile: message.profile,
                count: message.scenario.count,
                homes: message.scenario.homeSystems,
                share: message.result.share,
                margin: message.result.margin,
              }),
            );
            next(worker);
          });
          next(worker);
        }),
    ),
  );
  for (const name of Object.keys(results)) {
    const rows = results[name],
      sum = (key) => rows.reduce((n, r) => n + r[key], 0),
      sorted = times[name].slice().sort((a, b) => a - b);
    console.log(
      JSON.stringify({
        profile: name,
        games: rows.length,
        shares: sum("share"),
        meanMargin: sum("margin") / rows.length,
        meanMs: sorted.reduce((a, b) => a + b, 0) / sorted.length,
        p95Ms: sorted[Math.floor(sorted.length * 0.95)],
        maxMs: sorted.at(-1),
        groups: [...new Set(rows.map((r) => r.count))].map((count) => ({
          count,
          shares: rows
            .filter((r) => r.count === count)
            .reduce((n, r) => n + r.share, 0),
        })),
      }),
    );
  }
}
