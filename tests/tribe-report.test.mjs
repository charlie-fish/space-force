import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import { JSDOM } from "jsdom";
import {
  OBJECTIVE_IDS,
  ANIMAL_IDS,
  objectiveProgress,
} from "../work/compiled/tribes.js";

const root = new URL("../catalog/expansion/ultron-2/", import.meta.url);
test("archived Tribe rates cover every combination/count and agree with all retained final games", () => {
  const summary = JSON.parse(readFileSync(new URL("summary.json", root))),
    text = gunzipSync(readFileSync(new URL("games.jsonl.gz", root))).toString(
      "utf8",
    ),
    rows = summary.tribes;
  assert.equal(summary.games, 1440);
  assert.equal(summary.player_results, 5472);
  assert.equal(rows.length, 864);
  assert.equal(new Set(rows.map((r) => `${r.tribe}/${r.players}`)).size, 864);
  const counts = new Map(),
    shares = new Map();
  let matches = 0,
    players = 0;
  for (const line of text.trim().split("\n")) {
    const r = JSON.parse(line),
      g = r.final;
    assert.equal(g.phase, "finished");
    assert.equal(g.initialEventCards, r.c.count <= 3 ? 10 : 8);
    const selected = r.commands
      .filter((m) => m.command.type === "selectEvent")
      .map((m) => m.command.event);
    const at = selected.indexOf("event.ragnarok");
    const shortened = at >= 0 && at < selected.length - 1;
    assert.equal(g.roundLimit, (r.c.count <= 3 ? 6 : 5) - Number(shortened));
    assert.equal(
      createHash("sha256").update(JSON.stringify(g)).digest("hex"),
      r.result.digest,
    );
    assert.ok(r.commands.length > 0);
    for (const p of r.result.players) {
      assert.ok(OBJECTIVE_IDS.includes(p.objective));
      assert.ok(ANIMAL_IDS.includes(p.animal));
      assert.equal(p.win, g.winners.includes(p.player));
      assert.equal(p.objectiveMet, objectiveProgress(g, p.player).met);
      assert.equal(p.score, g.scores[p.player].total);
      const key = `${p.objective}/${p.animal}/${r.c.count}`,
        value = counts.get(key) ?? { n: 0, wins: 0, share: 0 };
      value.n++;
      value.wins += Number(p.win);
      value.share += p.winShare;
      counts.set(key, value);
      shares.set(r.c.count, (shares.get(r.c.count) ?? 0) + p.winShare);
      players++;
    }
    matches++;
  }
  assert.equal(matches, summary.games);
  assert.equal(players, summary.player_results);
  for (const row of rows) {
    const observed = counts.get(
      `${row.objective.toLowerCase()}/${row.animal.toLowerCase()}/${row.players}`,
    );
    assert.ok(observed);
    assert.equal(row.appearances, observed.n);
    assert.ok(
      Math.abs(row.win_rate_pct - (observed.wins * 100) / observed.n) < 1e-8,
    );
    assert.ok(
      Math.abs(row.win_share_pct - (observed.share * 100) / observed.n) < 1e-8,
    );
  }
  for (const c of summary.coverage)
    assert.ok(Math.abs(shares.get(c.players) - c.games) < 1e-8);
});

test("standalone report presents all 144 Tribes, filters and changes heatmaps without any fetch", () => {
  const html = readFileSync(new URL("report.html", root), "utf8");
  let requests = 0;
  const dom = new JSDOM(html, {
    runScripts: "dangerously",
    url: "file:///balance/report.html",
    beforeParse(window) {
      window.fetch = () => {
        requests++;
        throw Error("Report must be standalone");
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
      const button = d.querySelector("#heat [data-cell]");
      button.click();
      assert.match(
        d.querySelector("#detail").textContent,
        new RegExp(`${n} players`),
      );
    }
    d.querySelector("#filter").value = "Lions";
    d.querySelector("#filter").dispatchEvent(new dom.window.Event("input"));
    assert.equal(d.querySelectorAll("#all tbody tr").length, 12);
    d.querySelector("#measure").value = "objective_completion_pct";
    d.querySelector("#measure").dispatchEvent(new dom.window.Event("change"));
    assert.equal(d.querySelectorAll("#objectives tbody tr").length, 12);
    assert.equal(d.querySelectorAll("#animals tbody tr").length, 12);
    assert.equal(requests, 0);
  } finally {
    dom.window.close();
  }
});
