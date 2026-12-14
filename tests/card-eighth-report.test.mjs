import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import { JSDOM } from "jsdom";
import { objectiveProgress } from "../work/compiled/tribes.js";
const root = new URL("../catalog/expansion/cards-8/", import.meta.url);
const json = (name) => JSON.parse(readFileSync(new URL(name, root)));
const sha = (value) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");

test("eighth card revision report covers every matched game and all 864 Tribe/count cells, with raw evidence for each result", () => {
  const summary = json("summary.json"),
    comparison = json("comparison.json");
  assert.equal(summary.games, 1440);
  assert.equal(summary.application, "3.0.0-expansion.13");
  assert.equal(summary.strategy, "ultron-2-cards-8");
  assert.equal(summary.player_results, 5472);
  assert.equal(summary.tribes.length, 864);
  assert.equal(comparison.matched_game_pairs, 1440);
  assert.equal(comparison.baseline_study, "cards-7");
  assert.equal(comparison.current_study, "cards-8");
  assert.equal(comparison.overall.change,0);
  for(const row of comparison.cards) assert.equal(row.change_pp,0);
  assert.match(comparison.interpretation.join(" "),/does not choose|never chooses/);
  assert.equal(comparison.unaffected_control_games.count, 1440);
  assert.equal(comparison.unaffected_control_games.identical_commands_and_final_states, 1440);
  const manifest = JSON.parse(
    gunzipSync(readFileSync(new URL("manifest.json.gz", root))),
  );
  const original = JSON.parse(
    gunzipSync(readFileSync("catalog/expansion/cards-7/manifest.json.gz")),
  );
  const before = new Map(original.cases.map((c) => [c.id, c]));
  const counts = new Map(),
    lionTechs = new Map(),
    lionPerformance = new Map(),
    seen = new Set();
  const corpus = gunzipSync(
    readFileSync(new URL("games.jsonl.gz", root)),
  ).toString();
  for (const line of corpus.trim().split("\n")) {
    const r = JSON.parse(line),
      g = r.final;
    assert.equal(g.phase, "finished");
    assert.equal(g.config.dolphinArtwork, "three-planets");
    const dolphin = g.systems.find((s) => s.role === "dolphin");
    if (dolphin) {
      assert.equal(dolphin.template, "system.dolphin-v2");
      assert.ok(
        dolphin.planets.slice(0, 3).every((p) => p.capacity === 1 && !p.home),
      );
    }
    assert.equal(g.content, "tribes-objectives-powers-9");
    assert.equal(g.engine, "2.0.0-expansion.9");
    assert.equal(sha(g), r.result.digest);
    assert.deepEqual(r.sourceHashes, manifest.sourceHashes);
    assert.equal(seen.has(r.c.id), false);
    seen.add(r.c.id);
    const { lionRotation } = r.c;
    assert.deepEqual(r.c, before.get(r.c.id));
    assert.equal(r.commands.length, g.revision);
    assert.ok(
      Math.abs(r.result.players.reduce((n, p) => n + p.winShare, 0) - 1) < 1e-9,
    );
    for (const p of r.result.players) {
      assert.equal(p.objectiveMet, objectiveProgress(g, p.player).met);
      assert.equal(p.score, g.scores[p.player].total);
      assert.equal(p.win, g.winners.includes(p.player));
      const k = `${p.objective}/${p.animal}/${r.c.count}`,
        row = counts.get(k) ?? { n: 0, win: 0, share: 0 };
      row.n++;
      row.win += Number(p.win);
      row.share += p.winShare;
      counts.set(k, row);
      if (p.animal === "lions") {
        assert.equal(g.players[p.player].tribe.lionMarkers, 3);
        const t = g.players[p.player].tribe.lionTech,
          key = `${r.c.count}/${t}`;
        lionTechs.set(key, (lionTechs.get(key) ?? 0) + 1);
        const perf = lionPerformance.get(key) ?? { n: 0, share: 0, score: 0 };
        perf.n++;
        perf.share += p.winShare;
        perf.score += p.score;
        lionPerformance.set(key, perf);
        assert.ok([0, 1, 2].includes(lionRotation));
        assert.equal(g.config.ultronLionRotation, lionRotation);
      }
    }
  }
  assert.equal(seen.size, 1440);
  assert.equal(counts.size, 864);
  for (const row of summary.tribes) {
    const actual = counts.get(
      `${row.objective.toLowerCase()}/${row.animal.toLowerCase()}/${row.players}`,
    );
    assert.equal(actual.n, row.appearances);
    assert.ok(
      Math.abs(row.win_rate_pct - (100 * actual.win) / actual.n) < 1e-9,
    );
    assert.ok(
      Math.abs(row.win_share_pct - (100 * actual.share) / actual.n) < 1e-9,
    );
  }
  for (const n of [2, 3, 4, 5, 6, 7]) {
    const rows = comparison.lions.filter(
      (r) => r.players === n && r.version === "revised",
    );
    assert.equal(
      rows.reduce((s, r) => s + r.selections, 0),
      rows[0].lion_appearances,
    );
    for (const r of rows) {
      assert.equal(r.selections, lionTechs.get(`${n}/${r.tech}`));
      if (
        ["tech.government-incentives", "tech.frontier-pioneer"].includes(r.tech)
      )
        assert.ok(r.selections <= Math.floor(r.lion_appearances / 3));
    }
  }
  for (const row of comparison.lions_by_starting_tech.filter(
    (r) => r.version === "revised",
  )) {
    const actual = lionPerformance.get(`${row.players}/${row.tech}`);
    assert.equal(row.appearances, actual.n);
    assert.ok(
      Math.abs(row.win_share_pct - (100 * actual.share) / actual.n) < 1e-8,
    );
    assert.ok(Math.abs(row.mean_score - actual.score / actual.n) < 1e-8);
  }
  for (const line of readFileSync(new URL("SHA256SUMS.txt", root), "utf8")
    .trim()
    .split("\n")) {
    const [hash, file] = line.split("  ");
    assert.equal(
      createHash("sha256")
        .update(readFileSync(new URL(file, root)))
        .digest("hex"),
      hash,
      file,
    );
  }
});

test("eighth card revision standalone report displays all Tribes and links its before/after comparison without network requests", () => {
  let requests = 0;
  const dom = new JSDOM(readFileSync(new URL("report.html", root), "utf8"), {
    runScripts: "dangerously",
    url: "file:///cards-8/report.html",
    beforeParse(w) {
      w.fetch = () => {
        requests++;
        throw Error("Offline report request");
      };
    },
  });
  try {
    const d = dom.window.document;
    assert.equal(d.querySelectorAll("#all tbody tr").length, 144);
    for (let n = 2; n <= 7; n++) {
      d.querySelector("#players").value = String(n);
      d.querySelector("#players").dispatchEvent(new dom.window.Event("change"));
      assert.equal(d.querySelectorAll("#heat [data-cell]").length, 144);
    }
    assert.ok(d.querySelector('a[href="comparison.html"]'));
    assert.ok(d.querySelector('a[href="earlier-card-changes.html"]'));
    assert.equal(json("baseline/comparison.json").baseline_study,"cards-6");
    assert.equal(json("baseline/comparison.json").current_study,"cards-7");
    assert.equal(requests, 0);
    const staticHtml = readFileSync(new URL("comparison.html", root), "utf8");
    assert.equal(/<script/i.test(staticHtml), false);
    assert.match(staticHtml, /1,440/);
  } finally {
    dom.window.close();
  }
});


test("eight-cohort history and twelve-card rankings retain count weighting, sample sizes and the predeclared combined measure", () => {
  const h = json("history-comparison.json"), s = json("summary.json");
  assert.equal(h.history.length, 8);
  assert.deepEqual(h.history.map(r => r.application), ["3.0.0-expansion.5", "3.0.0-expansion.6", "3.0.0-expansion.7", "3.0.0-expansion.8", "3.0.0-expansion.10", "3.0.0-expansion.11", "3.0.0-expansion.12", "3.0.0-expansion.13"]);
  assert.equal(h.fertile.length, 48);
  assert.equal(h.fleet_objectives.length, 96);
  assert.equal(h.wealthy.length,48);
  for(const row of h.wealthy.filter(r=>r.study==="cards-8")) {
    assert.equal(row.credits_required,6);
    const cell=s.objectives.find(r=>r.objective==="Wealthy" && r.players===row.players);
    assert.ok(Math.abs(cell.objective_completion_pct-row.objective_completion_pct)<1e-9);
    assert.ok(Math.abs(cell.win_share_pct-row.win_share_pct)<1e-9);
  }
  const audit=json("elephant-migration-audit.json");
  const uses=audit.rows.filter(r=>r.application==="3.0.0-expansion.13");
  assert.equal(uses.length,6);
  assert.equal(uses.reduce((n,r)=>n+r.elephant_appearances,0),456);
  for(const row of uses) {
    assert.equal(row.immunity_uses,0);
    assert.equal(row.duplicate_uses,row.duplicate_as_selector+row.duplicate_as_nonselector);
    assert.equal(row.duplicate_uses,row.extra_redistributions_applied+row.extra_redistributions_declined_after_use);
    assert.equal(row.power_decisions_offered+row.no_power_decision,row.migration_selected_games);
    assert.equal(row.power_declined+row.power_uses,row.power_decisions_offered);
  }
  const fleet=h.fleet_objectives.filter(r=>r.study==="cards-8");
  assert.equal(fleet.length,12);
  for(const row of fleet) {
    assert.equal(row.ships_threshold,8);
    const cell=s.objectives.find(r=>r.objective===row.objective && r.players===row.players);
    assert.ok(Math.abs(cell.objective_completion_pct-row.objective_completion_pct)<1e-9);
    assert.ok(Math.abs(cell.win_share_pct-row.win_share_pct)<1e-9);
  }
  for (const r of h.history) assert.ok(Math.abs(r.combined_deviation_pct - (r.objectives_deviation_pct + r.animals_deviation_pct) / 2) < 1e-10);
  for (const [dimension, key, field] of [["Objectives", "objectives", "objective"], ["Animals", "animals", "animal"]]) {
    const rows = h.rankings.filter(r => r.dimension === dimension);
    assert.equal(rows.length, 12);
    assert.equal(new Set(rows.map(r => r.name)).size, 12);
    assert.ok(Math.abs(rows.reduce((n,r) => n + r.relative_to_expected_pct, 0)) < 1e-9);
    for (let i=0;i<rows.length;i++) {
      const row = rows[i];
      const cells = s[key].filter(r => r[field] === row.name);
      assert.equal(cells.length,6);
      assert.equal(row.appearances,456);
      const score = cells.reduce((v,r) => v + r.win_share_pct*r.players-100,0)/6;
      assert.ok(Math.abs(score-row.relative_to_expected_pct)<1e-9);
      if (i) assert.ok(rows[i-1].relative_to_expected_pct >= row.relative_to_expected_pct);
    }
  }
  for (const row of h.fertile.filter(r => r.study === "cards-8")) {
    assert.equal(row.settlements_per_system,4);
    assert.equal(row.systems_required,3);
    const cell = s.objectives.find(r => r.objective === "Fertile" && r.players === row.players);
    assert.ok(Math.abs(cell.objective_completion_pct-row.objective_completion_pct)<1e-9);
    assert.ok(Math.abs(cell.win_share_pct-row.win_share_pct)<1e-9);
  }
  const page=readFileSync(new URL("history-comparison.html",root),"utf8");
  assert.equal(/<script/i.test(page),false);
  assert.match(page,/Fertile/);
  assert.match(page,/card-rankings.csv/);
});
