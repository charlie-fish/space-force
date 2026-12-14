import assert from "node:assert/strict";
import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  createWriteStream,
  existsSync,
  copyFileSync,
} from "node:fs";
import { resolve, join, dirname } from "node:path";
import { createHash } from "node:crypto";
import { gunzipSync, gzipSync, createGzip } from "node:zlib";
import { once } from "node:events";
import { OBJECTIVES, ANIMALS } from "../work/compiled/tribes.js";
import { TRIBES, digest } from "./lib/tribe-study.mjs";
import { summarizePlayers, csv } from "./lib/tribe-statistics.mjs";

const args = process.argv.slice(2),
  option = (key, fallback) =>
    args.includes(key) ? args[args.indexOf(key) + 1] : fallback;
const manifestPath = resolve(option("--manifest", "work/ultron2/balance.json")),
  recordsPath = resolve(option("--records", "work/ultron2/balance")),
  output = resolve(option("--output", "catalog/expansion/ultron-2"));
const specification = JSON.parse(readFileSync(manifestPath, "utf8"));
assert.equal(specification.purpose, "ultron-2-tribe-balance");
mkdirSync(output, { recursive: true });
const cases = specification.cases,
  rows = [],
  games = [],
  counts = [2, 3, 4, 5, 6, 7];
assert.equal(new Set(cases.map((c) => c.id)).size, cases.length);
// Retain the complete final board and command journal for every game, without
// keeping the large corpus in memory or loading it in the browser report.
const corpus = createGzip({ level: 9 }),
  destination = createWriteStream(join(output, "games.jsonl.gz"));
corpus.pipe(destination);
for (const c of cases) {
  assert.ok(
    !c.policies || c.policies.every((p) => p === "current"),
    "Balance games must use only the final Ultron",
  );
  const r = JSON.parse(
    gunzipSync(readFileSync(join(recordsPath, `${c.id}.json.gz`))),
  );
  assert.deepEqual(r.c, c);
  assert.deepEqual(r.sourceHashes, specification.sourceHashes);
  assert.equal(r.final.phase, "finished");
  assert.equal(r.result.digest, digest(r.final));
  assert.equal(r.commands.length, r.final.revision);
  assert.equal(r.result.players.length, c.count);
  assert.ok(
    Math.abs(r.result.players.reduce((a, p) => a + p.winShare, 0) - 1) < 1e-10,
  );
  for (const p of r.result.players) {
    assert.equal(p.objective, c.deal[p.player].objective);
    assert.equal(p.animal, c.deal[p.player].animal);
    assert.equal(p.win, r.final.winners.includes(p.player));
    assert.equal(p.score, r.final.scores[p.player].total);
    rows.push({ ...p, count: c.count, mode: c.actionMode, game: c.id });
  }
  games.push({
    id: c.id,
    players: c.count,
    action_mode: c.actionMode,
    map_seed: c.seed,
    rounds: r.final.roundLimit,
    commands: r.commands.length,
    winners: r.final.winners
      .map(
        (id) =>
          `${OBJECTIVES[c.deal[id].objective].name} ${ANIMALS[c.deal[id].animal].name}`,
      )
      .join("; "),
    winning_score: r.final.scores[r.final.winners[0]].total,
    tribes: c.deal
      .map((t) => `${OBJECTIVES[t.objective].name} ${ANIMALS[t.animal].name}`)
      .join("; "),
    final_sha256: r.result.digest,
  });
  if (!corpus.write(JSON.stringify(r) + "\n")) await once(corpus, "drain");
}
corpus.end();
await once(destination, "finish");
const long = [],
  modes = [],
  pooledModes = [],
  objectives = [],
  animals = [],
  coverage = [];
for (const n of counts) {
  const samples = rows.filter((p) => p.count === n),
    matches = games.filter((g) => g.players === n);
  const appearances = specification.blocks[n] * n;
  assert.equal(matches.length, specification.blocks[n] * 144);
  assert.equal(
    matches.filter((g) => g.action_mode === "normal").length,
    matches.length / 2,
  );
  coverage.push({
    players: n,
    games: matches.length,
    player_results: samples.length,
    appearances_per_tribe: appearances,
    normal_games: matches.length / 2,
    simultaneous_games: matches.length / 2,
    ...summarizePlayers(samples, n),
  });
  for (const t of TRIBES) {
    const found = samples.filter(
      (p) => p.objective === t.objective && p.animal === t.animal,
    );
    assert.equal(
      found.length,
      appearances,
      `Missing or uneven coverage: ${n} ${JSON.stringify(t)}`,
    );
    for (let seat = 0; seat < n; seat++)
      assert.equal(
        found.filter((p) => p.player === seat).length,
        specification.blocks[n],
      );
    long.push({
      objective: OBJECTIVES[t.objective].name,
      animal: ANIMALS[t.animal].name,
      tribe: `${OBJECTIVES[t.objective].name} ${ANIMALS[t.animal].name}`,
      ...summarizePlayers(found, n),
    });
    for (const action_mode of ["normal", "simultaneous"])
      modes.push({
        objective: OBJECTIVES[t.objective].name,
        animal: ANIMALS[t.animal].name,
        tribe: `${OBJECTIVES[t.objective].name} ${ANIMALS[t.animal].name}`,
        action_mode,
        ...summarizePlayers(
          found.filter((p) => p.mode === action_mode),
          n,
        ),
      });
  }
  for (const [id, o] of Object.entries(OBJECTIVES))
    objectives.push({
      objective: o.name,
      ...summarizePlayers(
        samples.filter((p) => p.objective === id),
        n,
      ),
    });
  for (const [id, a] of Object.entries(ANIMALS))
    animals.push({
      animal: a.name,
      ...summarizePlayers(
        samples.filter((p) => p.animal === id),
        n,
      ),
    });
  for (const action_mode of ["normal", "simultaneous"]) {
    for (const [id, o] of Object.entries(OBJECTIVES))
      pooledModes.push({
        dimension: "Objective",
        name: o.name,
        action_mode,
        ...summarizePlayers(
          samples.filter((p) => p.objective === id && p.mode === action_mode),
          n,
        ),
      });
    for (const [id, a] of Object.entries(ANIMALS))
      pooledModes.push({
        dimension: "Animal",
        name: a.name,
        action_mode,
        ...summarizePlayers(
          samples.filter((p) => p.animal === id && p.mode === action_mode),
          n,
        ),
      });
  }
}
assert.equal(long.length, 864);
const matrix = TRIBES.map((t) => {
  const name = `${OBJECTIVES[t.objective].name} ${ANIMALS[t.animal].name}`,
    row = { tribe: name };
  for (const n of counts) {
    const value = long.find((v) => v.tribe === name && v.players === n);
    row[`${n}_players_win_pct`] = value.win_rate_pct;
    row[`${n}_players_appearances`] = value.appearances;
    row[`${n}_players_win_share_pct`] = value.win_share_pct;
  }
  return row;
});
const summary = {
  study: specification.study_id ?? "ultron-2-tribe-balance",
  application: specification.application,
  strategy: specification.strategy,
  date: "2026-12-14",
  games: games.length,
  player_results: rows.length,
  combinations: 144,
  cells: 864,
  metric:
    "win_rate_pct = 100 × (sole + shared victories) / appearances; win_share_pct splits each shared victory equally",
  coverage,
  objectives,
  animals,
  tribes: long,
  limitations: [
    "Each Tribe has only 5–8 appearances at a given player count. Individual Tribe percentages are preliminary and very uncertain.",
    "This measures one frozen Ultron policy using each Tribe, not the best possible human play or a proof of balance.",
    "Controlled legal deals are seat-balanced, rather than an unconditioned sample of randomly dealt games.",
    "Normal random home systems, random Techs, full random Events; half normal turns and half simultaneous turns at every count. Mirrored homes and No Events were not studied.",
    "Mode coverage is balanced overall; an individual Tribe may have unequal normal/simultaneous appearances. The detailed CSV records both.",
    "Wilson intervals describe the binary win-or-shared-victory rate approximately; controlled matchups and players within games are dependent. They are not multiple-comparison-adjusted balance tests.",
    "Shared victories follow the game’s score and Credits tie-break rules. Zero observed wins does not imply a Tribe cannot win.",
  ],
};
writeFileSync(
  join(output, "summary.json"),
  JSON.stringify(summary, null, 2) + "\n",
);
writeFileSync(join(output, "tribe-win-rates.csv"), csv(long));
writeFileSync(join(output, "all-144-tribes.csv"), csv(matrix));
writeFileSync(join(output, "objective-win-rates.csv"), csv(objectives));
writeFileSync(join(output, "animal-win-rates.csv"), csv(animals));
writeFileSync(join(output, "tribes-by-action-mode.csv"), csv(modes));
writeFileSync(join(output, "pooled-by-action-mode.csv"), csv(pooledModes));
writeFileSync(join(output, "games.csv"), csv(games));
writeFileSync(
  join(output, "manifest.json.gz"),
  gzipSync(readFileSync(manifestPath), { level: 9 }),
);
const strengthPath = option("--strength", null),
  strength = strengthPath
    ? JSON.parse(readFileSync(strengthPath, "utf8"))
    : null;
if (strength)
  writeFileSync(
    join(output, "strength-comparison.json"),
    JSON.stringify(strength, null, 2) + "\n",
  );
const strengthFiles = [];
if (strengthPath)
  for (const name of ["strength-games.jsonl.gz", "strength-manifest.json.gz"]) {
    const source = join(dirname(resolve(strengthPath)), name);
    if (existsSync(source)) {
      copyFileSync(source, join(output, name));
      strengthFiles.push(name);
    }
  }
const escape = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const payload = JSON.stringify({
  summary,
  strength,
  objectiveNames: Object.values(OBJECTIVES).map((o) => o.name),
  animalNames: Object.values(ANIMALS).map((a) => a.name),
}).replaceAll("<", "\\u003c");
writeFileSync(
  join(output, "report.html"),
  `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'none'; form-action 'none'">
<title>Space Force — Ultron Tribe balance study</title>
<style>
:root{font-family:system-ui,sans-serif;color:#182431;background:#f3f5f7;font-size:16px}*{box-sizing:border-box}body{margin:0}main{max-width:1400px;margin:auto;padding:24px}h1{font-size:1.8rem;margin:0 0 12px}h2{font-size:1.3rem;margin-top:30px}p{max-width:1000px;line-height:1.55}a{color:#064f9b}label{display:inline-flex;align-items:center;gap:8px;margin:8px 18px 8px 0}select,input,button{font:inherit;padding:8px;border:1px solid #637286;border-radius:6px;background:white;color:#182431}button{cursor:pointer}button:focus-visible,a:focus-visible{outline:3px solid #176fd0;outline-offset:2px}.table-wrap{overflow:auto;max-height:75vh;background:white;border:1px solid #c9d0d9;border-radius:8px}table{border-collapse:separate;border-spacing:0;font-size:14px;width:100%;font-variant-numeric:tabular-nums}th,td{padding:9px 10px;border-bottom:1px solid #dbe0e5;text-align:right;white-space:nowrap}th{position:sticky;top:0;background:#e7edf3;z-index:2;color:#182431}th:first-child,td:first-child{text-align:left}tbody th{left:0;z-index:1;background:#f3f6f9;position:sticky;text-align:left}.heat button{border:0;padding:7px;background:transparent;min-width:74px;width:100%;font-size:14px}.heat td{padding:0}.small{font-size:14px;color:#3e4b5b}.notice{padding:14px 18px;background:#fff5d6;border-left:5px solid #bd7b10;border-radius:6px}.detail{padding:16px;background:white;border:1px solid #9dadc0;border-radius:8px;min-height:105px;margin-top:14px}.columns{display:grid;grid-template-columns:1fr 1fr;gap:18px}.columns .table-wrap{max-height:none}.links{display:flex;gap:10px 24px;flex-wrap:wrap;padding:12px 0}.legend{display:flex;align-items:center;gap:10px;margin:12px 0}.gradient{height:16px;width:220px;background:linear-gradient(90deg,#f5cfa8,#f7f8fa,#acd5f3)}@media(max-width:700px){main{padding:16px}.columns{grid-template-columns:1fr}h1{font-size:1.5rem}}@media print{.table-wrap{max-height:none;overflow:visible}th{position:static}.heat{display:none}body{background:white}}
</style><main>
<h1>Space Force: Ultron v Ultron</h1><p>${games.length.toLocaleString("en-GB")} completed expansion games · ${rows.length.toLocaleString("en-GB")} player results · all 144 Tribes · 2–7 players · 14 December 2026</p>
<p class="notice"><strong>Preliminary balance evidence:</strong> each Tribe appears only 5–8 times at each player count. A high or low cell is a reason to test further, not a balance verdict. Objective and Animal summaries pool twelve combinations and give more useful initial signals. All players use the same frozen ${escape(summary.strategy)} policy.</p>
<div class="links"><a href="all-144-tribes.csv" download>All 144 Tribes — spreadsheet</a><a href="tribe-win-rates.csv" download>Full results and uncertainty — CSV</a><a href="objective-win-rates.csv" download>Objectives — CSV</a><a href="animal-win-rates.csv" download>Animals — CSV</a><a href="tribes-by-action-mode.csv" download>Tribes by action mode — CSV</a><a href="pooled-by-action-mode.csv" download>Objectives/Animals by mode — CSV</a><a href="games.csv" download>Game index — CSV</a><a href="games.jsonl.gz" download>All final boards and commands</a></div>
<h2>Coverage</h2><div class="table-wrap"><table><thead><tr><th>Players</th><th>Games</th><th>Appearances per Tribe</th><th>Normal turns</th><th>Simultaneous turns</th></tr></thead><tbody>${coverage.map((c) => `<tr><td>${c.players}</td><td>${c.games}</td><td>${c.appearances_per_tribe}</td><td>${c.normal_games}</td><td>${c.simultaneous_games}</td></tr>`).join("")}</tbody></table></div>
<h2>Tribe matrix</h2><label>Players <select id="players">${counts.map((n) => `<option>${n}</option>`).join("")}</select></label><label>Measure <select id="measure"><option value="win_rate_pct">Win rate (sole or shared victory)</option><option value="win_share_pct">Win share (ties split equally)</option><option value="objective_completion_pct">Objective completion</option><option value="mean_score">Mean final score</option></select></label>
<p class="small" id="reference"></p><div class="legend small"><span>Below comparison mean</span><span class="gradient" aria-hidden="true"></span><span>Above comparison mean</span></div><div class="table-wrap heat" id="heat"></div><div id="detail" class="detail" aria-live="polite">Select a cell for its sample size, uncertainty, scoring and mode coverage.</div>
<h2>Objectives and Animal Powers</h2><p class="small">These summaries pool all twelve matching Animal Powers or Objectives at the selected player count. The percentages still describe Ultron’s play, with the same matchup and mode limitations.</p><div class="columns"><div><h3>Objectives</h3><div class="table-wrap" id="objectives"></div></div><div><h3>Animal Powers</h3><div class="table-wrap" id="animals"></div></div></div>
<h2>All 144 Tribes, by player count</h2><p class="small">Win rate counts sole and shared victories. n is the number of appearances, not the number of games in the whole study. Select a percentage for details.</p><label>Find a Tribe <input id="filter" type="search" placeholder="e.g. Cautious or Lions"></label><div class="table-wrap" id="all"></div>
${strength ? `<h2>Revised Ultron versus the previous version</h2><p>${escape(strength.description)}</p><div class="table-wrap"><table><thead><tr><th>Players</th><th>Revised-seat games</th><th>Revised win share</th><th>Previous counterfactual win share</th><th>Mean score change</th></tr></thead><tbody>${strength.byCount.map((s) => `<tr><td>${s.players}</td><td>${s.games}</td><td>${s.new_win_share_pct.toFixed(1)}%</td><td>${s.old_win_share_pct.toFixed(1)}%</td><td>${s.mean_score_delta.toFixed(2)}</td></tr>`).join("")}</tbody></table></div><p class="small">Comparison games are separate from the all-Ultron balance corpus. These samples cannot guarantee better play in every matchup.</p>` : ""}
<h2>Method and limitations</h2><p>Legal, controlled card deals give each Tribe exactly one appearance in every seat per 144-game block. Objective and Animal cards never repeat within a game. Games use normal random home systems, random Techs and full random Events; half use normal turns and half simultaneous turns. All commands pass the ordinary rules engine. Every completed game is replayed and its final-state digest checked. Invalid games are not silently discarded.</p><p>Win rate = (sole wins + shared wins) / appearances. Win share divides a shared victory equally between its winners; its equal-performance reference is 1 / player count. The ordinary game’s final score and Credits tie-break determine the winners. Objective success is checked only at final scoring. The corpus contains synthetic offline playtests, not human or live-game records.</p><ul>${summary.limitations.map((l) => `<li>${escape(l)}</li>`).join("")}</ul><p>See README.md and the compressed manifest for seeds, source hashes, replay instructions and the full study schedule. No expansion changes have been merged into the live game.</p>
</main><script>
const data=${payload}, s=data.summary, names=data.objectiveNames, animals=data.animalNames;
const el=id=>document.getElementById(id), fmt=(n,d=1)=>n===null?'—':n.toFixed(d), esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const selected=()=>Number(el('players').value), metric=()=>el('measure').value;
function color(value,mean,measure){if(value===null)return 'white';const scale=measure==='mean_score'?8:measure==='objective_completion_pct'?45:Math.max(15,mean);const delta=Math.max(-1,Math.min(1,(value-mean)/scale));return delta>=0?'hsl(205 65% '+(98-delta*20)+'%)':'hsl(30 75% '+(98+delta*20)+'%)'}
function details(row){el('detail').innerHTML='<strong>'+esc(row.tribe)+' · '+row.players+' players</strong><br>Win rate '+fmt(row.win_rate_pct)+'% ('+row.sole_wins+' sole, '+row.shared_wins+' shared / '+row.appearances+' appearances). Win share '+fmt(row.win_share_pct)+'%.<br>Approximate 95% Wilson interval for win rate: '+fmt(row.win_wilson95_low_pct)+'–'+fmt(row.win_wilson95_high_pct)+'%. Objective completed '+fmt(row.objective_completion_pct)+'%. Mean score '+fmt(row.mean_score,2)+' (range '+row.min_score+'–'+row.max_score+').<br>Normal-turn appearances: '+row.normal_appearances+'; simultaneous: '+row.simultaneous_appearances+'. Small samples: zero wins does not mean impossible to win.'}
function bind(container){el(container).querySelectorAll('[data-cell]').forEach(b=>b.onclick=()=>details(s.tribes[Number(b.dataset.cell)]))}
function button(row){const index=s.tribes.indexOf(row),value=row[metric()];return '<button data-cell="'+index+'" aria-label="'+esc(row.tribe)+', '+row.players+' players, '+fmt(value)+'">'+fmt(value)+(metric()==='mean_score'?'':'%')+'<br><small>n='+row.appearances+'</small></button>'}
function summaryTable(rows,key){const chosen=rows.filter(r=>r.players===selected()).sort((a,b)=>b[metric()]-a[metric()]||a[key].localeCompare(b[key]));return '<table><thead><tr><th>'+key+'</th><th>'+esc(el('measure').selectedOptions[0].textContent)+'</th><th>n</th></tr></thead><tbody>'+chosen.map(r=>'<tr><td>'+esc(r[key])+'</td><td>'+fmt(r[metric()])+(metric()==='mean_score'?'':'%')+'</td><td>'+r.appearances+'</td></tr>').join('')+'</tbody></table>'}
function render(){const n=selected(),m=metric(),rows=s.tribes.filter(r=>r.players===n),mean=rows.reduce((a,r)=>a+r[m],0)/rows.length;el('reference').textContent=m==='win_share_pct'?'Equal win-share reference: '+fmt(100/n)+'%.':m==='win_rate_pct'?'Win rate includes shared victories. Equal win-share reference (ties split): '+fmt(100/n)+'%.':'Comparison mean for this count: '+fmt(mean)+(m==='mean_score'?' points.':'%.');el('heat').innerHTML='<table><thead><tr><th>Objective / Animal</th>'+animals.map(a=>'<th>'+esc(a)+'</th>').join('')+'</tr></thead><tbody>'+names.map(o=>'<tr><th scope="row">'+esc(o)+'</th>'+animals.map(a=>{const r=rows.find(r=>r.objective===o&&r.animal===a);return '<td style="background:'+color(r[m],mean,m)+'">'+button(r)+'</td>'}).join('')+'</tr>').join('')+'</tbody></table>';bind('heat');el('objectives').innerHTML=summaryTable(s.objectives,'objective');el('animals').innerHTML=summaryTable(s.animals,'animal');renderAll()}
function renderAll(){const filter=el('filter').value.toLowerCase(),ns=[2,3,4,5,6,7];el('all').innerHTML='<table><thead><tr><th>Tribe</th>'+ns.map(n=>'<th>'+n+' players</th>').join('')+'</tr></thead><tbody>'+names.flatMap(o=>animals.map(a=>o+' '+a)).filter(t=>t.toLowerCase().includes(filter)).map(t=>'<tr><th scope="row">'+esc(t)+'</th>'+ns.map(n=>{const r=s.tribes.find(r=>r.tribe===t&&r.players===n);return '<td><button data-cell="'+s.tribes.indexOf(r)+'">'+fmt(r.win_rate_pct)+'% <small>(n='+r.appearances+')</small></button></td>'}).join('')+'</tr>').join('')+'</tbody></table>';bind('all')}
el('players').onchange=render;el('measure').onchange=render;el('filter').oninput=renderAll;render();
</script></html>`,
);
const readme = `# ${summary.strategy} expansion balance study\n\n${games.length} completed all-Ultron games; ${rows.length} player results; 144 Tribes at each of 2–7 players. Application ${summary.application}, strategy ${summary.strategy}, 14 December 2026.\n\nOpen report.html locally. all-144-tribes.csv is the requested 144-row table by player count. tribe-win-rates.csv has 864 rows with denominators, sole/shared wins, win share, approximate Wilson intervals, Objective success, scores and mode coverage. The Objective/Animal CSVs pool twelve combinations each. games.csv indexes every game. The action-mode CSVs separate normal and simultaneous play; an unobserved mode/Tribe cell is blank, never a false zero-percent result.\n\n${summary.limitations.map((l) => "- " + l).join("\n")}\n\nThe manifest fixes the legal deals, seat-balanced schedule, independent map/Tech/Event seeds, modes and compiled source SHA-256 hashes. games.jsonl.gz is gzip-compressed JSON Lines, one complete record per game, with controlled-deal metadata, commands, the full final game state (board, players, scores and winners), and final-state digest. These are study fixtures, not ordinary importable game exports. No hidden engine information is passed to the AI.\n\nReproduce from this expansion branch:\n\n    npm ci\n    npm exec -- tsc -p tsconfig.tests.json\n    gunzip -c ${specification.study_id?.startsWith("cards-") ? `catalog/expansion/${specification.study_id}-manifest.json.gz` : "catalog/expansion/ultron-2/manifest.json.gz"} > work/tribe-manifest.json\n    node scripts/tribe-selfplay.mjs --manifest work/tribe-manifest.json --output work/reproduced --workers 2\n\nThe runner checks policy hashes, validates every command and rocket invariant, and replays each completed game. CI uses --keep-going to expose all failures in a sweep, still returns failure, and preserves every failing case; complete reports require every predeclared case to finish. It stops and preserves a failed case rather than dropping it. Resume checks source hashes and settings before reusing completed records. The study-only history optimization is tested for exact equality with the ordinary engine, including full-game command journals/logs. The study harness uses the ordinary versioned engine and rule validation.\n\nControlled dealing is implemented only in scripts/lib/tribe-study.mjs. Random in-game dealing remains unchanged. Every game has unique Objectives and Animals, exactly as a legal without-replacement deal requires.\n\nThe separate strength comparison rotates one revised Ultron through every seat against frozen Ultron-1 opponents, alongside an all-Ultron-1 counterfactual for the same deal and seed. Both policies receive the same narrow public-information corrections for Chameleon production (the power slot spends a Reserve rocket before production) and the requirement to choose Flexibility’s performed action before submitting an action payload. These corrections are not counted as strategic improvements. A stale Chameleon prompt with no Reserve rocket is skipped legally by both versions. Comparison and development games are excluded from the balance tables.\n\nThe expansion remains offline on expansion/offline. HAL, Skynet and live v3.0.0 are unchanged.\n`;
writeFileSync(join(output, "README.md"), readme);
const checksum = (path) =>
  createHash("sha256")
    .update(readFileSync(join(output, path)))
    .digest("hex");
writeFileSync(
  join(output, "SHA256SUMS.txt"),
  [
    "report.html",
    "README.md",
    "summary.json",
    "tribe-win-rates.csv",
    "all-144-tribes.csv",
    "objective-win-rates.csv",
    "animal-win-rates.csv",
    "games.csv",
    "tribes-by-action-mode.csv",
    "pooled-by-action-mode.csv",
    "manifest.json.gz",
    "games.jsonl.gz",
    ...(strength ? ["strength-comparison.json"] : []),
    ...strengthFiles,
  ]
    .map((path) => `${checksum(path)}  ${path}`)
    .join("\n") + "\n",
);
console.log(
  JSON.stringify({
    output,
    games: games.length,
    players: rows.length,
    cells: long.length,
    coverage: coverage.map((c) => ({
      players: c.players,
      games: c.games,
      appearances: c.appearances_per_tribe,
    })),
  }),
);
