import test from "node:test";
import assert from "node:assert/strict";
import { sqliteStore } from "../server/sqlite.mjs";
import { handleCommunityApi, csv } from "../work/compiled/administration.js";
import {
  CONSENT_TEXT,
  CONSENT_VERSION,
} from "../work/compiled/community-content.js";
import { fixture, scoreGame } from "./helpers.mjs";

const origin = "https://space-force.test";
const ownerHeaders = {
  "oai-authenticated-user-id": "owner-site-id",
  "oai-authenticated-user-email": "owner@example.test",
};
const config = {
  trustedSitesIdentity: true,
  ownerEmail: "owner@example.test",
  communitySecret: "test-only-community-secret-at-least-32-characters",
  release: {
    version: "1.4.0",
    commit: "a".repeat(40),
    changelog: "# Changes\n\nPrivate administration.",
  },
};
function fixtureApi() {
  const db = sqliteStore();
  let now = Date.UTC(2026, 11, 9),
    serial = 0;
  const ask = (
    path,
    {
      data,
      owner = path.startsWith("/api/admin/"),
      headers = {},
      method = data ? "POST" : "GET",
    } = {},
  ) =>
    handleCommunityApi(
      new Request(origin + path, {
        method,
        headers: {
          ...(owner ? ownerHeaders : {}),
          ...(data
            ? {
                origin,
                "content-type": "application/json",
                "x-space-force-admin": "1",
              }
            : {}),
          ...headers,
        },
        ...(data ? { body: JSON.stringify(data) } : {}),
      }),
      () => db.store,
      { ...config, now: () => now },
      `peer-${++serial}`,
    );
  const subscribe = (address, extra = {}) =>
    ask("/api/subscriptions", {
      data: {
        email: address,
        consent: true,
        consentVersion: CONSENT_VERSION,
        ...extra,
      },
    });
  return {
    ...db,
    ask,
    subscribe,
    advance(milliseconds) {
      now += milliseconds;
    },
    now: () => now,
  };
}

test("every admin route denies anonymous/other accounts before touching the database", async () => {
  for (const path of [
    "session",
    "games",
    "games.csv",
    "subscribers",
    "subscribers.csv",
    "feedback",
    "feedback.csv",
    "changelog",
    "audit",
    `games/${crypto.randomUUID()}`,
  ]) {
    for (const headers of [
      {},
      {
        ...ownerHeaders,
        "oai-authenticated-user-email": "someone-else@example.test",
      },
    ]) {
      const result = await handleCommunityApi(
        new Request(`${origin}/api/admin/${path}`, { headers }),
        () => {
          throw Error("Must not access storage");
        },
        config,
      );
      assert.equal(
        result.status,
        Object.keys(headers).length ? 403 : 401,
        path,
      );
      assert.match(result.headers.get("cache-control"), /no-store/);
      assert.doesNotMatch(
        await result.text(),
        /owner@example|test-only-community/,
      );
    }
  }
  const untrusted = await handleCommunityApi(
    new Request(`${origin}/api/admin/session`, { headers: ownerHeaders }),
    () => {
      throw Error("No database");
    },
    { ...config, trustedSitesIdentity: false },
  );
  assert.equal(
    untrusted.status,
    401,
    "A normal Node request cannot forge Sites identity headers",
  );
});

test("owner mutations require the correct origin and custom header before storage access", async () => {
  for (const headers of [
    { origin: "https://other.test", "x-space-force-admin": "1" },
    { origin },
    { "x-space-force-admin": "1" },
  ]) {
    const response = await handleCommunityApi(
      new Request(`${origin}/api/admin/feedback/${crypto.randomUUID()}`, {
        method: "POST",
        headers: {
          ...ownerHeaders,
          ...headers,
          "content-type": "application/json",
        },
        body: '{"action":"delete"}',
      }),
      () => {
        throw Error("No storage for forged requests");
      },
      config,
    );
    assert.equal(response.status, 403);
  }
});

test("subscription requires current explicit consent and stores its exact evidence privately", async () => {
  const api = fixtureApi();
  try {
    for (const data of [
      { email: "bad", consent: true, consentVersion: CONSENT_VERSION },
      {
        email: "reader@example.test",
        consent: false,
        consentVersion: CONSENT_VERSION,
      },
      { email: "reader@example.test", consent: true, consentVersion: "old" },
    ])
      assert.equal((await api.ask("/api/subscriptions", { data })).status, 400);
    assert.equal(
      (await api.store.db.query("SELECT id FROM sf_subscribers")).results
        .length,
      0,
    );
    const response = await api.subscribe(" Reader@Example.Test ", {
      source: "help",
    });
    assert.equal(response.status, 202);
    const reply = await response.json();
    assert.deepEqual(Object.keys(reply).sort(), ["ok", "withdrawalKey"]);
    assert.match(reply.withdrawalKey, /^[a-f0-9]{64}$/);
    const row = (await api.store.db.query("SELECT * FROM sf_subscribers"))
      .results[0];
    assert.equal(row.email, "reader@example.test");
    assert.equal(row.consent_source, "help");
    assert.equal(row.consent_at, api.now());
    assert.equal(row.consent_text, CONSENT_TEXT);
    assert.equal(row.consent_version, CONSENT_VERSION);
    assert.notEqual(row.withdrawal_hash, reply.withdrawalKey);
    assert.doesNotMatch(row.email_hash, /reader/);
    assert.equal(
      await api.ask("/api/subscriptions"),
      null,
      "No public subscriber-list endpoint",
    );
    const exported = await api.ask("/api/admin/subscribers.csv");
    assert.match(await exported.text(), /reader@example.test/);
    assert.match(exported.headers.get("cache-control"), /no-store/);
  } finally {
    api.close();
  }
});

test("duplicate signups cannot replace withdrawal links or reactivate suppressed addresses", async () => {
  const api = fixtureApi();
  try {
    const first = await (await api.subscribe("reader@example.test")).json();
    const duplicate = await (await api.subscribe("READER@example.test")).json();
    assert.deepEqual(Object.keys(first), Object.keys(duplicate));
    assert.equal(
      (await api.store.db.query("SELECT * FROM sf_subscribers")).results.length,
      1,
    );
    const withdrawal = await api.ask("/api/subscriptions/withdraw", {
      data: { key: first.withdrawalKey },
    });
    assert.equal(withdrawal.status, 200);
    const row = (await api.store.db.query("SELECT * FROM sf_subscribers"))
      .results[0];
    assert.equal(row.status, "withdrawn");
    assert.equal(row.email, null);
    assert.equal(row.withdrawn_at, api.now());
    await api.subscribe("reader@example.test");
    assert.equal(
      (await api.store.db.query("SELECT status FROM sf_subscribers")).results[0]
        .status,
      "withdrawn",
    );
    assert.doesNotMatch(
      await (await api.ask("/api/admin/subscribers.csv?status=all")).text(),
      /reader@example.test/,
    );
    assert.deepEqual(
      await (
        await api.ask("/api/subscriptions/withdraw", {
          data: { key: "b".repeat(64) },
        })
      ).json(),
      { ok: true },
    );
  } finally {
    api.close();
  }
});

test("owner deletion removes addresses while preserving suppression and an audit entry", async () => {
  const api = fixtureApi();
  try {
    await api.subscribe("erase@example.test");
    const row = (await api.store.db.query("SELECT * FROM sf_subscribers"))
      .results[0];
    assert.equal(
      (
        await api.ask(`/api/admin/subscribers/${row.id}`, {
          data: { action: "delete" },
        })
      ).status,
      200,
    );
    const erased = (await api.store.db.query("SELECT * FROM sf_subscribers"))
      .results[0];
    assert.equal(erased.status, "deleted");
    assert.equal(erased.email, null);
    assert.equal(erased.consent_text, "");
    await api.subscribe("erase@example.test");
    assert.equal(
      (await api.store.db.query("SELECT status FROM sf_subscribers")).results[0]
        .status,
      "deleted",
    );
    const audit = await (await api.ask("/api/admin/audit")).json();
    assert.ok(
      audit.items.some((item) => item.action.startsWith("Delete subscriber")),
    );
    assert.doesNotMatch(JSON.stringify(audit), /erase@example/);
  } finally {
    api.close();
  }
});

test("feedback inbox supports references, statuses, private notes, export, deletion and expiry", async () => {
  const api = fixtureApi();
  try {
    const game = crypto.randomUUID();
    assert.equal(
      (
        await api.ask("/api/feedback", {
          data: {
            category: "bug",
            message: '=HYPERLINK("bad")\n<svg onload=alert(1)>',
            email: "reply@example.test",
            gameRef: game,
          },
        })
      ).status,
      201,
    );
    let inbox = await (await api.ask("/api/admin/feedback")).json();
    assert.equal(inbox.items[0].game_ref, game);
    assert.equal(inbox.items[0].status, "new");
    const id = inbox.items[0].id;
    await api.ask(`/api/admin/feedback/${id}`, {
      data: { status: "reviewing", notes: "Investigating this report" },
    });
    inbox = await (
      await api.ask("/api/admin/feedback?status=reviewing")
    ).json();
    assert.equal(inbox.items[0].notes, "Investigating this report");
    const exported = await (
      await api.ask("/api/admin/feedback.csv?status=all")
    ).text();
    assert.match(exported, /'=HYPERLINK/);
    assert.match(exported, /Investigating this report/);
    await api.ask(`/api/admin/feedback/${id}`, {
      data: { status: "resolved", notes: "Fixed" },
    });
    api.advance(366 * 86400_000);
    assert.equal(
      (await (await api.ask("/api/admin/feedback?status=all")).json()).items
        .length,
      0,
    );
    await api.ask("/api/feedback", {
      data: { category: "other", message: "Please delete this feedback" },
    });
    const another = (await (await api.ask("/api/admin/feedback")).json())
      .items[0].id;
    await api.ask(`/api/admin/feedback/${another}`, {
      data: { action: "delete" },
    });
    assert.equal(
      (await api.store.db.query("SELECT id FROM sf_feedback")).results.length,
      0,
    );
    assert.ok(
      (await (await api.ask("/api/admin/audit")).json()).items.some(
        (item) => item.action === "Expire resolved feedback",
      ),
    );
  } finally {
    api.close();
  }
});

function record(game, overrides = {}) {
  const id = crypto.randomUUID();
  return {
    id,
    host: "host",
    members: game.players.map((p) => ({
      id: String(p.id),
      name: p.name,
      style: p.style,
      ready: true,
      playerId: p.id,
    })),
    status: game.phase === "finished" ? "finished" : "playing",
    settings: {
      capacity: game.players.length,
      format: "live",
      visibility: "private",
      techPreset: "random",
      events: "full",
      actionMode: "normal",
      responseHours: 24,
      graceHours: 24,
    },
    game,
    version: 0,
    createdAt: Date.UTC(2026, 11, 9),
    updatedAt: Date.UTC(2026, 11, 9),
    clocks: {},
    votes: {},
    pause: { since: null, total: 0, votes: [] },
    audit: [],
    ...overrides,
  };
}

test("game history exposes true stored boards/settings and final versus provisional scoring only to the owner", async () => {
  const api = fixtureApi();
  try {
    const game = fixture(),
      room = record(game);
    game.players[0].name = "<img src=x onerror=alert(1)>";
    await api.store.insert(room, "private-credential-hash", room.host);
    const summary = await (await api.ask("/api/admin/games")).json();
    assert.equal(summary.items[0].completed, false);
    assert.equal(summary.items[0].scoreLabel, "Provisional position scores");
    assert.equal(
      summary.items[0].application,
      null,
      "Do not invent commit metadata for older games",
    );
    const details = await (
      await api.ask(`/api/admin/games/${room.id}?download=1`)
    ).json();
    assert.deepEqual(details.record.game, game);
    assert.deepEqual(details.board[0].planets, game.systems[0].planets);
    assert.doesNotMatch(JSON.stringify(details), /private-credential-hash/);
    assert.equal(
      (await api.ask(`/api/admin/games/${room.id}`, { owner: false })).status,
      401,
    );
    const finished = fixture();
    finished.phase = "finished";
    finished.scores = scoreGame(finished);
    finished.winners = [1];
    finished.endReason = "last_player_remaining";
    const ended = record(finished, {
      application: { version: "1.4.0", commit: "b".repeat(40) },
      updatedAt: room.updatedAt + 1,
    });
    await api.store.insert(ended, "another-private-hash", ended.host);
    const results = await (
      await api.ask(
        "/api/admin/games?status=finished&players=2&format=live&release=1.4.0&from=2026-12-09&to=2026-12-09",
      )
    ).json();
    assert.equal(results.items.length, 1);
    assert.equal(results.items[0].completed, true);
    assert.equal(results.items[0].scoreLabel, "Final scores");
    assert.equal(results.items[0].endReason, "last_player_remaining");
    assert.deepEqual(results.items[0].winners, [1]);
    assert.equal(
      (await (await api.ask("/api/admin/games?q=%27%20OR%201%3D1")).json())
        .items.length,
      0,
    );
    assert.ok(
      (await (await api.ask("/api/admin/audit")).json()).items.some(
        (item) => item.action === "Export private game record",
      ),
    );
  } finally {
    api.close();
  }
});

test("CSV exports page all eligible rows and neutralise spreadsheet formulas", async () => {
  const api = fixtureApi();
  try {
    const inserts = Array.from({ length: 1002 }, (_, i) => ({
      sql: "INSERT INTO sf_subscribers(id,email_hash,email,status,consent_at,consent_source,consent_version,consent_text,withdrawal_hash) VALUES(?,?,?,'active',?,'lobby',?,?,?)",
      params: [
        crypto.randomUUID(),
        `hash${i}`,
        `reader${i}@example.test`,
        api.now() + i,
        CONSENT_VERSION,
        CONSENT_TEXT,
        `withdraw${i}`,
      ],
    }));
    await api.store.db.batch(inserts);
    const first = await api.ask("/api/admin/subscribers.csv");
    assert.equal(first.headers.get("x-next-offset"), "1000");
    const second = await api.ask("/api/admin/subscribers.csv?offset=1000");
    assert.equal(second.headers.get("x-next-offset"), null);
    assert.equal(
      (await first.text()).split("\r\n").filter(Boolean).length,
      1001,
    );
    assert.equal((await second.text()).split("\r\n").filter(Boolean).length, 3);
    assert.match(
      csv([["=SUM(1)", "+value", "-value", "@value", "\tvalue", 'a,"b"']]),
      /"'=SUM\(1\)"/,
    );
    assert.match(csv([['a,"b"']]), /"a,""b"""/);
  } finally {
    api.close();
  }
});

test("public submissions are bounded, honeypot/rate-limited and cannot issue cross-origin writes", async () => {
  const api = fixtureApi();
  try {
    assert.equal(
      (await api.subscribe("reader@example.test", { website: "spam" })).status,
      400,
    );
    assert.equal(
      (
        await api.ask("/api/feedback", {
          data: { message: "hello", category: "other" },
          headers: { origin: "https://other.test" },
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await api.ask("/api/feedback", {
          data: { message: "a".repeat(5001), category: "other" },
        })
      ).status,
      400,
    );
    const req = () =>
      new Request(origin + "/api/feedback", {
        method: "POST",
        headers: { origin, "content-type": "application/json" },
        body: JSON.stringify({ message: "Valid report", category: "other" }),
      });
    for (let i = 0; i < 8; i++)
      assert.equal(
        (await handleCommunityApi(req(), () => api.store, config, "one-peer"))
          .status,
        201,
      );
    assert.equal(
      (await handleCommunityApi(req(), () => api.store, config, "one-peer"))
        .status,
      429,
    );
  } finally {
    api.close();
  }
});
