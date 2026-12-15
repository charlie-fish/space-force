import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { resolve } from "node:path";
import { performance } from "node:perf_hooks";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { gzipSync, gunzipSync } from "node:zlib";
import { createGame, applyCommand, replayGame, assertInvariants } from "../work/compiled/engine.js";
import { computerMove, computerStrategy } from "../work/compiled/computer-expansion.js";
import { computerName } from "../work/compiled/computer-labels.js";
import { RELEASE_VERSION, ENGINE_VERSION, GAME_CONTENT } from "../work/compiled/version.js";

const types = ["easier", "harder", "ultron"];
const labels = { easier: "HAL", harder: "Skynet", ultron: "Ultron" };
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const sourceFiles = ["engine", "events", "types", "content", "migration", "persistence", "simultaneous", "version", "geometry", "expansion-engine", "tribes", "sparkly", "rocket-trace", "computer", "computer-expansion", "computer-ultron", "computer-search", "computer-hard", "computer-opponents", "computer-response", "computer-closing", "computer-territory", "computer-labels"];
const fingerprints = Object.fromEntries(sourceFiles.flatMap(name => [`src/${name}.ts`, `work/compiled/${name}.js`]).concat(["src/cards-data.json", "src/art-data.json"]).map(file => [file, sha(readFileSync(file))]));
const identity = sha(JSON.stringify(fingerprints));

export function studyCases(games = 100) {
  const cases = [];
  for (let players = 2; players <= 7; players++) {
    for (let index = 0; index < games; index++) {
      const mix = Array.from({ length: players }, (_, seat) => types[(seat + index % 3) % 3]);
      const rotation = Math.floor(index / 3) % players;
      const controllers = [...mix.slice(rotation), ...mix.slice(0, rotation)];
      cases.push({ id: `${players}-${String(index + 1).padStart(3, "0")}`, players, index, seed: (20261215 + players * 100003 + index * 1009) >>> 0, controllers });
    }
  }
  return cases;
}

function play(scenario) {
  const counts = { easier: 0, harder: 0, ultron: 0 };
  const names = scenario.controllers.map(type => computerName(type, ++counts[type]));
  const ids = scenario.controllers.map((_, id) => id);
  const config = {
    edition: "base", actionMode: "normal", homeSystems: "normal",
    techPreset: "random", events: "full", scenario: "standard",
    computerPlayers: ids,
    harderComputerPlayers: ids.filter(id => scenario.controllers[id] === "harder"),
    ultronComputerPlayers: ids.filter(id => scenario.controllers[id] === "ultron"),
  };
  let game = createGame(scenario.players, scenario.seed, names, config);
  const started = performance.now();
  const strategies = ids.map(id => computerStrategy(game, id));
  for (let i = 0; game.phase !== "finished" && i < 4000; i++) {
    const move = computerMove(game);
    assert.ok(move, `No computer decision: ${scenario.id}/${game.phase}/${game.pending?.kind}`);
    try { game = applyCommand(game, move.owner, move.command); }
    catch (cause) {
      writeFileSync(resolve(workerData.output, `failure-${scenario.id}.json`), JSON.stringify({ scenario, move, game }, null, 2));
      throw cause;
    }
  }
  assert.equal(game.phase, "finished", `Unfinished game ${scenario.id}`);
  assertInvariants(game);
  assert.deepEqual(replayGame(game), game);
  return { scenario, identity, strategies, elapsedMs: performance.now() - started, game };
}

function summary(records) {
  const rows = [];
  for (let players = 2; players <= 7; players++) {
    const games = records.filter(r => r.scenario.players === players);
    for (const type of types) {
      const seats = games.flatMap(r => r.game.scores.filter(s => r.scenario.controllers[s.player] === type).map(s => ({ ...s, share: r.game.winners.includes(s.player) ? 1 / r.game.winners.length : 0 })));
      const wins = seats.reduce((n, s) => n + s.share, 0);
      const scores = seats.map(s => s.total).sort((a, b) => a - b);
      rows.push({ players, computer: labels[type], games: games.length, seats: seats.length, winShare: wins,
        winRate: seats.length ? wins / seats.length : 0, expectedWinRate: 1 / players,
        meanScore: scores.reduce((a, b) => a + b, 0) / scores.length,
        medianScore: (scores[Math.floor((scores.length - 1) / 2)] + scores[Math.floor(scores.length / 2)]) / 2,
        minimumScore: scores[0], maximumScore: scores.at(-1),
        meanCredits: seats.reduce((n, s) => n + s.credits, 0) / seats.length });
    }
  }
  return rows;
}

if (!isMainThread) {
  parentPort.on("message", scenario => {
    try {
      const record = play(scenario);
      writeFileSync(resolve(workerData.output, `${scenario.id}.json.gz`), gzipSync(JSON.stringify(record), { level: 6 }));
      parentPort.postMessage({ id: scenario.id, elapsedMs: record.elapsedMs });
    } catch (error) { parentPort.postMessage({ id: scenario.id, error: error.stack ?? String(error) }); }
  });
} else {
  const smoke = process.argv.includes("--smoke");
  const cases = studyCases(smoke ? 1 : 100);
  const output = resolve(`work/computer-mix-${RELEASE_VERSION}${smoke ? "-smoke" : ""}`);
  mkdirSync(output, { recursive: true });
  const manifest = { application: RELEASE_VERSION, engine: ENGINE_VERSION, content: GAME_CONTENT,
    baseCommit: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
    identity, fingerprints, cases, settings: { actionMode: "normal", homeSystems: "normal", techPreset: "random", events: "full", edition: "base" },
    method: "100 games at each player count. Near-equal controller populations and rotated seats. Two-player games rotate the three pairings. Seed schedule fixed before play. Ties split one win equally; rates use seat appearances. Every completed game is invariant-checked and exactly replayed. No tuning or hidden-information access. Ultron uses Skynet's Base policy." };
  const manifestFile = resolve(output, "manifest.json");
  if (existsSync(manifestFile)) assert.equal(JSON.parse(readFileSync(manifestFile)).identity, identity, "Source changed; retain the old study and choose a new output path.");
  writeFileSync(manifestFile, JSON.stringify(manifest, null, 2) + "\n");
  let done = 0, cursor = 0;
  const pending = cases.filter(s => {
    const file = resolve(output, `${s.id}.json.gz`);
    if (!existsSync(file)) return true;
    const record = JSON.parse(gunzipSync(readFileSync(file)));
    assert.equal(record.identity, identity); assert.deepEqual(record.scenario, s); assert.equal(record.game.phase, "finished");
    done++; return false;
  });
  console.log(JSON.stringify({ started: true, total: cases.length, resumed: done, workers: Math.min(2, availableParallelism()), identity }));
  if (pending.length) await new Promise((resolveAll, reject) => {
    const workers = [];
    const stop = () => workers.forEach(worker => worker.terminate());
    const assign = worker => {
      if (cursor < pending.length) worker.postMessage(pending[cursor++]);
      else if (done === cases.length) { stop(); resolveAll(); }
    };
    for (let i = 0; i < Math.min(2, availableParallelism(), pending.length); i++) {
      const worker = new Worker(new URL(import.meta.url), { workerData: { output } });
      workers.push(worker);
      worker.on("error", error => { stop(); reject(error); });
      worker.on("message", result => {
        if (result.error) { stop(); reject(Error(result.error)); return; }
        done++;
        console.log(JSON.stringify({ completed: done, total: cases.length, ...result }));
        assign(worker);
      });
      assign(worker);
    }
  });
  const records = cases.map(s => JSON.parse(gunzipSync(readFileSync(resolve(output, `${s.id}.json.gz`)))));
  const rows = summary(records);
  writeFileSync(resolve(output, "summary.json"), JSON.stringify({ ...manifest, completed: records.length, rows }, null, 2) + "\n");
  const fields = Object.keys(rows[0]);
  writeFileSync(resolve(output, "summary.csv"), [fields.join(","), ...rows.map(row => fields.map(key => row[key]).join(","))].join("\n") + "\n");
  writeFileSync(resolve(output, "games.ndjson.gz"), gzipSync(records.map(r => JSON.stringify(r)).join("\n") + "\n", { level: 9 }));
  console.log(JSON.stringify({ complete: records.length, output, rows }));
}
