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
    "0003_administration",
    "0004_computer_openings",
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
      ([id, card]) => card.source.archive === "Updated card graphics.zip" || id === "tech.insurance",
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
    const simultaneousSettings = { ...settings, homeSystems: "symmetrical" };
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
    assert.equal(current.game.phase, "plan");
    assert.equal(current.game.config.homeSystems, "symmetrical");
    assert.deepEqual(
      current.game.systems.filter((s) => s.template === "system.mirror").map((s) => s.name),
      ["Mirror 1", "Mirror 2"],
    );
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
    assert.equal((await snapshot(0)).simultaneous.stage, "resolve");
    assert.equal((await snapshot(0)).canAct, true);
    assert.equal((await snapshot(1)).canAct, true);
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

    // Exercise the actual administration/community handlers and D1 migrations.
    const adminEnv = {
      ...env,
      ADMIN_OWNER_EMAIL: "owner@example.test",
      COMMUNITY_SECRET: "test-only-community-secret-at-least-32-characters",
    };
    const community = (path, data, owner = false) =>
      worker.fetch(
        new Request("https://space-force.test" + path, {
          method: data ? "POST" : "GET",
          headers: {
            ...(data
              ? {
                  "Content-Type": "application/json",
                  Origin: "https://space-force.test",
                  "X-Space-Force-Admin": "1",
                }
              : {}),
            ...(owner
              ? {
                  "oai-authenticated-user-id": "owner",
                  "oai-authenticated-user-email": "owner@example.test",
                }
              : {}),
          },
          ...(data ? { body: JSON.stringify(data) } : {}),
        }),
        adminEnv,
      );
    assert.equal((await community("/admin/")).status, 200);
    const canonicalAdmin = await community("/admin");
    assert.equal(canonicalAdmin.status, 308);
    assert.equal(
      canonicalAdmin.headers.get("location"),
      "https://space-force.test/admin/",
    );
    assert.equal((await community("/privacy/")).status, 200);
    assert.equal((await community("/api/admin/games")).status, 401);
    const games = await (
      await community("/api/admin/games", null, true)
    ).json();
    assert.ok(games.items.some((item) => item.id === simRoom));
    const privateRecord = await (
      await community(`/api/admin/games/${simRoom}`, null, true)
    ).json();
    assert.equal(typeof privateRecord.record.game.seed, "number");
    assert.equal(privateRecord.record.application.commit.length, 40);
    assert.equal(
      privateRecord.record.game.revision,
      (await snapshot(0)).game.revision,
    );
    const consent = (await import("../src/community-content.ts"))
      .CONSENT_VERSION;
    const signup = await community("/api/subscriptions", {
      email: "reader@example.test",
      consent: true,
      consentVersion: consent,
    });
    assert.equal(signup.status, 202);
    const withdrawal = (await signup.json()).withdrawalKey;
    const active = await community("/api/admin/subscribers.csv", null, true);
    assert.match(await active.text(), /reader@example.test/);
    assert.equal(
      (await community("/api/subscriptions/withdraw", { key: withdrawal }))
        .status,
      200,
    );
    assert.doesNotMatch(
      await (await community("/api/admin/subscribers.csv", null, true)).text(),
      /reader@example.test/,
    );
    assert.equal(
      (
        await community("/api/feedback", {
          message: "A useful feedback report",
          category: "bug",
          gameRef: simRoom,
        })
      ).status,
      201,
    );
    const feedback = (
      await (await community("/api/admin/feedback", null, true)).json()
    ).items[0];
    assert.equal(feedback.game_ref, simRoom);
    assert.equal(
      (
        await community(
          `/api/admin/feedback/${feedback.id}`,
          { status: "resolved", notes: "Checked in Worker" },
          true,
        )
      ).status,
      200,
    );
    const audit = await (
      await community("/api/admin/audit", null, true)
    ).json();
    assert.ok(audit.items.some((item) => item.action === "Update feedback"));

    // Computer seats execute inside the deployed Worker/D1 transaction path.
    const aiToken = Buffer.from(
      crypto.getRandomValues(new Uint8Array(32)),
    ).toString("base64url");
    const aiCreated = await (
      await request("/api/rooms", {
        name: "Human",
        secret: aiToken,
        settings: {
          ...settings,
          computers: 1,
          computerDifficulties: ["harder"],
        },
      })
    ).json();
    const aiRoom = aiCreated.room.id;
    assert.equal(aiCreated.room.members[1].computer, true);
    assert.equal(aiCreated.room.members[1].computerDifficulty, "harder");
    await request(
      `/api/rooms/${aiRoom}/ready`,
      { ready: true, settings: aiCreated.room.settings },
      aiToken,
    );
    const aiReady = await (
      await request(`/api/rooms/${aiRoom}`, null, aiToken)
    ).json();
    const aiStarted = await (
      await request(
        `/api/rooms/${aiRoom}/start`,
        { version: aiReady.room.version },
        aiToken,
      )
    ).json();
    const aiHome = aiStarted.game.systems.find((s) =>
      s.planets.some((p) => p.home),
    );
    const aiCommand = {
      id: crypto.randomUUID(),
      revision: aiStarted.game.revision,
      decisionId: aiStarted.decisionId,
      command: { type: "home", system: aiHome.id },
    };
    const aiCommitted = await (
      await request(`/api/rooms/${aiRoom}/command`, aiCommand, aiToken)
    ).json();
    assert.equal(aiCommitted.snapshot.game.phase, "plan");
    assert.equal(aiCommitted.snapshot.game.revision, 2);
    assert.equal(aiCommitted.snapshot.game.turn, 0);
    assert.ok(
      aiCommitted.snapshot.clocks.every((clock) => clock.playerId === 0),
    );
    const persistedAI = JSON.parse(
      database.prepare("SELECT data FROM sf_rooms WHERE id=?").get(aiRoom).data,
    );
    assert.deepEqual(persistedAI.game.config.computerPlayers, [1]);
    assert.deepEqual(persistedAI.game.config.harderComputerPlayers, [1]);
    assert.ok(persistedAI.audit.some((entry) => entry.details?.strategy === 6));
    assert.equal(
      persistedAI.game.commands.filter(
        (c) => c.actor === 1 && c.command.type === "home",
      ).length,
      1,
    );
    assert.equal(
      database
        .prepare(
          "SELECT count(*) AS n FROM sf_credentials WHERE room_id=? AND member_id=?",
        )
        .get(aiRoom, aiCreated.room.members[1].id).n,
      0,
    );
    for (const format of ["live", "async"]) {
      const token=Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url");
      const createdResponse=await request("/api/rooms",{name:"Human",secret:token,settings:{...settings,format,capacity:3,edition:"expansion",computers:2,computerDifficulties:["ultron","ultron"]}});
      assert.equal(createdResponse.status,201);
      const created=await createdResponse.json(),roomId=created.room.id;
      assert.equal(created.room.settings.edition,"expansion");
      assert.ok(created.room.members.filter(m=>m.computer).every(m=>m.computerDifficulty==="ultron"));
      await request(`/api/rooms/${roomId}/ready`,{ready:true,settings:created.room.settings},token);
      const ready=await (await request(`/api/rooms/${roomId}`,null,token)).json();
      const startedResponse=await request(`/api/rooms/${roomId}/start`,{version:ready.room.version},token);
      assert.equal(startedResponse.status,200);
      const started=await startedResponse.json();
      assert.equal(started.game.engine,"2.2.0");
      assert.ok(started.game.players.every(p=>p.tribe));
      assert.deepEqual(started.game.config.ultronComputerPlayers,[1,2]);
      assert.equal(started.game.events,undefined);assert.equal(started.game.seed,undefined);
      assert.ok(started.game.systems.filter(s=>!s.revealed).every(s=>s.template===null));
      const stored=JSON.parse(database.prepare("SELECT data FROM sf_rooms WHERE id=?").get(roomId).data);
      assert.equal(stored.game.config.edition,"expansion");
    }
  } finally {
    database.close();
  }
});

test("scanner routes and identified crawlers never touch D1", async () => {
  const env = {
    get DB() {
      throw Error("This request must not access D1");
    },
  };
  for (const path of [
    "/_next/image?url=/art/cover.webp",
    "/wp-admin",
    "/.env",
    "/server/index.js",
    "/api/_next/data",
    "/api/rooms/.env",
    "/api/rooms/00000000-0000-0000-0000-000000000000/unknown",
  ])
    assert.equal(
      (await worker.fetch(new Request("https://spaceforce.test" + path), env))
        .status,
      404,
      path,
    );
  const bot = await worker.fetch(
    new Request("https://spaceforce.test/api/rooms", {
      headers: { "user-agent": "Googlebot" },
    }),
    env,
  );
  assert.equal(bot.status, 403);
  for (const path of [
    "/api/admin/session",
    "/api/admin/subscribers.csv",
    "/api/admin/games",
    "/api/admin/changelog",
  ]) {
    assert.equal(
      (await worker.fetch(new Request("https://spaceforce.test" + path), env))
        .status,
      401,
      path,
    );
  }
  const robots = await worker.fetch(
    new Request("https://spaceforce.test/robots.txt", {
      headers: { "user-agent": "Googlebot" },
    }),
    env,
  );
  assert.equal(robots.status, 200);
  assert.match(await robots.text(), /Disallow: \//);
  assert.equal(
    (
      await worker.fetch(
        new Request("https://spaceforce.test/favicon.ico"),
        env,
      )
    ).status,
    204,
  );
});

test("content-stamped artwork is immutable, validators and HEAD avoid decoding, and bytes are reused", async () => {
  const { createHash } = await import("node:crypto");
  const path = artwork.features.blackHole.image,
    bytes = readFileSync(new URL("../public" + path, import.meta.url));
  const hash = createHash("sha256").update(bytes).digest("hex");
  const read = (suffix = "", method = "GET", headers = {}) =>
    worker.fetch(
      new Request("https://spaceforce.test" + path + suffix, {
        method,
        headers,
      }),
      {},
    );
  const original = globalThis.atob;
  let decodes = 0;
  globalThis.atob = (value) => {
    decodes++;
    return original(value);
  };
  try {
    assert.equal((await read("", "HEAD")).status, 200);
    assert.equal(decodes, 0);
    assert.equal(
      (await read("", "GET", { "if-none-match": `"other", W/"${hash}"` }))
        .status,
      304,
    );
    assert.equal(decodes, 0);
    const one = await read("?v=" + hash.slice(0, 12));
    assert.match(one.headers.get("cache-control"), /immutable/);
    assert.deepEqual(Buffer.from(await one.arrayBuffer()), bytes);
    assert.equal(decodes, 1);
    const again = await read("?v=" + hash.slice(0, 12));
    assert.deepEqual(Buffer.from(await again.arrayBuffer()), bytes);
    assert.equal(decodes, 1);
    assert.doesNotMatch(
      (await read("?v=wrong")).headers.get("cache-control"),
      /immutable/,
    );
    assert.doesNotMatch(
      (await read()).headers.get("cache-control"),
      /immutable/,
    );
  } finally {
    globalThis.atob = original;
  }
});

test("the production browser bundle versions artwork and opens local play without fetching the API", async () => {
  const { JSDOM } = await import("jsdom");
  const { createHash } = await import("node:crypto");
  const html = readFileSync(
    new URL("../dist/index.html", import.meta.url),
    "utf8",
  );
  assert.match(html, /rel="icon" href="data:image\/svg\+xml/);
  const script = html.match(/src="([^" ]+\.js)"/)[1];
  const code = readFileSync(
    new URL("../dist/" + script, import.meta.url),
    "utf8",
  );
  const dom = new JSDOM(html, {
      url: "https://spaceforce.test/",
      runScripts: "outside-only",
    }),
    calls = [];
  dom.window.scrollTo = () => {};
  dom.window.fetch = async (...args) => {
    calls.push(args);
    throw Error("Local play must not contact the API");
  };
  try {
    dom.window.eval(code);
    await Promise.resolve();
    assert.equal(calls.length, 0);
    const image = new URL(
      dom.window.document.querySelector(".lobby-heading img").src,
    );
    const bytes = readFileSync(
      new URL("../public" + image.pathname, import.meta.url),
    );
    assert.equal(
      image.searchParams.get("v"),
      createHash("sha256").update(bytes).digest("hex").slice(0, 12),
    );
    dom.window.document.querySelector('[data-mode="local"]').click();
    await Promise.resolve();
    assert.ok(dom.window.document.querySelector("#setup-form"));
    const homes = dom.window.document.querySelector('[data-setting="home-systems"]');
    assert.equal(homes.value, "normal");
    homes.value = "symmetrical";
    homes.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
    dom.window.document.querySelector("#setup-form").dispatchEvent(
      new dom.window.Event("submit", { bubbles: true, cancelable: true }),
    );
    const labels = [...dom.window.document.querySelectorAll(".system-name")].map((el) => el.textContent);
    assert.ok(labels.includes("Mirror 1") && labels.includes("Mirror 2"));
    const shared = [...dom.window.document.querySelectorAll('image[href*="systems/mirror.webp"]')].map((el) => el.getAttribute("href"));
    assert.ok(shared.length >= 2);
    assert.equal(new Set(shared).size, 1);
    assert.equal(calls.length, 0);
  } finally {
    dom.window.close();
  }
});
