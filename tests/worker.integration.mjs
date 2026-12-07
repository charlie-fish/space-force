import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import worker from "../dist/server/index.js";
import artwork from "../src/art-data.json" with { type: "json" };

// Run the actual deployment bundle with D1's statement/batch API. Schema is
// applied separately, matching hosted migration ownership rather than requests.
test("the built Worker serves cached assets and uses the migrated D1 binding for protected game transactions", async () => {
  const database = new DatabaseSync(":memory:");
  for (const migration of [
    "0000_online",
    "0001_word_codes",
    "0002_legacy_code_aliases",
  ])
    database.exec(
      readFileSync(
        new URL(`../drizzle/${migration}.sql`, import.meta.url),
        "utf8",
      ),
    );
  let inRequest = false;
  const DB = {
    prepare(sql) {
      assert.ok(
        !inRequest || !/^\s*(CREATE|ALTER|DROP)\b/i.test(sql),
        "Requests must not create schema",
      );
      return {
        values: [],
        bind(...values) {
          this.values = values;
          return this;
        },
        async all() {
          const stmt = database.prepare(sql);
          if (stmt.columns().length)
            return {
              results: stmt.all(...this.values),
              meta: {
                changes: Number(
                  database.prepare("SELECT changes() AS n").get().n,
                ),
              },
            };
          return {
            results: [],
            meta: { changes: Number(stmt.run(...this.values).changes) },
          };
        },
      };
    },
    async batch(statements) {
      database.exec("BEGIN IMMEDIATE");
      try {
        const results = [];
        for (const stmt of statements) results.push(await stmt.all());
        database.exec("COMMIT");
        return results;
      } catch (error) {
        database.exec("ROLLBACK");
        throw error;
      }
    },
  };
  const env = { DB };
  async function request(path, body, token, headers = {}) {
    inRequest = true;
    try {
      return await worker.fetch(
        new Request("https://space-force.test" + path, {
          method: body ? "POST" : "GET",
          headers: {
            ...headers,
            ...(body ? { "content-type": "application/json" } : {}),
            ...(token ? { authorization: `Bearer ${token}` } : {}),
          },
          ...(body ? { body: JSON.stringify(body) } : {}),
        }),
        env,
      );
    } finally {
      inRequest = false;
    }
  }
  try {
    const index = await request("/");
    assert.equal(index.status, 200);
    assert.match(await index.text(), /Space Force/);
    const etag = index.headers.get("etag");
    assert.equal(
      (await request("/", null, null, { "if-none-match": etag })).status,
      304,
    );
    assert.equal((await request("/api/health")).status, 200);
    for (const [id, card] of Object.entries(artwork.cards).filter(
      ([, card]) => card.source.archive === "Updated card graphics.zip",
    )) {
      const response = await request(card.image);
      assert.equal(response.status, 200, id);
      assert.equal(response.headers.get("content-type"), "image/webp");
      assert.deepEqual(
        Buffer.from(await response.arrayBuffer()),
        readFileSync(new URL(`../public${card.image}`, import.meta.url)),
        id,
      );
      assert.equal(
        (
          await request(card.image, null, null, {
            "if-none-match": response.headers.get("etag"),
          })
        ).status,
        304,
        id,
      );
    }
    const settings = {
      capacity: 2,
      visibility: "private",
      format: "async",
      actionMode: "normal",
      techPreset: "random",
      events: "full",
      responseHours: 48,
      graceHours: 24,
    };
    const secrets = [
      crypto.randomUUID() + crypto.randomUUID(),
      crypto.randomUUID() + crypto.randomUUID(),
    ].map((s) => Buffer.from(s).toString("base64url").slice(0, 43));
    const a = await (
      await request("/api/rooms", { name: "One", secret: secrets[0], settings })
    ).json();
    const room = a.room.id;
    const b = await (
      await request(`/api/rooms/${room}/join`, {
        name: "Two",
        secret: secrets[1],
      })
    ).json();
    for (const token of secrets)
      assert.equal(
        (
          await request(
            `/api/rooms/${room}/ready`,
            { ready: true, settings },
            token,
          )
        ).status,
        200,
      );
    const reviewed = await (
      await request(`/api/rooms/${room}`, null, secrets[0])
    ).json();
    const started = await (
      await request(
        `/api/rooms/${room}/start`,
        { version: reviewed.room.version },
        secrets[0],
      )
    ).json();
    assert.equal(started.game.phase, "homes");
    assert.equal(
      started.clocks[0].eligibleAt - started.clocks[0].dueAt,
      24 * 3600000,
    );
    assert.equal("seed" in started.game, false);
    assert.equal((await request(`/api/rooms/${room}`)).status, 401);
    const home = started.game.systems.find(
      (s) => s.revealed && s.planets.some((p) => p.home),
    );
    const command = {
      id: crypto.randomUUID(),
      revision: started.game.revision,
      decisionId: started.decisionId,
      command: { type: "home", system: home.id },
    };
    assert.equal(
      (await request(`/api/rooms/${room}/command`, command, secrets[1])).status,
      403,
    );
    const committed = await (
      await request(`/api/rooms/${room}/command`, command, secrets[0])
    ).json();
    const retried = await (
      await request(`/api/rooms/${room}/command`, command, secrets[0])
    ).json();
    assert.equal(committed.snapshot.game.revision, 1);
    assert.equal(retried.snapshot.game.revision, 1);
    assert.equal(retried.accepted, command.id);
    assert.notEqual(a.you, b.you);

    // Exercise the default variant through the built Worker and persisted D1 JSON.
    const simultaneousSettings = { ...settings };
    delete simultaneousSettings.actionMode;
    const tokens = secrets.map(() =>
      Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString(
        "base64url",
      ),
    );
    const first = await (
      await request("/api/rooms", {
        name: "Sim One",
        secret: tokens[0],
        settings: simultaneousSettings,
      })
    ).json();
    const simRoom = first.room.id;
    assert.equal(first.room.settings.actionMode, "simultaneous");
    await request(`/api/rooms/${simRoom}/join`, {
      name: "Sim Two",
      secret: tokens[1],
    });
    for (const token of tokens)
      assert.equal(
        (
          await request(
            `/api/rooms/${simRoom}/ready`,
            { ready: true, settings: first.room.settings },
            token,
          )
        ).status,
        200,
      );
    const ready = await (
      await request(`/api/rooms/${simRoom}`, null, tokens[0])
    ).json();
    assert.equal(
      (
        await request(
          `/api/rooms/${simRoom}/start`,
          { version: ready.room.version },
          tokens[0],
        )
      ).status,
      200,
    );
    const snapshot = async (owner) =>
      (await request(`/api/rooms/${simRoom}`, null, tokens[owner])).json();
    const commit = async (owner, command, state) => {
      const current = state ?? (await snapshot(owner));
      const response = await request(
        `/api/rooms/${simRoom}/command`,
        {
          id: crypto.randomUUID(),
          revision: current.game.revision,
          decisionId: current.decisionId,
          command,
          confirmIntent: true,
          confirmReserve: true,
        },
        tokens[owner],
      );
      const result = await response.json();
      assert.equal(response.status, 200, JSON.stringify(result));
      return result.snapshot;
    };
    let current = await snapshot(0);
    while (["homes", "plan"].includes(current.game.phase)) {
      const g = current.game,
        owner = g.turn;
      const system =
        g.phase === "homes"
          ? g.systems.find(
              (s) =>
                s.revealed &&
                s.planets.some((p) => p.home) &&
                !g.players.some((p) => p.home === s.id),
            ).id
          : g.players[owner].home;
      await commit(owner, {
        type: g.phase === "homes" ? "home" : "plan",
        system,
      });
      current = await snapshot(0);
    }
    const secretChoices = await Promise.all([0, 1].map(snapshot));
    await commit(
      0,
      {
        type: "simSelect",
        system: current.game.players[0].home,
        slot: "produce",
      },
      secretChoices[0],
    );
    assert.deepEqual((await snapshot(1)).simultaneous.choices, {});
    await commit(
      1,
      {
        type: "simSelect",
        system: current.game.players[1].home,
        slot: "settle",
      },
      secretChoices[1],
    );
    for (const owner of [0, 1])
      await commit(owner, { type: "simReady", dependency: owner === 0 });
    assert.equal((await snapshot(0)).canAct, false);
    for (const owner of [1, 0]) {
      const state = await snapshot(owner);
      assert.equal(state.canAct, true);
      await commit(
        owner,
        { type: "resolve", ...state.simultaneous.choices[owner], invest: true },
        state,
      );
    }
    assert.equal((await snapshot(0)).simultaneous.wave, 2);
    for (const [owner, slot] of [
      [0, "attack"],
      [1, "move"],
    ]) {
      const state = await snapshot(owner);
      await commit(
        owner,
        { type: "simSelect", system: state.game.players[owner].home, slot },
        state,
      );
    }
    for (const owner of [0, 1])
      await commit(owner, { type: "simReady", dependency: false });
    const waiting = await snapshot(0);
    assert.equal(waiting.canAct, false);
    assert.deepEqual(waiting.simultaneous.attackWaitingFor, [1]);
    const moving = await snapshot(1);
    await commit(
      1,
      { type: "resolve", ...moving.simultaneous.choices[1], invest: true },
      moving,
    );
    const attacking = await snapshot(0);
    assert.equal(attacking.canAct, true);
    assert.deepEqual(attacking.simultaneous.attackWaitingFor, []);
    await commit(
      0,
      { type: "resolve", ...attacking.simultaneous.choices[0], invest: true },
      attacking,
    );
    assert.equal((await snapshot(0)).simultaneous.wave, 3);
  } finally {
    database.close();
  }
});
