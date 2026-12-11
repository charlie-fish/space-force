import test from "node:test";
import assert from "node:assert/strict";
import { OnlineClient, RoomSession } from "../work/compiled/online/client.js";
import {
  AssetBytes,
  assetCacheControl,
  matchesEtag,
  isStaticPath,
  publicRequestGuard,
} from "../work/compiled/static-http.js";
import { isApiRoute, handleApi } from "../work/compiled/online/http.js";
import { OnlineService } from "../work/compiled/online/service.js";
import { planned, choose } from "./sim-helpers.mjs";

const flush = async () => {
  for (let i = 0; i < 24; i++) await Promise.resolve();
};
function fixture(format = "live", request) {
  const room = "00000000-0000-0000-0000-000000000000";
  const state = {
    room: { id: room, version: 1, status: "playing", settings: { format } },
    serverTime: Date.now(),
    you: "member",
    decisionId: "d",
  };
  const record = {
    room,
    secret: "s".repeat(43),
    member: "member",
    pending: null,
  };
  const calls = [];
  const client = {
    seats: { [room]: record },
    save() {},
    remember(s) {
      record.status = s.room.status;
    },
    forget() {},
    async request(...args) {
      calls.push(args);
      return request
        ? request(...args)
        : {
            data: structuredClone(state),
            etag: "v1",
            time: Date.now(),
            unchanged: false,
          };
    },
  };
  const page = new EventTarget();
  page.visibilityState = "visible";
  page.defaultView = new EventTarget();
  page.defaultView.navigator = { onLine: true };
  const session = new RoomSession(client, room, state);
  return {
    session,
    client,
    state,
    calls,
    page,
    visibility(value) {
      page.visibilityState = value;
      page.dispatchEvent(new Event("visibilitychange"));
    },
    online(value) {
      page.defaultView.navigator.onLine = value;
      page.defaultView.dispatchEvent(new Event(value ? "online" : "offline"));
    },
  };
}

test("hidden async tabs make no polling requests and resume immediately when visible", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const f = fixture("async");
  try {
    f.session.start(f.page);
    await flush();
    assert.equal(f.calls.length, 1);
    t.mock.timers.tick(10_000);
    await flush();
    assert.equal(f.calls.length, 2);
    f.visibility("hidden");
    t.mock.timers.tick(3600_000);
    await flush();
    assert.equal(f.calls.length, 2);
    f.visibility("visible");
    await flush();
    assert.equal(f.calls.length, 3);
    f.online(false);
    t.mock.timers.tick(60_000);
    await flush();
    assert.equal(f.calls.length, 3);
    f.online(true);
    await flush();
    assert.equal(f.calls.length, 4);
  } finally {
    f.session.stop();
  }
});

test("hidden live tabs keep a twenty-second heartbeat and restore fast foreground updates", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const f = fixture();
  try {
    f.session.start(f.page);
    await flush();
    f.visibility("hidden");
    t.mock.timers.tick(19_999);
    await flush();
    assert.equal(f.calls.length, 1);
    t.mock.timers.tick(1);
    await flush();
    assert.equal(f.calls.length, 2);
    f.visibility("visible");
    await flush();
    assert.equal(f.calls.length, 3);
    t.mock.timers.tick(2000);
    await flush();
    assert.equal(f.calls.length, 4);
    f.session.stop();
    f.visibility("visible");
    f.online(true);
    t.mock.timers.tick(60_000);
    await flush();
    assert.equal(f.calls.length, 4);
  } finally {
    f.session.stop();
  }
});

test("failed polls back off while browser reconnection retries promptly", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let offline = true;
  const f = fixture("live", async () => {
    if (offline) throw Error("offline");
    return { data: structuredClone(f.state), etag: "ok", unchanged: false };
  });
  try {
    f.session.start(f.page);
    await flush();
    assert.equal(f.calls.length, 1);
    t.mock.timers.tick(3999);
    await flush();
    assert.equal(f.calls.length, 1);
    t.mock.timers.tick(1);
    await flush();
    assert.equal(f.calls.length, 2);
    t.mock.timers.tick(7999);
    await flush();
    assert.equal(f.calls.length, 2);
    t.mock.timers.tick(1);
    await flush();
    assert.equal(f.calls.length, 3);
    f.online(false);
    t.mock.timers.tick(60_000);
    await flush();
    assert.equal(f.calls.length, 3);
    offline = false;
    f.online(true);
    await flush();
    assert.equal(f.calls.length, 4);
    t.mock.timers.tick(2000);
    await flush();
    assert.equal(f.calls.length, 5);
  } finally {
    f.session.stop();
  }
});

test("concurrent refreshes share a request, but mutations require a new subsequent snapshot", async () => {
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  let gets = 0;
  const f = fixture("live", async (_path, method = "GET") => {
    if (method === "POST")
      return {
        data: {
          ...structuredClone(f.state),
          room: { ...f.state.room, version: 2 },
        },
      };
    if (++gets === 1) {
      await gate;
      return { data: structuredClone(f.state), etag: "old", unchanged: false };
    }
    return {
      data: {
        ...structuredClone(f.state),
        room: { ...f.state.room, version: 3 },
      },
      etag: "new",
      unchanged: false,
    };
  });
  const one = f.session.refresh(),
    two = f.session.refresh();
  assert.equal(one, two);
  assert.equal(gets, 1);
  await f.session.action("pause");
  const afterMutation = f.session.refresh();
  release();
  await Promise.all([one, two, afterMutation]);
  assert.equal(gets, 2);
  assert.equal(f.session.snapshot.room.version, 3);
});

test("completed rooms do not keep polling but may still be explicitly refreshed", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const f = fixture("async");
  f.state.room.status = "finished";
  f.session.start(f.page);
  t.mock.timers.tick(60_000);
  await flush();
  assert.equal(f.calls.length, 0);
  await f.session.refresh();
  assert.equal(f.calls.length, 1);
  f.session.stop();
});

test("saved-game polling fetches only the selected pacing and stops checking final results", async () => {
  const urls = [];
  const client = new OnlineClient(
    undefined,
    async (url) => {
      urls.push(String(url));
      return Response.json({
        canAct: true,
        status: "finished",
        code: "space-force-planet",
      });
    },
    "/api",
  );
  for (const [id, format, status] of [
    ["live", "live", "playing"],
    ["done", "live", "finished"],
    ["async", "async", "playing"],
  ])
    client.seats[id] = { room: id, format, status, secret: "s" };
  await client.refreshSeats("live");
  assert.deepEqual(urls, ["/api/rooms/live/summary"]);
  await client.refreshSeats("live");
  assert.equal(urls.length, 1);
  await client.refreshSeats("async");
  assert.equal(urls.length, 2);
  assert.equal(urls[1], "/api/rooms/async/summary");
});

test("saved turn checks cycle through longer lists with at most twenty requests per refresh", async () => {
  const urls = [];
  const client = new OnlineClient(
    undefined,
    async (url) => {
      urls.push(String(url));
      return Response.json({
        canAct: false,
        status: "playing",
        turnNames: ["Ada"],
        paused: false,
      });
    },
    "/api",
  );
  for (let n = 0; n < 25; n++)
    client.seats[String(n)] = {
      room: String(n),
      format: "async",
      status: "playing",
      secret: "s",
    };
  await client.refreshSeats();
  assert.equal(urls.length, 20);
  await client.refreshSeats();
  assert.equal(urls.length, 25);
  assert.equal(new Set(urls).size, 25);
  for (const seat of Object.values(client.seats))
    assert.deepEqual(seat.turnNames, ["Ada"]);
});

test("room snapshots preserve named turns and pause status in saved seats across reopening", () => {
  const values = new Map(),
    storage = {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, value),
    };
  const room = crypto.randomUUID(),
    secret = "s".repeat(43);
  const client = new OnlineClient(storage);
  const state = {
    room: {
      id: room,
      status: "playing",
      code: "space-force-planet",
      settings: { format: "async" },
      members: [{ id: "member", name: "Charlie" }],
    },
    you: "member",
    serverTime: 1,
    canAct: true,
    paused: false,
    turnNames: ["Charlie", "Ada"],
  };
  client.remember(state, secret);
  const pending = { id: "keep-this-request" };
  client.seats[room].pending = pending;
  client.remember(
    { ...state, canAct: false, paused: true, turnNames: ["Ada"] },
    secret,
  );
  const reopened = new OnlineClient(storage);
  assert.deepEqual(reopened.seats[room].turnNames, ["Ada"]);
  assert.equal(reopened.seats[room].yourTurn, false);
  assert.equal(reopened.seats[room].paused, true);
  assert.deepEqual(reopened.seats[room].pending, pending);
});

test("invalid framework/scanner API paths perform no database operations", async () => {
  const service = new Proxy(
    {},
    {
      get() {
        throw Error("Invalid paths must not touch a service or database");
      },
    },
  );
  for (const path of [
    "/api/_next/image",
    "/api/rooms/00000000-0000-0000-0000-000000000000/wp-admin",
    "/api/rooms/.env",
    "/api/rooms/%ZZ",
    "/api/rooms/space-force-planet/dependency",
  ]) {
    assert.equal(isApiRoute("GET", path), false, path);
    assert.equal(
      (await handleApi(new Request("https://spaceforce.test" + path), service))
        .status,
      404,
      path,
    );
  }
  assert.equal(
    isApiRoute("GET", "/api/rooms/space-force-planet/identity"),
    true,
  );
  assert.equal(
    isApiRoute("POST", "/api/rooms/space-force-planet/command"),
    true,
  );
  assert.equal(
    (
      await handleApi(
        new Request("https://spaceforce.test/api/rooms", {
          headers: { "user-agent": "Googlebot" },
        }),
        service,
      )
    ).status,
    403,
  );
});

test("crawler instructions and immutable art caching do not weaken private response policy", () => {
  assert.equal(matchesEtag('W/"abc"', '"abc"'), true);
  assert.equal(matchesEtag('"other", W/"abc"', '"abc"'), true);
  assert.equal(matchesEtag("*", '"abc"'), true);
  assert.equal(matchesEtag('"other"', '"abc"'), false);
  assert.equal(isStaticPath("/art/../server/index.js"), false);
  assert.equal(isStaticPath("/art/hex.webp"), true);
  assert.equal(isStaticPath("/server/index.js"), false);
  assert.match(
    assetCacheControl("/art/card.webp", "abc123abc123", "abc123abc123more"),
    /immutable/,
  );
  assert.doesNotMatch(
    assetCacheControl("/art/card.webp", "wrong", "abc123abc123more"),
    /immutable/,
  );
  assert.equal(
    assetCacheControl("/index.html", "abc123abc123", "abc123abc123more"),
    "no-cache",
  );
  const robot = publicRequestGuard(
    new Request("https://spaceforce.test/robots.txt", {
      headers: { "user-agent": "Googlebot" },
    }),
  );
  assert.equal(robot.status, 200);
  assert.equal(
    publicRequestGuard(
      new Request("https://spaceforce.test/", {
        headers: { "user-agent": "Mozilla/5.0" },
      }),
    ),
    null,
  );
  assert.equal(
    publicRequestGuard(
      new Request("https://spaceforce.test/api/rooms", {
        headers: { "user-agent": "GPTBot" },
      }),
    ).status,
    403,
  );
});

test("decoded public asset cache stays bounded and cannot share mutable response bodies", async () => {
  const cache = new AssetBytes(4);
  cache.put("a", new Uint8Array([1, 2]));
  cache.put("b", new Uint8Array([3, 4]));
  cache.get("a");
  cache.put("c", new Uint8Array([5, 6]));
  assert.equal(cache.get("b"), undefined);
  assert.deepEqual(cache.get("a"), new Uint8Array([1, 2]));
  const body = await new Response(cache.get("a")).arrayBuffer();
  new Uint8Array(body)[0] = 99;
  assert.deepEqual(cache.get("a"), new Uint8Array([1, 2]));
  cache.put("large", new Uint8Array(5));
  assert.equal(cache.get("large"), undefined);
});

test("standalone HTTP caching follows content changes and refuses non-asset routes", async () => {
  const { mkdtemp, mkdir, writeFile, rm } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { createHash } = await import("node:crypto");
  const { createOnlineServer } = await import("../server/node.mjs");
  const root = await mkdtemp(join(tmpdir(), "space-force-assets-"));
  await mkdir(join(root, "art"));
  await mkdir(join(root, "server"));
  await writeFile(join(root, "art/hex.webp"), "original");
  await writeFile(join(root, "server/index.js"), "must not be served");
  const app = createOnlineServer({ path: ":memory:", staticRoot: root });
  await new Promise((resolve) => app.server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  try {
    const hash = createHash("sha256").update("original").digest("hex");
    const url = `${base}/art/hex.webp?v=${hash.slice(0, 12)}`;
    const first = await fetch(url);
    assert.equal(await first.text(), "original");
    assert.match(first.headers.get("cache-control"), /immutable/);
    assert.equal(first.headers.get("etag"), `"${hash}"`);
    const unchanged = await fetch(url, {
      headers: { "if-none-match": `W/"${hash}"` },
    });
    assert.equal(unchanged.status, 304);
    assert.equal(await unchanged.text(), "");
    assert.equal((await fetch(url, { method: "HEAD" })).status, 200);
    await writeFile(join(root, "art/hex.webp"), "replacement with new artwork");
    const changed = await fetch(url, {
      headers: { "if-none-match": `"${hash}"` },
    });
    assert.equal(changed.status, 200);
    assert.equal(await changed.text(), "replacement with new artwork");
    assert.doesNotMatch(changed.headers.get("cache-control"), /immutable/);
    for (const path of [
      "/server/index.js",
      "/art/..%2fserver/index.js",
      "/_next/image",
    ]) {
      assert.equal((await fetch(base + path)).status, 404, path);
    }
  } finally {
    await app.close();
    await rm(root, { recursive: true, force: true });
  }
});

test("lightweight seat summaries preserve decision ownership without loading presence or full projections", async () => {
  let g = planned(3);
  g = choose(g, ["produce"]);
  const room = {
    id: "r",
    status: "playing",
    settings: { format: "async" },
    members: g.players.map((p, i) => ({
      id: String(i),
      playerId: i,
      name: p.name,
      style: i,
    })),
    game: g,
    version: 1,
    clocks: {},
    pause: { since: null, total: 0, votes: [] },
    votes: {},
    audit: [],
    createdAt: 0,
    updatedAt: 0,
  };
  const store = {
    async get() {
      return structuredClone(room);
    },
    async roomCode() {
      return "space-force-planet";
    },
    async presences() {
      return {};
    },
  };
  const api = new OnlineService(store, () => 100);
  for (const pause of [null, 10]) {
    room.pause.since = pause;
    for (const member of room.members) {
      const full = await api.state(structuredClone(room), member.id);
      const original = store.presences;
      store.presences = async () => {
        throw Error("Summary must not query presence");
      };
      try {
        const summary = await api.seatSummary("r", member.id);
        assert.equal(summary.canAct, full.canAct);
        assert.equal(summary.round, g.round);
        assert.deepEqual(
          summary.turnNames,
          g.players.map((p) => p.name),
        );
        assert.deepEqual(summary.turnNames, full.turnNames);
        assert.equal(summary.paused, pause !== null);
        assert.deepEqual(Object.keys(summary).sort(), [
          "canAct",
          "code",
          "format",
          "paused",
          "room",
          "round",
          "status",
          "turnNames",
        ]);
      } finally {
        store.presences = original;
      }
    }
  }
});

test("unchanged room updates skip board projection while retaining heartbeat and deadline transitions", async () => {
  const { sqliteStore } = await import("../server/sqlite.mjs");
  const db = sqliteStore();
  let now = 1_000_000;
  const api = new OnlineService(db.store, () => now),
    key = () =>
      Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString(
        "base64url",
      );
  try {
    const settings = {
      capacity: 2,
      format: "live",
      visibility: "private",
      actionMode: "normal",
      techPreset: "random",
      events: "full",
      responseHours: 24,
      graceHours: 24,
    };
    const host = await api.create({ name: "Host", secret: key(), settings }),
      peer = await api.join(host.room.id, { name: "Peer", secret: key() });
    for (const member of [host.you, peer.you])
      await api.lobbyAction(host.room.id, member, "ready", {
        ready: true,
        settings,
      });
    await api.lobbyAction(host.room.id, host.you, "start", {
      version: (await db.store.get(host.room.id)).version,
    });
    const original = api.state.bind(api);
    let projections = 0;
    api.state = async (...args) => {
      if (args[1] === host.you) projections++;
      return original(...args);
    };
    let result = await api.update(host.room.id, host.you, null),
      tag = result.tag;
    assert.equal(projections, 1);
    assert.ok(result.snapshot);
    for (let step = 1; step <= 15; step++) {
      now += 20_000;
      const peerPresence = (await db.store.presences(host.room.id))[peer.you];
      await db.store.presence(host.room.id, peer.you, {
        ...peerPresence,
        seenAt: now,
      });
      result = await api.update(host.room.id, host.you, tag);
      assert.equal(
        (await db.store.presences(host.room.id))[host.you].seenAt,
        now,
      );
      if (step === 12 || step === 15) {
        assert.ok(result.snapshot);
        tag = result.tag;
      } else assert.equal(result.snapshot, null);
    }
    assert.equal(projections, 3);
    assert.equal(result.snapshot.clocks[0].warning, true);
    assert.equal(
      result.snapshot.removals.find((r) => r.memberId === host.you).eligible,
      true,
    );
    await assert.rejects(
      () => api.update(host.room.id, "intruder", tag),
      /seat/,
    );
  } finally {
    db.close();
  }
});
