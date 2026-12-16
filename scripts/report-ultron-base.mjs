import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from "node:fs";
import { gzipSync, gunzipSync } from "node:zlib";
const input = process.argv[2];
assert.ok(input, "Provide the completed validation directory.");
const study = JSON.parse(readFileSync(`${input}/summary.json`));
assert.equal(study.suite, "validation");
const records = study.cases.map((c) => {
  const r = JSON.parse(gunzipSync(readFileSync(`${input}/${c.id}.json.gz`)));
  assert.equal(r.identity, study.identity);
  assert.deepEqual(r.scenario, c);
  return r;
});
for (const r of records) {
  const p = r.game.scores.find((p) => p.player === r.scenario.seat);
  assert.equal(p.total, r.score);
  assert.equal(p.credits, r.credits);
  assert.equal(r.game.phase, "finished");
  if (r.scenario.profile !== "previous")
    assert.ok(
      !r.game.players[r.scenario.seat].techs.some((t) =>
        [
          "tech.government-incentives",
          "tech.rapid-advance",
          "tech.banking",
        ].includes(t),
      ),
    );
}
const out = "docs/reports/ultron-base-4.3.0";
mkdirSync(out, { recursive: true });
const sha = (b) => createHash("sha256").update(b).digest("hex");
const groups = [...new Set(study.cases.map((c) => c.players))];
const comparison = [];
for (const players of groups)
  for (const profile of ["previous", "restricted", "tactical"]) {
    const rows = records.filter(
      (r) => r.scenario.players === players && r.scenario.profile === profile,
    );
    const mean = (key) => rows.reduce((n, r) => n + r[key], 0) / rows.length;
    comparison.push({
      players,
      profile,
      games: rows.length,
      wins: rows.reduce((n, r) => n + r.winShare, 0),
      winRate: mean("winShare"),
      meanScore: mean("score"),
      meanMargin: mean("margin"),
      meanCredits: mean("credits"),
      meanPreferredPurchases: mean("preferred"),
      meanAttacks: mean("attacks"),
    });
  }
const paired = records
  .filter((r) => r.scenario.profile === "tactical")
  .map((newer) => {
    const find = (profile) =>
      records.find(
        (r) =>
          r.scenario.profile === profile &&
          r.scenario.players === newer.scenario.players &&
          r.scenario.index === newer.scenario.index,
      );
    const restricted = find("restricted"),
      previous = find("previous");
    assert.ok(restricted && previous);
    return {
      players: newer.scenario.players,
      index: newer.scenario.index,
      seed: newer.scenario.seed,
      seat: newer.scenario.seat,
      mode: newer.scenario.mode,
      winChangeRestricted: newer.winShare - restricted.winShare,
      marginChangeRestricted: newer.margin - restricted.margin,
      winChangePrevious: newer.winShare - previous.winShare,
      marginChangePrevious: newer.margin - previous.margin,
    };
  });
const average = (rows, key) =>
  rows.reduce((n, r) => n + r[key], 0) / rows.length;
let state = 81261;
const random = () => {
  state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
  return state / 4294967296;
};
function bootstrap(key) {
  const means = [];
  for (let i = 0; i < 5000; i++) {
    let sum = 0;
    for (let j = 0; j < paired.length; j++)
      sum += paired[Math.floor(random() * paired.length)][key];
    means.push(sum / paired.length);
  }
  means.sort((a, b) => a - b);
  return [means[124], means[4874]];
}
const totals = ["previous", "restricted", "tactical"].map((profile) => {
  const rows = records.filter((r) => r.scenario.profile === profile);
  return {
    profile,
    games: rows.length,
    wins: rows.reduce((n, r) => n + r.winShare, 0),
    winRate: average(rows, "winShare"),
    meanScore: average(rows, "score"),
    meanMargin: average(rows, "margin"),
  };
});
const differences = Object.fromEntries(
  [
    "winChangeRestricted",
    "marginChangeRestricted",
    "winChangePrevious",
    "marginChangePrevious",
  ].map((key) => [
    key,
    { mean: average(paired, key), pairedBootstrap95: bootstrap(key) },
  ]),
);
const method =
  "Fresh paired validation: the three policies use matching initial seeds, focal seats, maps and opponents. Each game has one focal Ultron; opponents use the frozen v4.2.0 HAL/Skynet policies. Normal and simultaneous actions are included. Previous allows all Techs; restricted has the new bans/preferences with the old round planner; tactical adds the new Base planning. Co-winners split one victory. Every completed game passed invariants and exact command replay. Development maps were not used for this validation. Small per-count samples do not establish universal playing strength or calibration against humans.";
const baseline = Object.fromEntries(
  readdirSync("work/ultron-base-before-4.2.0")
    .filter((f) => f.endsWith(".js") || f.endsWith(".json"))
    .map((f) => [f, sha(readFileSync(`work/ultron-base-before-4.2.0/${f}`))]),
);
const report = {
  method,
  studyIdentity: study.identity,
  policies: study.policies,
  totals,
  differences,
  comparison,
  paired,
  baselineCommit: "00b2ce94dd44617ab53887c9090f465dfa9b1786",
  baselineCompiledSHA256: baseline,
  source: study,
};
writeFileSync(`${out}/summary.json`, JSON.stringify(report, null, 2) + "\n");
function csv(name, rows) {
  const fields = Object.keys(rows[0]);
  writeFileSync(
    `${out}/${name}`,
    [
      fields.join(","),
      ...rows.map((r) => fields.map((k) => r[k]).join(",")),
    ].join("\n") + "\n",
  );
}
csv("comparison.csv", comparison);
csv("paired-results.csv", paired);
writeFileSync(
  `${out}/games.ndjson.gz`,
  gzipSync(records.map((r) => JSON.stringify(r)).join("\n") + "\n"),
);
const fmt = (x) => Number(x).toFixed(2),
  pct = (x) => `${fmt(x * 100)}%`;
const table = [
  "| Players | Old unrestricted Ultron | Restricted old planner | New Base Ultron | New minus restricted mean score margin |",
  "| --- | --- | --- | --- | --- |",
];
for (const players of groups) {
  const get = (profile) =>
    comparison.find((r) => r.players === players && r.profile === profile);
  const pairs = paired.filter((r) => r.players === players);
  table.push(
    `| ${players} | ${pct(get("previous").winRate)} | ${pct(get("restricted").winRate)} | ${pct(get("tactical").winRate)} | ${fmt(average(pairs, "marginChangeRestricted"))} |`,
  );
}
const md = `# Base Ultron comparison · v4.3.0\n\n${method}\n\n${table.join("\n")}\n\nEach policy played ${totals[0].games} games, ${comparison[0].games} per player count. These games are separate from the original 600-game v4.1.0 study.\n\n${totals.map((r) => `${r.profile}: ${fmt(r.wins)} fractional wins / ${r.games} games (${pct(r.winRate)}), mean score ${fmt(r.meanScore)}, mean score margin ${fmt(r.meanMargin)}.`).join("\n\n")}\n\nPaired changes and bootstrap intervals are in summary.json. These comparisons do not imply stronger play at every player count. All new-policy games reject the three forbidden Techs, including free claims. Expansion's 84 frozen decisions and the original 600 saved-game replays are checked separately. No production records were used.\n\nReproduce: npm run server:build; node scripts/prepare-ultron-base-study.mjs; node scripts/benchmark-ultron-base.mjs --suite=validation --games=8. The manifest records fixed scenarios and source fingerprints.\n`;
const change = differences.winChangeRestricted;
const interpretation = `The new planner gained ${fmt(change.mean * 100)} percentage points against the restricted planner. The paired 95% bootstrap interval is ${fmt(change.pairedBootstrap95[0] * 100)} to ${fmt(change.pairedBootstrap95[1] * 100)} points, so this small gain is uncertain. The old unrestricted policy won ${pct(totals.find((r) => r.profile === "previous").winRate)}, versus ${pct(totals.find((r) => r.profile === "tactical").winRate)} for the new policy. These tests do not show that the new planner recovers the strength lost to the three Tech bans.`;
writeFileSync(`${out}/README.md`, md + "\n" + interpretation + "\n");
const esc = (x) =>
  String(x)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const headers = table[0].split("|").slice(1, -1);
const body = table
  .slice(2)
  .map(
    (row) =>
      "<tr>" +
      row
        .split("|")
        .slice(1, -1)
        .map((c) => `<td>${esc(c.trim())}</td>`)
        .join("") +
      "</tr>",
  )
  .join("");
writeFileSync(
  `${out}/report.html`,
  `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Space Force Base Ultron comparison</title><style>body{font:16px/1.5 system-ui,sans-serif;max-width:1100px;margin:2rem auto;padding:0 1rem;color:#242034}.scroll{overflow:auto}table{border-collapse:collapse;width:100%}td,th{text-align:left;padding:.6rem;border-bottom:1px solid #ccc}a{color:#154e83}</style><h1>Base Ultron comparison · v4.3.0</h1><p>${esc(method)}</p><p>${esc(interpretation)}</p><div class="scroll"><table><thead><tr>${headers.map((h) => `<th>${esc(h.trim())}</th>`).join("")}</tr></thead><tbody>${body}</tbody></table></div><p><a href="comparison.csv">Comparison CSV</a> · <a href="paired-results.csv">Paired results CSV</a> · <a href="summary.json">Methods and source fingerprints</a> · <a href="games.ndjson.gz">All final boards and command histories</a></p></html>`,
);
const files = readdirSync(out)
  .filter((f) => f !== "SHA256SUMS.txt")
  .sort();
writeFileSync(
  `${out}/SHA256SUMS.txt`,
  files.map((f) => `${sha(readFileSync(`${out}/${f}`))}  ${f}`).join("\n") +
    "\n",
);
console.log(
  JSON.stringify({ output: out, totals, differences, comparison }, null, 2),
);
