import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { restoreGame } from "../work/compiled/persistence.js";
import { RELEASE_VERSION } from "../work/compiled/version.js";

const root = "work/computer-mix-4.1.0";
const out = `work/computer-study-report-${RELEASE_VERSION}`;
const summary = JSON.parse(readFileSync(`${root}/summary.json`));
assert.equal(summary.completed, 600);
assert.equal(summary.cases.length, 600);
const sha = file => createHash("sha256").update(readFileSync(file)).digest("hex");
const differences = Object.keys(summary.fingerprints).filter(file => sha(file) !== summary.fingerprints[file]);
const releaseLabelOnly = differences.filter(file => {
  if (!["src/version.ts", "work/compiled/version.js"].includes(file)) return false;
  const original = readFileSync(file, "utf8").replace(`RELEASE_VERSION = "${RELEASE_VERSION}"`, 'RELEASE_VERSION = "4.1.0"');
  return createHash("sha256").update(original).digest("hex") === summary.fingerprints[file];
});
const migrationRepair = differences.filter(file => ["src/persistence.ts", "work/compiled/persistence.js"].includes(file));
assert.ok(differences.every(file => releaseLabelOnly.includes(file) || migrationRepair.includes(file)), "Game rules or computer policies changed during the study");
const seats = new Map();
for (const scenario of summary.cases) {
  const record = JSON.parse(gunzipSync(readFileSync(`${root}/${scenario.id}.json.gz`)));
  assert.equal(record.identity, summary.identity);
  assert.deepEqual(record.scenario, scenario);
  assert.equal(record.game.phase, "finished");
  assert.deepEqual(restoreGame(structuredClone(record.game)), record.game);
  seats.set(scenario.players, (seats.get(scenario.players) ?? 0) + scenario.players);
}
for (let n = 2; n <= 7; n++) {
  const rows = summary.rows.filter(row => row.players === n);
  assert.ok(rows.every(row => row.seats > 0 && Number.isFinite(row.meanScore)));
  assert.equal(rows.length, 3);
  assert.ok(Math.abs(rows.reduce((sum, row) => sum + row.winShare, 0) - 100) < 1e-9);
  assert.equal(rows.reduce((sum, row) => sum + row.seats, 0), n * 100);
  assert.equal(seats.get(n), n * 100);
}
mkdirSync(`${out}/provenance`, { recursive:true });
for (const extension of ["ts", "js"]) {
  const snapshot = `${root}/persistence-at-study-start.${extension}`;
  assert.equal(sha(snapshot), summary.fingerprints[extension === "ts" ? "src/persistence.ts" : "work/compiled/persistence.js"]);
  copyFileSync(snapshot, `${out}/provenance/persistence-at-study-start.${extension}`);
}
copyFileSync(`${root}/games.ndjson.gz`, `${out}/games.ndjson.gz`);
copyFileSync(`${root}/summary.csv`, `${out}/summary.csv`);
summary.finalBuildValidation = {
  completedRecords: 600, importedWithoutChanges: 600,
  rulesAndComputerFingerprintsUnchanged: true,
  ancillaryHistoricalMigrationRepair: migrationRepair,
  releaseLabelOnly,
  finalAncillarySHA256: Object.fromEntries(differences.map(file => [file, sha(file)])),
  note: `Games ran on application v4.1.0. This report is packaged with v${RELEASE_VERSION}. Only the application release label may differ in version.ts; every engine/content constant and computer policy is unchanged. Historical-save migration was repaired during the batch. The benchmark creates new games and replays with the unchanged engine; it never uses that migration module. Its original source/compiled snapshots are retained. Every final game also imports unchanged through the final persistence module.`,
};
writeFileSync(`${out}/summary.json`, JSON.stringify(summary,null,2)+"\n");
copyFileSync(`${root}/manifest.json`, `${out}/manifest.json`);
const f = value => Number(value).toFixed(2);
const percent = value => `${(value*100).toFixed(2)}%`;
const table = [
  "| Players | Computer | Seat appearances | Wins, ties split | Win rate per seat | Mean score | Mean Credits |",
  "| --- | --- | --- | --- | --- | --- | --- |",
  ...summary.rows.map(row => `| ${row.players} | ${row.computer} | ${row.seats} | ${f(row.winShare)} | ${percent(row.winRate)} | ${f(row.meanScore)} | ${f(row.meanCredits)} |`),
].join("\n");
const method = "600 completed synthetic games: 100 each at two through seven players. Settings: Normal turns, Normal home systems, Random Tech display, Random Events, Base game. Each game uses a fixed fresh seed, near-equal controller populations and rotated seats. Two-player games rotate HAL–Skynet, Skynet–Ultron and Ultron–HAL, since all three cannot fit in one game. No policies were tuned from these results. Every game passed invariants and exact replay; all final records import unchanged with the release build.";
const interpretation = "Win rate divides fractional wins by the number of seats occupied by that computer, rather than by games. Credits break score ties; a remaining shared victory splits one win equally. Equal-strength expectations are 50%, 33.33%, 25%, 20%, 16.67% and 14.29% respectively. Skynet and Ultron use the same Base policy; Ultron's expansion-specific decisions are outside this comparison. Seat assignments, opponents, seeds and sampling affect the observed results.";
const report = `# Base-game computer comparison · v${RELEASE_VERSION}\n\n${method}\n\n${interpretation}\n\n${table}\n\nThe CSV also includes medians and score ranges. The manifest records all seeds, seats, settings and source/compiled fingerprints. games.ndjson.gz contains every full final board, resources, score, winner and command history; decompress it to read one JSON record per line. These are offline synthetic results, separate from production games.\n\nRules: ${summary.engine} / ${summary.content}. Provenance: ${summary.identity}. Games ran on application v4.1.0; the patch changes its release label and automated test driver, with all engine/content constants and computer policies unchanged. See summary.json for final-build import validation and ancillary differences.\n`;
writeFileSync(`${out}/report.md`, report);
const escape = text => String(text).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"})[c]);
writeFileSync(`${out}/report.html`, `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Space Force v${RELEASE_VERSION} computer comparison</title><style>body{font:16px/1.55 system-ui,sans-serif;max-width:1100px;margin:2rem auto;padding:0 1rem;color:#242034}h1{font-size:1.7rem}.scroll{overflow:auto}table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}th,td{padding:.55rem;border-bottom:1px solid #ccc;text-align:right}th:nth-child(2),td:nth-child(2){text-align:left}thead{background:#ece8f0}a{color:#154e83}</style><h1>Base-game computer comparison · v${RELEASE_VERSION}</h1><p>${escape(method)}</p><p>${escape(interpretation)}</p><div class="scroll"><table><thead><tr>${["Players","Computer","Seats","Wins, ties split","Win rate / seat","Mean score","Mean Credits"].map(s=>`<th>${s}</th>`).join("")}</tr></thead><tbody>${summary.rows.map(r=>`<tr>${[r.players,r.computer,r.seats,f(r.winShare),percent(r.winRate),f(r.meanScore),f(r.meanCredits)].map(s=>`<td>${escape(s)}</td>`).join("")}</tr>`).join("")}</tbody></table></div><p><a href="summary.csv">CSV results</a> · <a href="summary.json">Full summary and validation</a> · <a href="manifest.json">Seeds and source fingerprints</a> · <a href="games.ndjson.gz">All final boards and command histories</a></p><p>Games ran on application v4.1.0. This patch changes the release label and automated test driver only; engine/content constants and computer policies are unchanged. These synthetic offline results are separate from production games. Decompress games.ndjson.gz to read one JSON record per line.</p></html>`);
const allFiles = readdirSync(out, { recursive:true, withFileTypes:true }).filter(entry => entry.isFile() && entry.name !== "SHA256SUMS.txt").map(entry => `${entry.parentPath}/${entry.name}`).sort();
writeFileSync(`${out}/SHA256SUMS.txt`, allFiles.map(file => `${sha(file)}  ${file.slice(out.length+1)}`).join("\n")+"\n");
console.log(JSON.stringify({ output:out, completed:600, rows:summary.rows, finalBuildValidation:summary.finalBuildValidation }));
