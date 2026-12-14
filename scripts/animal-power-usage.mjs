import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { Worker, isMainThread, parentPort } from "node:worker_threads";
import { applyCommand, canMove, system } from "../work/compiled/engine.js";
import { actionView } from "../work/compiled/simultaneous.js";
import { CARD_MAP } from "../work/compiled/content.js";
import { createStudyGame, digest } from "./lib/tribe-study.mjs";
import { csv } from "./lib/tribe-statistics.mjs";

const add = (obj, key, n = 1) => (obj[key] = (obj[key] ?? 0) + n);
const sum = (obj) => Object.values(obj ?? {}).reduce((a, b) => a + b, 0);

function hareUsage(r) {
  const hare = r.final.players.find((p) => p.tribe.animal === "hares").id;
  const result = {
    game: r.c.id,
    player: hare,
    players: r.c.count,
    mode: r.c.actionMode,
    moves: 0,
    power_moves: 0,
    source_transfers: 0,
    power_source_transfers: 0,
    ships_sent: 0,
    power_ships_sent: 0,
  };
  let g = createStudyGame(r.c);
  for (const m of r.commands) {
    const view = actionView(g, m.actor),
      c = m.command;
    // Identical engine input to studyStep, without reattaching irrelevant
    // histories. Every final-state digest is checked against the saved game.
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
    const moves = next.log.filter(
      (l) => l.player === hare && /^Moved [1-9]\d* Ship/.test(l.text),
    );
    if (moves.length) {
      assert.equal(
        m.actor,
        hare,
        `Deferred movement needs attribution: ${r.c.id}`,
      );
      assert.equal(moves.length, 1);
      assert.ok(c.sources && sum(c.sources) > 0);
      const target =
        c.type === "resolve"
          ? c.system
          : (view.pending?.system ?? view.context?.system);
      assert.ok(target);
      const to = system(view, target),
        without = {
          ...view,
          players: view.players.map((p) =>
            p.id === hare
              ? { ...p, tribe: { ...p.tribe, animal: undefined } }
              : p,
          ),
        };
      let needed = false;
      result.moves++;
      for (const [id, n] of Object.entries(c.sources))
        if (n) {
          const from = system(view, id);
          assert.ok(canMove(view, hare, from, to));
          result.source_transfers++;
          result.ships_sent += n;
          if (!canMove(without, hare, from, to)) {
            needed = true;
            result.power_source_transfers++;
            result.power_ships_sent += n;
          }
        }
      if (needed) result.power_moves++;
    }
    g = next;
  }
  assert.equal(digest(g), r.result.digest);
  return result;
}

if (!isMainThread) {
  parentPort.on("message", (r) => {
    try {
      parentPort.postMessage({ result: hareUsage(r) });
    } catch (error) {
      parentPort.postMessage({ error: error.stack, id: r.c.id });
    }
  });
} else {
  const output = process.argv[2] ?? "work/animal-power-usage";
  mkdirSync(output, { recursive: true });
  const records = gunzipSync(
    readFileSync("catalog/expansion/ultron-2/games.jsonl.gz"),
  )
    .toString("utf8")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
  assert.equal(records.length, 1440);
  const observations = [],
    elephantEvents = {},
    chameleonActions = {},
    hareGames = [];
  for (const r of records) {
    let activeEvent = null;
    const decisions = {};
    for (const p of r.final.players)
      decisions[p.id] = {
        minks_uses: 0,
        minks_prompts: 0,
        minks_credits: 0,
        minks_amounts: {},
        pangolins_uses: 0,
        pangolins_prompts: 0,
        elephant_uses: 0,
      };
    for (const { actor, command: c } of r.commands) {
      if (c.type === "selectEvent") activeEvent = c.event;
      if (c.type !== "animal") continue;
      const p = r.final.players[actor],
        a = p.tribe.animal,
        d = decisions[actor];
      if (a === "elephants" && !c.skip && c.mode && c.mode !== "normal") {
        assert.ok(activeEvent);
        const key = `${r.c.count}/${activeEvent}/${c.mode}`;
        elephantEvents[key] ??= {
          players: r.c.count,
          event: CARD_MAP[activeEvent].title,
          event_id: activeEvent,
          mode: c.mode,
          uses: 0,
        };
        elephantEvents[key].uses++;
        d.elephant_uses++;
      }
      if (a === "minks") {
        const amount = c.skip ? 0 : (c.amount ?? 3);
        d.minks_prompts++;
        add(d.minks_amounts, amount);
        if (amount > 0) {
          d.minks_uses++;
          d.minks_credits += amount;
        }
      }
      if (a === "pangolins") {
        d.pangolins_prompts++;
        if (!c.skip && c.planet) d.pangolins_uses++;
      }
    }
    for (const p of r.final.players) {
      const a = p.tribe.animal,
        d = decisions[p.id];
      const row = {
        game: r.c.id,
        player: p.id,
        players: r.c.count,
        mode: r.c.actionMode,
        animal: a,
        uses: 0,
        ...d,
      };
      if (["chameleons", "newts", "elephants"].includes(a))
        row.uses = p.tribe.tokens;
      if (a === "chameleons") {
        assert.equal(p.tribe.tokens, p.tribe.actions.length);
        row.actions = p.tribe.actions;
        for (const action of row.actions)
          add(chameleonActions, `${r.c.count}/${action}`);
      }
      if (a === "elephants") assert.equal(row.uses, d.elephant_uses);
      if (a === "minks") row.uses = d.minks_uses;
      if (a === "pangolins") row.uses = d.pangolins_uses;
      if (a === "tortoises") {
        row.sparkly = {
          reserve: 0,
          ships: 0,
          settlements: 0,
          credits: 0,
          tech: 0,
          invested: 0,
        };
        for (const [zone, n] of Object.entries(p.sparkly))
          add(row.sparkly, zone.split(":")[0], n);
        assert.equal(sum(row.sparkly), 5);
      }
      observations.push(row);
    }
    if (r.final.players.some((p) => p.tribe.animal === "hares"))
      hareGames.push(r);
  }
  const queue = [...hareGames],
    hares = [];
  let completed = 0;
  await Promise.all(
    Array.from(
      { length: 2 },
      () =>
        new Promise((done, reject) => {
          const worker = new Worker(new URL(import.meta.url));
          const next = () => {
            const game = queue.shift();
            if (!game) {
              worker.terminate().then(done, reject);
              return;
            }
            worker.postMessage(game);
          };
          worker.on("message", (m) => {
            if (m.error) {
              worker.terminate();
              reject(Error(m.id + "\n" + m.error));
              return;
            }
            hares.push(m.result);
            completed++;
            if (completed % 50 === 0)
              console.log(
                JSON.stringify({
                  hare_games_replayed: completed,
                  total: hareGames.length,
                }),
              );
            next();
          });
          worker.on("error", reject);
          next();
        }),
    ),
  );
  assert.equal(hares.length, 456);
  for (const h of hares) {
    const row = observations.find(
      (p) => p.game === h.game && p.player === h.player,
    );
    row.uses = h.power_moves;
    row.hare = h;
  }
  const animals = [
    "chameleons",
    "elephants",
    "hares",
    "minks",
    "newts",
    "pangolins",
  ];
  const summaries = [],
    tortoises = [];
  for (const players of [2, 3, 4, 5, 6, 7, "all"]) {
    const relevant = observations.filter(
      (r) => players === "all" || r.players === players,
    );
    for (const animal of animals) {
      const rows = relevant.filter((r) => r.animal === animal),
        uses = rows.reduce((n, r) => n + r.uses, 0),
        used = rows.filter((r) => r.uses > 0).length;
      const distribution = {};
      for (const r of rows) add(distribution, r.uses);
      const row = {
        players,
        animal,
        appearances: rows.length,
        used_at_least_once: used,
        used_pct: (used * 100) / rows.length,
        total_uses: uses,
        mean_uses: uses / rows.length,
        distribution,
      };
      if (animal === "minks") {
        row.prompts = rows.reduce((n, r) => n + r.minks_prompts, 0);
        row.credits = rows.reduce((n, r) => n + r.minks_credits, 0);
        row.amounts = {};
        for (const r of rows)
          for (const [k, n] of Object.entries(r.minks_amounts))
            add(row.amounts, k, n);
      }
      if (animal === "pangolins")
        row.prompts = rows.reduce((n, r) => n + r.pangolins_prompts, 0);
      if (animal === "hares")
        for (const key of [
          "moves",
          "source_transfers",
          "power_source_transfers",
          "ships_sent",
          "power_ships_sent",
        ])
          row[key] = rows.reduce((n, r) => n + r.hare[key], 0);
      summaries.push(row);
    }
    const rows = relevant.filter((r) => r.animal === "tortoises"),
      locations = {};
    for (const r of rows)
      for (const [k, n] of Object.entries(r.sparkly)) add(locations, k, n);
    const total = rows.length * 5;
    assert.equal(sum(locations), total);
    tortoises.push({
      players,
      appearances: rows.length,
      total_rockets: total,
      locations,
      percentages: Object.fromEntries(
        Object.entries(locations).map(([key, n]) => [key, (n * 100) / total]),
      ),
    });
  }
  const data = {
    cohort:
      "Final 1,440 all-Ultron games, excluding development and mixed-version comparisons",
    games: 1440,
    animal_appearances: 456,
    definitions: {
      chameleons:
        "Confirmed permanent card-slot use; actions identify replacement actions, not the normal slot spent",
      elephants: "Paid apply/ignore choices; normal/skip consumes no slot",
      hares:
        "A movement execution with Ships that includes at least one source route illegal if only Hares' power is disabled; warps and other active permissions remain",
      minks:
        "Positive Credit claims; zero claims are declined/unfunded opportunities",
      newts: "Confirmed permanent redirect-slot uses",
      pangolins: "Accepted non-skip reward choices selecting a planet",
      tortoises:
        "Each of all five sparkly rockets, including Credits and any other non-board locations",
    },
    summaries,
    chameleonActions,
    elephantEvents: Object.values(elephantEvents),
    tortoises,
    observations,
  };
  writeFileSync(`${output}/usage.json`, JSON.stringify(data, null, 2) + "\n");
  const flat = summaries.map(({ distribution, amounts, ...r }) => ({
    ...r,
    distribution: JSON.stringify(distribution),
    amounts: amounts ? JSON.stringify(amounts) : "",
  }));
  writeFileSync(
    `${output}/power-usage.csv`,
    csv(flat, [...new Set(flat.flatMap(Object.keys))]),
  );
  writeFileSync(
    `${output}/elephant-events.csv`,
    csv(Object.values(elephantEvents)),
  );
  writeFileSync(
    `${output}/tortoise-locations.csv`,
    csv(
      tortoises.map((r) => ({
        players: r.players,
        appearances: r.appearances,
        total_rockets: r.total_rockets,
        ...Object.fromEntries(
          Object.entries(r.locations).map(([k, n]) => [`${k}_count`, n]),
        ),
        ...Object.fromEntries(
          Object.entries(r.percentages).map(([k, n]) => [`${k}_pct`, n]),
        ),
      })),
    ),
  );
  console.log(
    JSON.stringify({
      output,
      summaries: summaries.filter((r) => r.players === "all"),
      tortoises: tortoises.at(-1),
    }),
  );
}
