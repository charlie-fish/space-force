import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { createOnlineServer } from "../server/node.mjs";
import { OnlineClient } from "../work/compiled/online/client.js";
import { mountGameClient } from "../work/compiled/lobby.js";
import { assertInvariants, botCommand, replayGame, setup, tech } from "./helpers.mjs";

async function eventually(check) {
  for (let n = 0; n < 100; n++) {
    if (await check()) return;
    await new Promise((r) => setTimeout(r, 10));
  }
  assert.fail("The interface did not reach its expected state");
}
async function server(options = {}) {
  const app = createOnlineServer({ path: ":memory:", ...options });
  await new Promise((r) => app.server.listen(0, "127.0.0.1", r));
  return { ...app, base: `http://127.0.0.1:${app.server.address().port}/api` };
}
function browser(base, options = {}) {
  const dom = new JSDOM(
    '<!doctype html><html><body><div id="app"></div></body></html>',
    { url: options.url ?? "https://space-force.test/" },
  );
  const scrolls = [];
  dom.window.scrollTo = (value) => scrolls.push(value);
  const root = dom.window.document.querySelector("#app");
  let storage;
  try {
    storage = dom.window.localStorage;
  } catch {}
  if (storage && options.savedSeats)
    storage.setItem(
      "space-force.online.seats.v1",
      JSON.stringify(options.savedSeats),
    );
  const client = new OnlineClient(storage, options.fetcher ?? fetch, base);
  const app = mountGameClient(root, storage, client);
  const click = (selector) => {
    const reminder = root.querySelector('[data-action="online-turn-ok"]');
    if (reminder && !selector.includes("online-turn-ok"))
      reminder.dispatchEvent(
        new dom.window.MouseEvent("click", { bubbles: true }),
      );
    const el = root.querySelector(selector);
    assert.ok(el, selector);
    assert.equal(el.disabled ?? false, false, `${selector} is disabled`);
    el.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  };
  const input = (selector, value, event = "input") => {
    const el = root.querySelector(selector);
    assert.ok(el, selector);
    el.value = value;
    el.dispatchEvent(new dom.window.Event(event, { bubbles: true }));
  };
  const submit = (selector) => {
    const form = root.querySelector(selector);
    assert.ok(form, selector);
    form.dispatchEvent(
      new dom.window.Event("submit", { bubbles: true, cancelable: true }),
    );
  };
  return {
    dom,
    root,
    scrolls,
    app,
    client,
    click,
    input,
    submit,
    close: () => {
      app.destroy();
      dom.window.close();
    },
  };
}
for (const format of ["live", "async"])
  for (const homeSystems of ["normal", "symmetrical"])
  test(`${format} ${homeSystems} lobby creates, labels and starts computer seats from its setup controls`, async () => {
    const s = await server(),
      a = browser(s.base);
    try {
      await a.app.ready;
      a.click(`[data-lobby-action="mode"][data-mode="${format}"]`);
      await eventually(
        () => !a.root.querySelector("#create-room button.primary").disabled,
      );
      assert.equal(
        a.root.querySelector('[data-room-setting="computers"]').value,
        "0",
      );
      a.input('#create-room [data-lobby-field="name"]', "Charlie");
      assert.equal(a.root.querySelector('[data-room-setting="homeSystems"]').value, "normal");
      a.input('[data-room-setting="homeSystems"]', homeSystems, "change");
      a.input('[data-room-setting="capacity"]', "3", "change");
      assert.equal(
        a.root.querySelector('[data-room-setting="computers"]').options.length,
        3,
      );
      a.input('[data-room-setting="computers"]', "2", "change");
      a.input('[data-room-computer="0"]', "easier", "change");
      a.input('[data-room-computer="1"]', "harder", "change");
      a.submit("#create-room");
      await eventually(() => a.app.getSession());
      assert.match(
        a.root.querySelector(".waiting-players").textContent,
        /Computer.*Server controlled/,
      );
      assert.match(
        a.root.querySelector(".waiting-players").textContent,
        /Computer \(HAL\)/,
      );
      assert.match(
        a.root.querySelector(".waiting-players").textContent,
        /Computer \(Skynet\)/,
      );
      assert.match(a.root.textContent, homeSystems === "symmetrical" ? /Symmetrical \(mirrored home systems\)/ : /Normal \(random home systems\)/);
      a.click('[data-lobby-action="ready"]');
      await eventually(() =>
        a.app.getSession().snapshot.room.members.every((m) => m.ready),
      );
      a.click('[data-lobby-action="start"]');
      await eventually(() => a.app.getGameApp()?.getGame());
      const session = a.app.getSession();
      session.stop();
      const game = a.app.getGameApp().getGame();
      assert.deepEqual(game.config.computerPlayers, [1, 2]);
      assert.deepEqual(game.config.harderComputerPlayers, [2]);
      assert.equal(game.config.homeSystems ?? "normal", homeSystems);
      if (homeSystems === "normal") {
        const home = game.systems.find((s) => s.planets.some((p) => p.home));
        await session.submit({ type: "home", system: home.id }, game.revision, {
          intent: true,
          reserve: true,
        });
      } else {
        assert.equal(game.phase,"plan");
        assert.deepEqual(game.systems.filter((s)=>s.template==="system.mirror").map((s)=>s.name),["Mirror 1","Mirror 2","Mirror 3"]);
        assert.equal(new Set(game.players.map((p)=>p.home)).size,3);
      }
      assert.equal(session.snapshot.game.phase, "plan");
      assert.equal(session.snapshot.game.turn, 0);
    } finally {
      a.close();
      await s.close();
    }
  });

test("Your live games is visible before mode selection, shows both formats and resumes a saved seat directly", async () => {
  const s = await server(),
    saved = new OnlineClient(undefined, fetch, s.base),
    calls = [];
  const settings = {
    capacity: 2,
    visibility: "private",
    format: "live",
    actionMode: "normal",
    techPreset: "family",
    events: "full",
    responseHours: 24,
    graceHours: 24,
  };
  const live = await saved.create("Saved live", settings);
  live.stop();
  const asyncRoom = await saved.create("Saved async", {
    ...settings,
    format: "async",
  });
  asyncRoom.stop();
  const b = browser(s.base, {
    savedSeats: saved.seats,
    fetcher: async (url, init) => {
      calls.push(String(url));
      return fetch(url, init);
    },
  });
  try {
    await b.app.ready;
    assert.equal(
      b.root.querySelector("#saved-games-heading").textContent,
      "Your live games",
    );
    assert.match(
      b.root.querySelector("#saved-seats").textContent,
      /Saved live/,
    );
    assert.match(
      b.root.querySelector("#saved-seats").textContent,
      /Saved async/,
    );
    assert.equal(b.root.querySelector("#create-room"), null);
    assert.ok(calls.some((url) => url.endsWith(`/rooms/${live.room}/summary`)));
    assert.ok(
      calls.some((url) => url.endsWith(`/rooms/${asyncRoom.room}/summary`)),
    );
    assert.ok(!calls.some((url) => url.endsWith("/rooms")));
    const initialCalls = calls.length;
    b.click('[data-mode="local"]');
    assert.equal(b.root.querySelector("#saved-seats"), null);
    assert.equal(calls.length, initialCalls);
    for (const mode of ["live", "async"]) {
      b.click(`[data-mode="${mode}"]`);
      const publicGames = b.root.querySelector("#public-games");
      const savedGames = b.root
        .querySelector("#saved-games-heading")
        .closest("section");
      assert.equal(publicGames.nextElementSibling, savedGames);
    }
    b.click(`[data-lobby-action="resume"][data-room="${asyncRoom.room}"]`);
    await eventually(() => b.app.getSession());
    assert.equal(b.app.getSession().room, asyncRoom.room);
    assert.equal(b.app.getSession().snapshot.room.settings.format, "async");
  } finally {
    b.close();
    await s.close();
  }
});

test("saved games show fresh named turns for both formats, cache them, escape names and clear completed turns", async () => {
  const live = crypto.randomUUID(),
    asyncRoom = crypto.randomUUID(),
    finished = crypto.randomUUID();
  const savedSeats = Object.fromEntries(
    [
      [live, "live", "playing"],
      [asyncRoom, "async", "playing"],
      [finished, "live", "finished"],
    ].map(([room, format, status]) => [
      room,
      {
        room,
        format,
        status,
        name: room === live ? "Live seat" : "Other seat",
        secret: "s".repeat(43),
        member: crypto.randomUUID(),
        updatedAt: 1,
        pending: null,
        yourTurn: true,
        turnNames: ["Cached turn"],
      },
    ]),
  );
  let stage = 0;
  const calls = [];
  const b = browser("/api", {
    savedSeats,
    fetcher: async (url, init) => {
      calls.push(String(url));
      if (String(url).endsWith("/health")) return Response.json({ ok: true });
      const match = /\/rooms\/([^/]+)\/summary$/.exec(String(url));
      assert.ok(
        match,
        "The landing page only needs health and owned summaries",
      );
      assert.equal(init.headers.Authorization, `Bearer ${"s".repeat(43)}`);
      assert.notEqual(match[1], finished);
      const isLive = match[1] === live;
      return Response.json({
        status: stage === 2 ? "finished" : "playing",
        format: isLive ? "live" : "async",
        canAct: !isLive && stage === 0,
        paused: !isLive && stage === 1,
        turnNames:
          stage === 2
            ? []
            : isLive
              ? ["Delta"]
              : stage === 1
                ? ["<img src=x>"]
                : ["Charlie", "Ada"],
      });
    },
  });
  const status = (room) =>
    b.root
      .querySelector(`[data-lobby-action="resume"][data-room="${room}"]`)
      .closest("li")
      .querySelector("span").textContent;
  try {
    assert.match(status(live), /Turn: Cached turn/);
    await b.app.ready;
    assert.match(status(live), /Turn: Delta/);
    assert.match(
      status(asyncRoom),
      /To act: Charlie, Ada · Your decision is due/,
    );
    assert.match(status(finished), /Finished$/);
    assert.doesNotMatch(status(finished), /Cached turn|decision is due/);
    const cached = JSON.parse(
      b.dom.window.localStorage.getItem("space-force.online.seats.v1"),
    );
    assert.deepEqual(cached[asyncRoom].turnNames, ["Charlie", "Ada"]);
    stage = 1;
    b.dom.window.dispatchEvent(new b.dom.window.Event("online"));
    await eventually(() => status(asyncRoom).includes("Paused"));
    assert.match(status(asyncRoom), /Paused · Turn: <img src=x>/);
    assert.doesNotMatch(status(asyncRoom), /decision is due/);
    assert.equal(b.root.querySelector("#saved-seats img"), null);
    stage = 2;
    b.dom.window.dispatchEvent(new b.dom.window.Event("online"));
    await eventually(
      () =>
        status(live).endsWith("Finished") &&
        status(asyncRoom).endsWith("Finished"),
    );
    const count = calls.length;
    b.dom.window.dispatchEvent(new b.dom.window.Event("online"));
    assert.equal(
      calls.length,
      count,
      "Completed saved games stop automatic checks",
    );
  } finally {
    b.close();
  }
});

async function startTwo(a, b, format = "live", actionMode = "normal") {
  await Promise.all([a.app.ready, b.app.ready]);
  a.click(`[data-lobby-action="mode"][data-mode="${format}"]`);
  b.click(`[data-lobby-action="mode"][data-mode="${format}"]`);
  a.input('#create-room [data-lobby-field="name"]', "Charlie");
  a.input('[data-room-setting="actionMode"]', actionMode, "change");
  a.submit("#create-room");
  await eventually(() => a.app.getSession());
  const room = a.app.getSession().room;
  b.input('#join-room [data-lobby-field="name"]', "Delta");
  b.input('[data-lobby-field="room"]', room);
  b.submit("#join-room");
  await eventually(() => b.app.getSession());
  assert.equal(
    a.root.querySelector('[data-lobby-action="ready"]').textContent,
    "I'm ready to play",
  );
  a.click('[data-lobby-action="ready"]');
  await eventually(
    () =>
      a.app
        .getSession()
        .snapshot.room.members.find(
          (m) => m.id === a.app.getSession().snapshot.you,
        ).ready,
  );
  assert.equal(
    b.root.querySelector('[data-lobby-action="ready"]').textContent,
    "I'm ready to play",
  );
  b.click('[data-lobby-action="ready"]');
  await eventually(() =>
    b.app.getSession().snapshot.room.members.every((m) => m.ready),
  );
  await a.app.getSession().refresh();
  a.click('[data-lobby-action="start"]');
  await eventually(() => a.app.getGameApp()?.getGame());
  await b.app.getSession().refresh();
  await eventually(() => b.app.getGameApp()?.getGame());
  return room;
}

async function startSimultaneous(a, b, s, format = "async") {
  const room = await startTwo(a, b, format, "simultaneous");
  for (const c of [a, b]) c.app.getSession().stop();
  let game = (await s.service.store.get(room)).game;
  while (["homes", "plan"].includes(game.phase)) {
    const session = [a, b][game.turn].app.getSession();
    await session.refresh();
    await session.submit(
      game.phase === "homes"
        ? botCommand(game)
        : { type: "plan", system: game.players[game.turn].home },
      game.revision,
      { intent: true, reserve: true },
    );
    game = (await s.service.store.get(room)).game;
  }
  await Promise.all([a, b].map((c) => c.app.getSession().refresh()));
  return { room, game };
}

test("PLAY NOW sits below Subscribe, defaults to two opponents and saves a shuffled local game without a network request", async (t) => {
  const calls = [];
  const b = browser("/api", { fetcher: (...args) => { calls.push(args); throw new Error("Unexpected network request"); } });
  try {
    await b.app.ready;
    assert.match(b.root.querySelector(".lobby-heading").textContent, /World domination\? Think bigger\./);
    const quick = b.root.querySelector(".quick-play");
    assert.ok(b.root.querySelector(".community-controls").compareDocumentPosition(quick) & 4);
    assert.ok(quick.compareDocumentPosition(b.root.querySelector(".play-modes")) & 4);
    const select = quick.querySelector("select");
    assert.equal(select.value, "2");
    assert.deepEqual([...select.options].map(o => o.value), ["1", "2", "3", "4", "5", "6"]);
    assert.equal(quick.querySelector("button").textContent, "PLAY NOW against 2 computer opponents");
    const draws = [0.8, 0.1];
    t.mock.method(Math, "random", () => draws.shift() ?? 0.999);
    b.click('[data-lobby-action="quick-play"]');
    const g = b.app.getGameApp().getGame();
    assert.equal(g.players.length, 3);
    assert.deepEqual(g.players.map(p => p.name).sort(), ["HAL 1", "Human Player", "Ultron 1"]);
    assert.equal(g.config.computerPlayers.length, 2);
    assert.equal(g.config.harderComputerPlayers.length, 0);
    assert.equal(g.config.ultronComputerPlayers.length, 1);
    assert.equal(g.config.homeSystems, "normal");
    assert.equal(g.config.techPreset, "random");
    assert.equal(g.config.events, "full");
    assert.equal(b.app.getSession(), null);
    assert.equal(b.root.querySelector("#setup-form"), null);
    assert.equal(b.root.querySelector(".local-mode-heading").hidden, true);
    assert.deepEqual(JSON.parse(b.dom.window.localStorage.getItem("space-force.local-family.v1")), g);
    b.click('[data-action="go-lobby"]');
    b.click('[data-lobby-action="mode"][data-mode="local"]');
    b.click('[data-action="resume"]');
    assert.deepEqual(b.app.getGameApp().getGame(), g);
    assert.equal(calls.length, 0);
  } finally { b.close(); }
});

test("PLAY NOW can start a seven-player portable game with HAL, Skynet and Ultron opponents", async (t) => {
  const b = browser("/api", { url: "file:///tmp/space-force/index.html", fetcher: () => { throw new Error("Offline"); } });
  try {
    await b.app.ready;
    b.input("[data-quick-opponents]", "1", "change");
    assert.equal(b.root.querySelector(".quick-play-button").textContent, "PLAY NOW against 1 computer opponent");
    b.input("[data-quick-opponents]", "6", "change");
    const draws = [0.1, 0.5, 0.8, 0.1, 0.5, 0.8];
    t.mock.method(Math, "random", () => draws.shift() ?? 0.999);
    b.click('[data-lobby-action="quick-play"]');
    const g = b.app.getGameApp().getGame();
    assert.equal(g.players.length, 7);
    assert.equal(g.config.computerPlayers.length, 6);
    assert.equal(g.config.harderComputerPlayers.length, 2);
    assert.equal(g.config.ultronComputerPlayers.length, 2);
    assert.deepEqual(g.players.map(p => p.name).sort(), ["HAL 1", "HAL 2", "Human Player", "Skynet 1", "Skynet 2", "Ultron 1", "Ultron 2"]);
  } finally { b.close(); }
});

test("the portable local flow has only random/rulebook Techs, Random/No Events and a blank map code", async () => {
  const b = browser("/api", { url: "file:///tmp/space-force/index.html" });
  try {
    await b.app.ready;
    assert.equal(b.root.querySelector("#setup-form"), null);
    assert.equal(b.root.querySelectorAll(".play-mode").length, 3);
    b.click('[data-lobby-action="mode"][data-mode="local"]');
    const preset = b.root.querySelector('[data-setting="tech-preset"]');
    assert.equal(preset.value, "random");
    assert.deepEqual(
      [...preset.options].map((o) => o.value),
      ["random", "family", "aggressive", "cunning", "economic", "peaceful"],
    );
    const events = b.root.querySelector('[data-setting="event-mode"]');
    assert.equal(events.value, "full");
    assert.deepEqual(
      [...events.options].map((o) => o.value),
      ["full", "simpler"],
    );
    assert.equal(b.root.querySelector("#map-code").value, "");
    assert.equal(b.root.querySelector('[data-check="chain-scenario"]'), null);
    assert.equal(b.root.querySelector('[data-setting="event-batch"]'), null);
  } finally {
    b.close();
  }
});

test("online mode defaults to simultaneous actions and retains a normal-turn choice", async () => {
  const s = await server(),
    b = browser(s.base);
  try {
    await b.app.ready;
    for (const mode of ["live", "async"]) {
      b.click(`[data-lobby-action="mode"][data-mode="${mode}"]`);
      const select = b.root.querySelector('[data-room-setting="actionMode"]');
      assert.equal(select.value, "simultaneous");
      assert.deepEqual(
        [...select.options].map((o) => o.value),
        ["simultaneous", "normal"],
      );
      assert.match(b.root.textContent, /secretly/);
    }
  } finally {
    b.close();
    await s.close();
  }
});

test("ATTACK players see the waiting message and receive their turn only after MOVE INTO, SETTLE and PRODUCE finish", async () => {
  const s = await server(),
    a = browser(s.base),
    b = browser(s.base);
  try {
    const { game } = await startSimultaneous(a, b, s);
    for (const [owner, c] of [a, b].entries()) {
      c.click(`#galaxy .system[data-system="${game.players[owner].home}"]`);
      c.click(
        `[data-action="select-action"][data-kind="${owner === 0 ? "attack" : "produce"}"]`,
      );
      c.click('[data-action="sim-lock"]');
      await eventually(() =>
        c.app.getSession().snapshot.simultaneous.locked.includes(owner),
      );
    }
    await a.app.getSession().refresh();
    assert.equal(a.app.getSession().snapshot.simultaneous.stage, "resolve");
    for (const c of [a, b]) {
      assert.equal(c.root.querySelector('[data-action="sim-ready"]'), null);
      assert.equal(c.root.querySelector('[data-action="sim-ordered"]'), null);
      assert.equal(
        c.root.querySelector('[data-action="online-dependency"]'),
        null,
      );
      assert.doesNotMatch(
        c.root.textContent,
        /check dependencies|Declare dependency/,
      );
    }
    assert.equal(a.app.getSession().snapshot.canAct, false);
    assert.match(
      a.root.querySelector(".turn-instruction").textContent,
      /Wait until all MOVE INTO, SETTLE and PRODUCE actions have been fully resolved/,
    );
    assert.match(
      a.root.querySelector(".simultaneous-turn").textContent,
      /before resolving your ATTACK action/,
    );
    assert.equal(a.root.querySelector('[data-action="commit-action"]'), null);
    assert.equal(a.root.querySelector('[data-action="online-turn-ok"]'), null);
    b.click('[data-check="invest"]');
    b.click('[data-action="commit-action"]');
    await eventually(() =>
      b.app.getSession().snapshot.simultaneous.completed.includes(1),
    );
    await a.app.getSession().refresh();
    assert.equal(a.app.getSession().snapshot.canAct, true);
    assert.ok(a.root.querySelector('[data-action="online-turn-ok"]'));
    a.click('[data-action="online-turn-ok"]');
    assert.ok(a.root.querySelector('[data-action="commit-action"]'));
    assert.doesNotMatch(
      a.root.querySelector(".turn-instruction").textContent,
      /Wait until all/,
    );
    a.click('[data-action="commit-action"]');
    await eventually(() => a.app.getSession().snapshot.simultaneous.wave === 2);
  } finally {
    a.close();
    b.close();
    await s.close();
  }
});

test("two interfaces lock private choices, resolve immediately and keep an independent Produce draft during peer updates", async () => {
  const s = await server(),
    a = browser(s.base),
    b = browser(s.base);
  try {
    const { room, game } = await startSimultaneous(a, b, s);
    for (const [owner, c] of [a, b].entries()) {
      c.click(`#galaxy .system[data-system="${game.players[owner].home}"]`);
      c.click('[data-action="select-action"][data-kind="produce"]');
      assert.equal(c.root.querySelector('[data-number="produce-ships"]'), null);
      c.click('[data-action="sim-lock"]');
      await eventually(() =>
        c.app.getSession().snapshot.simultaneous.locked.includes(owner),
      );
      if (owner === 0) {
        await b.app.getSession().refresh();
        assert.deepEqual(
          Object.keys(b.app.getSession().snapshot.simultaneous.choices),
          [],
        );
      }
    }
    await a.app.getSession().refresh();
    assert.equal(a.app.getSession().snapshot.simultaneous.stage, "resolve");
    for (const c of [a, b]) {
      assert.equal(c.root.querySelector('[data-action="sim-ready"]'), null);
      assert.equal(c.root.querySelector('[data-action="sim-ordered"]'), null);
      assert.equal(
        c.root.querySelector('[data-action="online-dependency"]'),
        null,
      );
      assert.doesNotMatch(
        c.root.textContent,
        /check dependencies|Declare dependency/,
      );
    }
    assert.equal(a.root.querySelector('[data-action="select-action"]'), null);
    if (a.root.querySelector('[data-action="online-turn-ok"]'))
      a.click('[data-action="online-turn-ok"]');
    a.input('[data-number="produce-credits"]', 1, "change");
    assert.equal(
      a.root.querySelector('[data-number="produce-credits"]').value,
      "1",
    );
    b.click('[data-check="invest"]');
    b.click('[data-action="commit-action"]');
    await eventually(() =>
      b.app.getSession().snapshot.simultaneous.completed.includes(1),
    );
    await a.app.getSession().refresh();
    assert.equal(
      a.root.querySelector('[data-number="produce-credits"]').value,
      "1",
    );
    a.click('[data-action="commit-action"]');
    await eventually(() => a.app.getSession().snapshot.simultaneous.wave === 2);
    assert.equal((await s.service.store.get(room)).game.players[0].credits, 1);
  } finally {
    a.close();
    b.close();
    await s.close();
  }
});

async function lockProduceWave(a, b, s, format) {
  const { room, game } = await startSimultaneous(a, b, s, format);
  for (const [owner, c] of [a, b].entries()) {
    c.click(`#galaxy .system[data-system="${game.players[owner].home}"]`);
    c.click('[data-action="select-action"][data-kind="produce"]');
    c.click('[data-action="sim-lock"]');
    await eventually(() => c.app.getSession().snapshot.simultaneous.locked.includes(owner));
    await b.app.getSession().refresh();
  }
  await a.app.getSession().refresh();
  return { room, game: (await s.service.store.get(room)).game };
}

for (const format of ["live", "async"]) {
  test(`${format} simultaneous action can commit after reopening the table while it is paused`, async () => {
    const s = await server(), b = browser(s.base);
    let a = browser(s.base);
    try {
      const { room, game } = await lockProduceWave(a, b, s, format);
      const request = await a.app.getSession().action("pause");
      await b.app.getSession().action("pause", { requestId: request.pauseRequest.id, agree: true });
      await a.app.getSession().refresh();
      const decision = a.app.getSession().snapshot.decisionId;
      const savedSeats = structuredClone(a.client.seats), old = a;
      a = browser(s.base, { savedSeats });
      old.close();
      await a.app.ready;
      await a.app.open(await a.client.resume(room));
      a.app.getSession().stop();
      assert.equal(a.app.getSession().snapshot.paused, true);
      assert.equal(a.root.querySelector('[data-action="commit-action"]'), null);
      await b.app.getSession().action("pause", { resume: true });
      await a.app.getSession().refresh();
      assert.equal(a.app.getSession().snapshot.canAct, true);
      assert.equal(a.app.getSession().snapshot.decisionId, decision);
      assert.equal(a.app.getGameApp().getGame().revision, game.revision);
      a.click('[data-check="invest"]');
      a.click('[data-action="commit-action"]');
      await eventually(() => a.app.getSession().snapshot.simultaneous.completed.includes(0));
      const after = (await s.service.store.get(room)).game;
      assert.equal(after.revision, game.revision + 1);
      assert.equal(after.players[0].investedActions.includes("produce"), true);
      assertInvariants(after);
      assert.deepEqual(replayGame(after), after);
    } finally { a.close(); b.close(); await s.close(); }
  });

  test(`${format} pause after an unseen peer action preserves the existing simultaneous production draft`, async () => {
    const s = await server(), a = browser(s.base), b = browser(s.base);
    try {
      const { room, game } = await lockProduceWave(a, b, s, format);
      if (a.root.querySelector('[data-action="online-turn-ok"]')) a.click('[data-action="online-turn-ok"]');
      a.input('[data-number="produce-credits"]', 1, "change");
      const decision = a.app.getSession().snapshot.decisionId;
      await b.app.getSession().action("pause");
      await a.app.getSession().refresh();
      assert.ok(a.root.querySelector('[data-action="online-pause-agree"]'));
      // The peer acts after the request appears, before this player agrees.
      b.click('[data-check="invest"]');
      b.click('[data-action="commit-action"]');
      await eventually(() => b.app.getSession().snapshot.simultaneous.completed.includes(1));
      a.click('[data-action="online-pause-agree"]');
      await eventually(() => a.app.getSession().snapshot.paused);
      assert.equal(a.app.getSession().snapshot.decisionId, decision);
      assert.equal(a.app.getGameApp().getGame().revision, game.revision + 1);
      await b.app.getSession().action("pause", { resume: true });
      await a.app.getSession().refresh();
      assert.equal(a.app.getSession().snapshot.canAct, true);
      assert.equal(a.root.querySelector('[data-number="produce-credits"]')?.value, "1");
      a.click('[data-action="commit-action"]');
      await eventually(() => a.app.getSession().snapshot.simultaneous.wave === 2);
      const after = (await s.service.store.get(room)).game;
      assert.equal(after.players[0].credits, game.players[0].credits + 1);
      assertInvariants(after);
      assert.deepEqual(replayGame(after), after);
    } finally { a.close(); b.close(); await s.close(); }
  });
}

test("the lobby creates an asynchronous invitation and both devices accept its 24+24 policy before starting", async () => {
  const s = await server(),
    a = browser(s.base),
    b = browser(s.base);
  try {
    await startTwo(a, b, "async");
    const state = a.app.getSession().snapshot;
    assert.equal(state.room.settings.format, "async");
    assert.equal(state.room.settings.responseHours, 24);
    assert.equal(state.room.settings.graceHours, 24);
    assert.equal(state.game.config.techPreset, "random");
    assert.equal(state.game.config.events, "full");
    assert.equal(state.game.config.eventBatch, "standard");
    assert.equal(state.game.config.scenario, "standard");
    assert.ok(a.root.querySelector(".online-status"));
    assert.match(
      a.root.querySelector(".online-deadline").textContent,
      /24h|23h/,
    );
    assert.match(
      b.root.querySelector(".turn-instruction").textContent,
      /Waiting for Charlie/,
    );
    assert.equal(b.root.querySelector('[data-action="choose-home"]'), null);
    assert.equal(a.app.getGameApp().getGame().seed, 0);
    assert.deepEqual(a.app.getGameApp().getGame().commands, []);
  } finally {
    a.close();
    b.close();
    await s.close();
  }
});

test("board commands reach the server and each online Actions view stays on its own player's supply", async () => {
  const s = await server(),
    a = browser(s.base),
    b = browser(s.base);
  try {
    const room = await startTwo(a, b);
    const home = a.app
      .getGameApp()
      .getGame()
      .systems.find((x) => x.revealed && x.planets.some((p) => p.home));
    a.click(`#galaxy .system[data-system="${home.id}"]`);
    a.click('[data-action="choose-home"]');
    await eventually(() => a.app.getGameApp().getGame().revision === 1);
    await b.app.getSession().refresh();
    assert.equal(
      (await s.service.store.get(room)).game.players[0].home,
      home.id,
    );
    assert.equal(b.app.getSession().snapshot.canAct, true);
    assert.match(b.root.querySelector(".modal").textContent, /It's your turn/);
    a.click('[data-view="actions"]');
    assert.match(
      a.root.querySelector(".actions-view h2").textContent,
      /Charlie/,
    );
    assert.equal(a.root.querySelector('[data-action="choose-home"]'), null);
    const second = b.app
      .getGameApp()
      .getGame()
      .systems.find(
        (x) => x.revealed && x.planets.some((p) => p.home) && x.id !== home.id,
      );
    b.click(`#galaxy .system[data-system="${second.id}"]`);
    b.click('[data-action="choose-home"]');
    await eventually(() => b.app.getGameApp().getGame().phase === "plan");
    await a.app.getSession().refresh();
    assert.equal(a.app.getSession().snapshot.canAct, true);
  } finally {
    a.close();
    b.close();
    await s.close();
  }
});

test("a lost HTTP response keeps the same command ID and Retry cannot commit the home choice twice", async () => {
  const s = await server();
  let lose = true;
  const fetcher = async (url, init) => {
    const response = await fetch(url, init);
    if (lose && String(url).endsWith("/command")) {
      lose = false;
      await response.text();
      throw new TypeError("Simulated lost response");
    }
    return response;
  };
  const a = browser(s.base, { fetcher }),
    b = browser(s.base);
  try {
    const room = await startTwo(a, b);
    const home = a.app
      .getGameApp()
      .getGame()
      .systems.find((x) => x.revealed && x.planets.some((p) => p.home));
    a.click(`#galaxy .system[data-system="${home.id}"]`);
    a.click('[data-action="choose-home"]');
    await eventually(
      () =>
        a.app.getSession().pending &&
        a.root.querySelector('[data-action="online-retry"]')?.disabled ===
          false,
    );
    assert.equal((await s.service.store.get(room)).game.revision, 1);
    const original = a.app.getSession().record.pending.id;
    a.click('[data-action="online-retry"]');
    await eventually(() => !a.app.getSession().pending);
    const full = await s.service.store.get(room);
    assert.equal(full.game.revision, 1);
    assert.ok(
      await s.service.store.receipt(
        room,
        a.app.getSession().record.member,
        original,
      ),
    );
  } finally {
    a.close();
    b.close();
    await s.close();
  }
});

test("Foresight is private to its current owner and disappears from their UI when the turn moves on", async () => {
  const s = await server(),
    a = browser(s.base),
    b = browser(s.base);
  try {
    const room = await startTwo(a, b);
    const data = await s.service.store.get(room),
      previous = data.version;
    const g = setup(2, 7, {
      techPreset: "random",
      scenario: "standard",
      events: "full",
      eventBatch: "standard",
    });
    g.phase = "actions";
    g.players.forEach((p) => (p.unplaced = 0));
    g.systems[0].tokens = [0];
    g.systems[1].tokens = [1];
    tech(g, 0, "foresight");
    data.game = g;
    await s.service.store.save(data, previous, crypto.randomUUID());
    await a.app.getSession().refresh();
    await b.app.getSession().refresh();
    a.click('[data-action="show-peek"]');
    assert.equal(a.root.querySelectorAll(".foresight-cards figure").length, 2);
    assert.doesNotMatch(
      a.root.querySelector(".foresight-inline").textContent,
      /passing the device|Private peek for Player 1/,
    );
    assert.match(
      a.root.querySelector(".foresight-inline").textContent,
      /Only you can see these Events/,
    );
    assert.equal(b.root.querySelector(".foresight-inline"), null);
    assert.deepEqual(b.app.getSession().snapshot.peek, []);
    await a.app.getSession().submit(
      {
        type: "resolve",
        system: g.systems[0].id,
        action: "produce",
        invest: true,
      },
      g.revision,
      { intent: true, reserve: true },
    );
    await a.app.getSession().refresh();
    assert.equal(a.root.querySelector(".foresight-cards"), null);
  } finally {
    a.close();
    b.close();
    await s.close();
  }
});

test("another browser can recover its exact protected seat and conditional polling returns no duplicate game body", async () => {
  const s = await server(),
    a = browser(s.base),
    b = browser(s.base),
    recovered = browser(s.base);
  try {
    const room = await startTwo(a, b, "async");
    await recovered.app.ready;
    recovered.click('[data-lobby-action="mode"][data-mode="async"]');
    recovered.input(
      '[data-lobby-field="recovery"]',
      a.app.getSession().recoveryKey,
    );
    recovered.submit("#recover-seat");
    await eventually(() => recovered.app.getSession());
    assert.equal(
      recovered.app.getSession().snapshot.you,
      a.app.getSession().snapshot.you,
    );
    const token = a.app.getSession().record.secret;
    const one = await fetch(`${s.base}/rooms/${room}`, {
        headers: { Authorization: `Bearer ${token}` },
      }),
      etag = one.headers.get("ETag");
    const two = await fetch(`${s.base}/rooms/${room}`, {
      headers: { Authorization: `Bearer ${token}`, "If-None-Match": etag },
    });
    assert.equal(two.status, 304);
    assert.equal(await two.text(), "");
    const state = await (
      await fetch(`${s.base}/rooms/${room}/summary`, {
        headers: { Authorization: `Bearer ${token}` },
      })
    ).json();
    assert.equal(state.canAct, true);
    assert.equal(state.game, undefined);
    assert.equal(state.peek, undefined);
  } finally {
    a.close();
    b.close();
    recovered.close();
    await s.close();
  }
});

test("seven independent interfaces recover one finished game with the same scores and all final views", async () => {
  const s = await server(),
    browsers = Array.from({ length: 7 }, () => browser(s.base));
  try {
    await Promise.all(browsers.map((b) => b.app.ready));
    const options = {
      capacity: 7,
      visibility: "private",
      format: "async",
      actionMode: "normal",
      techPreset: "random",
      events: "full",
      responseHours: 48,
      graceHours: 24,
    };
    const host = await browsers[0].client.create("Pilot 1", options),
      room = host.room;
    await browsers[0].app.open(host);
    for (let i = 1; i < 7; i++)
      await browsers[i].app.open(
        await browsers[i].client.join(room, `Pilot ${i + 1}`),
      );
    for (const b of browsers)
      await b.app
        .getSession()
        .action("ready", { ready: true, settings: options });
    await host.refresh();
    await host.action("start", { version: host.snapshot.room.version });
    await Promise.all(browsers.map((b) => b.app.getSession().refresh()));
    for (const b of browsers) b.app.getSession().stop();
    let full = await s.service.store.get(room);
    for (let n = 0; n < 1800 && full.game.phase !== "finished"; n++) {
      const b = browsers[full.game.turn],
        session = b.app.getSession();
      await session.refresh();
      const command = botCommand(full.game);
      const reply = await session.submit(command, full.game.revision, {
        intent: true,
        reserve: true,
      });
      assert.ok(reply.accepted);
      // The controller receives the same notification that an ordinary UI command uses.
      session.onUpdate?.(reply.snapshot);
      full = await s.service.store.get(room);
    }
    assert.equal(full.game.phase, "finished");
    await Promise.all(browsers.map((b) => b.app.getSession().refresh()));
    for (const b of browsers) {
      assert.ok(b.root.querySelector("#expedition-results"));
      assert.deepEqual(b.app.getGameApp().getGame().scores, full.game.scores);
      for (const view of ["board", "techs", "event", "actions", "player_aid"]) {
        b.click(`[data-view="${view}"]`);
        assert.ok(b.root.querySelector("#game-panel"));
      }
    }
  } finally {
    browsers.forEach((b) => b.close());
    await s.close();
  }
});

test("three modes reveal only the matching setup, with asynchronous timing hidden from live rooms", async () => {
  const s = await server(),
    b = browser(s.base);
  try {
    await b.app.ready;
    assert.equal(b.root.querySelectorAll(".play-mode").length, 3);
    assert.equal(b.root.querySelector("#create-room"), null);
    assert.equal(b.root.querySelector("#setup-form"), null);
    b.click('[data-mode="live"]');
    assert.ok(b.root.querySelector("#create-room"));
    assert.equal(
      b.root.querySelector('[data-room-setting="responseHours"]'),
      null,
    );
    assert.equal(b.root.querySelector('[data-room-setting="format"]'), null);
    b.click('[data-mode="async"]');
    assert.equal(
      b.root.querySelector('[data-room-setting="responseHours"]').value,
      "24",
    );
    assert.deepEqual(
      [
        ...b.root.querySelector('[data-room-setting="responseHours"]').options,
      ].map((option) => Number(option.value)),
      [12, 24, 48, 72],
    );
    b.click('[data-mode="local"]');
    assert.ok(b.root.querySelector("#setup-form"));
    assert.equal(b.root.querySelector("#create-room"), null);
  } finally {
    b.close();
    await s.close();
  }
});

test("pause requests interrupt peers, a decline notifies the requester, and agreement pauses play", async () => {
  const s = await server(),
    a = browser(s.base),
    b = browser(s.base);
  try {
    await startTwo(a, b);
    a.app.getSession().stop();
    b.app.getSession().stop();
    a.click('[data-action="online-pause"]');
    await eventually(() => a.app.getSession().snapshot.pauseRequest);
    await b.app.getSession().refresh();
    assert.match(
      b.root.querySelector(".modal").textContent,
      /Charlie would like to pause/,
    );
    b.click('[data-action="online-pause-disagree"]');
    await eventually(() => !b.app.getSession().snapshot.pauseRequest);
    await a.app.getSession().refresh();
    assert.match(
      a.root.querySelector(".modal").textContent,
      /disagreed.*cancelled/,
    );
    a.click('[data-action="online-notice-ok"]');
    a.click('[data-action="online-pause"]');
    await eventually(() => a.app.getSession().snapshot.pauseRequest);
    await b.app.getSession().refresh();
    b.click('[data-action="online-pause-agree"]');
    await eventually(() => b.app.getSession().snapshot.paused);
    await a.app.getSession().refresh();
    assert.equal(a.app.getSession().snapshot.canAct, false);
    assert.equal(a.root.querySelector("#status-box .online-status"), null);
    assert.ok(a.root.querySelector(".game-shell > .online-status"));
  } finally {
    a.close();
    b.close();
    await s.close();
  }
});

test("idle prompts offer removal or a timer reset, then a later vote can end the game", async () => {
  let now = 1_000_000;
  const s = await server({ now: () => now }),
    a = browser(s.base),
    b = browser(s.base);
  try {
    await startTwo(a, b);
    a.app.getSession().stop();
    b.app.getSession().stop();
    now += 300000;
    await b.app.getSession().refresh();
    assert.match(
      b.root.querySelector(".modal").textContent,
      /Charlie qualifies for idle removal/,
    );
    b.click('[data-action="online-vote-reset"]');
    await eventually(
      () => !b.app.getSession().snapshot.removals.some((r) => r.eligible),
    );
    assert.equal(b.app.getSession().snapshot.clocks[0].dueAt, now + 300000);
    now += 300000;
    await b.app.getSession().refresh();
    b.click('[data-action="online-vote-remove"]');
    await eventually(
      () => b.app.getSession().snapshot.game.phase === "finished",
    );
    assert.deepEqual(b.app.getSession().snapshot.game.winners, [1]);
  } finally {
    a.close();
    b.close();
    await s.close();
  }
});

test("turn pop-ups acknowledge into Status Box and toggles survive polls, view changes and reopening the game", async () => {
  const s = await server(),
    a = browser(s.base),
    b = browser(s.base);
  try {
    const room = await startTwo(a, b);
    a.app.getSession().stop();
    b.app.getSession().stop();
    assert.match(a.root.querySelector(".modal").textContent, /It's your turn/);
    const scrolls = [];
    a.dom.window.scrollTo = (value) => scrolls.push(value);
    a.click('[data-action="online-turn-ok"]');
    assert.ok(scrolls.length);
    assert.equal(a.dom.window.document.activeElement.id, "status-box");
    assert.equal(
      a.root.querySelector(".view-tabs > button").dataset.action,
      "to-status",
    );
    for (const selector of [
      ".player-roster",
      ".since-last-turn",
      ".history",
      ".recovery-key",
    ])
      a.root.querySelector(selector).open = true;
    await a.app.getSession().refresh();
    for (const selector of [
      ".player-roster",
      ".since-last-turn",
      ".history",
      ".recovery-key",
    ])
      assert.equal(a.root.querySelector(selector).open, true, selector);
    a.click('[data-view="techs"]');
    for (const selector of [
      ".player-roster",
      ".since-last-turn",
      ".history",
      ".recovery-key",
    ])
      assert.equal(a.root.querySelector(selector).open, true, selector);
    await a.app.open(await a.client.resume(room));
    a.app.getSession().stop();
    for (const selector of [
      ".player-roster",
      ".since-last-turn",
      ".history",
      ".recovery-key",
    ])
      assert.equal(a.root.querySelector(selector).open, true, selector);
    assert.equal(a.root.querySelector('[data-action="online-turn-ok"]'), null);
  } finally {
    a.close();
    b.close();
    await s.close();
  }
});

test("legacy saved seats receive three-word keys without losing their original recovery credentials", async () => {
  const s = await server(),
    b = browser(s.base);
  try {
    await b.app.ready;
    const secret = Buffer.from(
      crypto.getRandomValues(new Uint8Array(32)),
    ).toString("base64url");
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
    const state = await (
      await fetch(s.base + "/rooms", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "Earlier seat", secret, settings }),
      })
    ).json();
    const oldKey = "planet-action-credits-reserve";
    const oldInvite = "action-planet-reserve-credits";
    await s.service.store.db.query(
      "UPDATE sf_room_codes SET code=? WHERE room_id=?",
      [oldInvite, state.room.id],
    );
    await s.service.registerRecovery(state.room.id, state.you, oldKey);
    b.client.remember(state, secret, oldKey);
    const session = await b.client.resume(state.room.id);
    assert.equal(session.recoveryKey.split("-").length, 3);
    const viaOldInvite = await b.client.join(oldInvite, "Earlier seat");
    assert.equal(viaOldInvite.snapshot.you, state.you);
    assert.equal(viaOldInvite.snapshot.room.members.length, 1);
    const other = new OnlineClient(undefined, fetch, s.base);
    const recovered = await other.recover(
      session.recoveryKey.toUpperCase().replaceAll("-", " "),
    );
    assert.equal(recovered.snapshot.you, state.you);
    assert.equal((await other.recover(oldKey)).snapshot.you, state.you);
    assert.equal(other.seats[state.room.id].recovery.split("-").length, 3);
    const legacy = await other.recover(`${state.room.id}.${secret}`);
    assert.equal(legacy.snapshot.you, state.you);
    assert.equal(
      (await b.client.join(session.snapshot.room.code, "Same browser")).snapshot
        .you,
      state.you,
    );
    await assert.rejects(
      () => other.recover(session.snapshot.room.code),
      /invalid/,
    );
  } finally {
    b.close();
    await s.close();
  }
});

test("choosing Pass-and-play while online availability loads keeps the chosen setup open", async () => {
  const s = await server();
  let release;
  const gate = new Promise((resolve) => (release = resolve));
  const b = browser(s.base, {
    url: "https://space-force.test/#join=space-force-planet&mode=async",
    fetcher: async (url, init) => {
      if (String(url).endsWith("/health")) await gate;
      return fetch(url, init);
    },
  });
  try {
    b.click('[data-mode="local"]');
    assert.ok(b.root.querySelector("#setup-form"));
    release();
    await b.app.ready;
    assert.ok(b.root.querySelector("#setup-form"));
    assert.equal(b.root.querySelector("#create-room"), null);
  } finally {
    release();
    b.close();
    await s.close();
  }
});

test("a colliding short recovery code is replaced without duplicating a seat or exposing its owner", async () => {
  const { freshSecret } = await import("../work/compiled/online/client.js");
  const s = await server(),
    a = browser(s.base),
    b = browser(s.base);
  try {
    await Promise.all([a.app.ready, b.app.ready]);
    const options = {
      capacity: 2,
      visibility: "private",
      format: "async",
      actionMode: "normal",
      techPreset: "random",
      events: "full",
      responseHours: 48,
      graceHours: 24,
    };
    const host = await a.client.create("One", options);
    b.client.pendingJoin = {
      room: host.room,
      name: "Two",
      secret: freshSecret(),
      recovery: host.recoveryKey,
    };
    const guest = await b.client.join(host.room, "Two");
    assert.equal(guest.snapshot.room.members.length, 2);
    assert.notEqual(guest.recoveryKey, host.recoveryKey);
    assert.equal(guest.recoveryKey.split("-").length, 3);
    const resumed = await a.client.recover(host.recoveryKey);
    assert.equal(resumed.snapshot.you, host.snapshot.you);
  } finally {
    a.close();
    b.close();
    await s.close();
  }
});

test("the online lobby shortcut focuses and scrolls to public games for either pacing mode", async () => {
  const s = await server(),
    b = browser(s.base);
  try {
    await b.app.ready;
    const intro = b.root.querySelector(".game-introduction");
    assert.match(
      intro.textContent,
      /Use fiendish cunning and powerful tech to grab as many planets as you can in this wild 2-7 player strategy game\./,
    );
    assert.match(
      intro.textContent,
      /For millennia, humankind’s expansion to the stars has been slow\. But now, a breakthrough in hyperspace engine technology triggers a race to expand across the galaxy\. Who will dominate\?/,
    );
    assert.equal(
      intro.querySelector("a").href,
      "https://www.youtube.com/watch?v=b5LjEQc_m4Y",
    );
    assert.ok(
      intro.compareDocumentPosition(b.root.querySelector(".play-mode")) &
        b.dom.window.Node.DOCUMENT_POSITION_FOLLOWING,
    );
    assert.equal(
      b.root.querySelector('[data-lobby-action="to-public-games"]'),
      null,
    );
    for (const mode of ["live", "async"]) {
      b.click(`[data-lobby-action="mode"][data-mode="${mode}"]`);
      const target = b.root.querySelector("#public-games");
      const shortcut = b.root.querySelector(
        '[data-lobby-action="to-public-games"]',
      );
      const create = b.root.querySelector("#create-room");
      assert.ok(
        shortcut.compareDocumentPosition(create) &
          b.dom.window.Node.DOCUMENT_POSITION_FOLLOWING,
      );
      target.getBoundingClientRect = () => ({ top: 725 });
      let scroll;
      b.dom.window.scrollTo = (value) => {
        scroll = value;
      };
      b.click('[data-lobby-action="to-public-games"]');
      assert.equal(b.dom.window.document.activeElement, target);
      assert.equal(scroll.top, 725);
      assert.equal(
        target.querySelector("h2").textContent,
        "Public games waiting for players",
      );
    }
    b.click('[data-lobby-action="mode"][data-mode="local"]');
    assert.equal(
      b.root.querySelector('[data-lobby-action="to-public-games"]'),
      null,
    );
  } finally {
    b.close();
    await s.close();
  }
});

test("Flexibility keeps its public action choice without a shared review or dependency step", async () => {
  const s = await server(),
    a = browser(s.base),
    b = browser(s.base);
  try {
    const { room, game } = await startSimultaneous(a, b, s);
    const record = await s.service.store.get(room);
    record.game.activeEvent = {
      id: "event.flexibility",
      owner: 0,
      round: game.round,
    };
    await s.service.store.save(record, record.version, crypto.randomUUID());
    for (const [owner, c] of [a, b].entries()) {
      const session = c.app.getSession();
      await session.refresh();
      await session.submit(
        {
          type: "simSelect",
          system: game.players[owner].home,
          slot: "produce",
        },
        session.snapshot.game.revision,
      );
    }
    await Promise.all([a, b].map((c) => c.app.getSession().refresh()));
    assert.equal(a.app.getSession().snapshot.simultaneous.chooseAction, true);
    assert.ok(a.root.querySelector('[data-action="sim-confirm-action"]'));
    assert.ok(b.root.querySelector('[data-action="commit-action"]'));
    assert.equal(
      b.root.querySelector('[data-action="sim-confirm-action"]'),
      null,
    );
    a.click('[data-action="sim-action"][data-kind="settle"]');
    a.click('[data-action="sim-confirm-action"]');
    await eventually(
      () => !a.app.getSession().snapshot.simultaneous.chooseAction,
    );
    assert.equal(
      a.app.getSession().snapshot.simultaneous.choices[0].slot,
      "produce",
    );
    assert.equal(
      a.app.getSession().snapshot.simultaneous.choices[0].action,
      "settle",
    );
    assert.ok(a.root.querySelector('[data-action="commit-action"]'));
    assert.doesNotMatch(
      a.root.textContent,
      /check dependencies|Declare dependency|Ready to act/,
    );
  } finally {
    a.close();
    b.close();
    await s.close();
  }
});

test("copied private invitations open the matching mode at the join box and join only after a name is submitted", async () => {
  const s = await server();
  try {
    for (const format of ["live", "async"]) {
      const host = browser(s.base);
      let guest;
      try {
        await host.app.ready;
        host.click(`[data-lobby-action="mode"][data-mode="${format}"]`);
        host.input('#create-room [data-lobby-field="name"]', "Host");
        host.submit("#create-room");
        await eventually(() => host.app.getSession());
        const session = host.app.getSession();
        let copied;
        Object.defineProperty(host.dom.window.navigator, "clipboard", {
          value: {
            writeText: async (value) => {
              copied = value;
            },
          },
        });
        host.click('[data-lobby-action="copy-invite"]');
        const link = host.root.querySelector(".invitation").value;
        assert.equal(copied, link);
        const hash = new URLSearchParams(new URL(link).hash.slice(1));
        assert.equal(hash.get("join"), session.snapshot.room.code);
        assert.equal(hash.get("mode"), format);
        assert.ok(!link.includes(session.recoveryKey));
        guest = browser(s.base, { url: link });
        const initial = guest.root.querySelector("#private-room");
        assert.ok(initial);
        assert.equal(guest.dom.window.document.activeElement, initial);
        assert.equal(guest.scrolls.length, 1);
        await guest.app.ready;
        const target = guest.root.querySelector("#private-room");
        assert.equal(guest.dom.window.document.activeElement, target);
        assert.equal(
          guest.scrolls.length,
          1,
          "Availability must not cause another jump",
        );
        assert.equal(
          guest.root
            .querySelector(`.play-mode[data-mode="${format}"]`)
            .getAttribute("aria-pressed"),
          "true",
        );
        assert.equal(
          guest.root.querySelector('#join-room [data-lobby-field="room"]')
            .value,
          session.snapshot.room.code,
        );
        assert.equal(guest.app.getSession(), null);
        assert.equal(
          (await s.service.store.get(session.room)).members.length,
          1,
        );
        guest.input('#join-room [data-lobby-field="name"]', "Guest");
        guest.submit("#join-room");
        await eventually(() => guest.app.getSession());
        assert.equal(guest.app.getSession().room, session.room);
        assert.equal(
          guest.app.getSession().snapshot.room.settings.format,
          format,
        );
      } finally {
        host.close();
        guest?.close();
      }
    }
  } finally {
    await s.close();
  }
});

test("older invitation links still open the join box and malformed URL encoding cannot crash the lobby", async () => {
  const s = await server();
  try {
    for (const code of [
      "space-force-planet",
      "space-force-planet-ship",
      "12345678-1234-1234-1234-123456789abc",
      "%E0%A4%A",
    ]) {
      const b = browser(s.base, {
        url: `https://space-force.test/#join=${code}`,
      });
      try {
        await b.app.ready;
        assert.ok(b.root.querySelector("#join-room"));
        assert.equal(b.dom.window.document.activeElement.id, "private-room");
        assert.equal(
          b.root
            .querySelector('.play-mode[data-mode="live"]')
            .getAttribute("aria-pressed"),
          "true",
        );
        assert.ok(
          b.root.querySelector('#join-room [data-lobby-field="room"]').value,
        );
        assert.equal(b.app.getSession(), null);
      } finally {
        b.close();
      }
    }
  } finally {
    await s.close();
  }
});

test("opening an invitation preserves a typed name and caret while availability finishes", async () => {
  const s = await server();
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const b = browser(s.base, {
    url: "https://space-force.test/#join=space-force-planet&mode=async",
    fetcher: async (url, init) => {
      if (String(url).endsWith("/health")) await gate;
      return fetch(url, init);
    },
  });
  try {
    b.input('#join-room [data-lobby-field="name"]', "Charlie");
    const input = b.root.querySelector('#join-room [data-lobby-field="name"]');
    input.focus();
    input.setSelectionRange(2, 5);
    release();
    await b.app.ready;
    const after = b.root.querySelector('#join-room [data-lobby-field="name"]');
    assert.equal(after.value, "Charlie");
    assert.equal(b.dom.window.document.activeElement, after);
    assert.equal(after.selectionStart, 2);
    assert.equal(after.selectionEnd, 5);
    assert.equal(b.scrolls.length, 1);
  } finally {
    release();
    b.close();
    await s.close();
  }
});

test("older waiting rooms keep their agreed response window until the host chooses a replacement", async () => {
  const s = await server(),
    b = browser(s.base);
  try {
    await b.app.ready;
    const session = await b.client.create("Host", {
      capacity: 3,
      format: "async",
      visibility: "private",
      actionMode: "simultaneous",
      techPreset: "random",
      events: "full",
      responseHours: 168,
      graceHours: 24,
    });
    await b.app.open(session);
    const response = b.root.querySelector(
      '[data-room-setting="responseHours"]',
    );
    assert.equal(response.value, "168");
    assert.equal(response.selectedOptions[0].disabled, true);
    assert.match(response.selectedOptions[0].textContent, /current/);
    assert.deepEqual(
      [...response.options]
        .filter((o) => !o.disabled)
        .map((o) => Number(o.value)),
      [12, 24, 48, 72],
    );
    b.input('[data-room-setting="techPreset"]', "family", "change");
    b.submit("#change-room");
    await eventually(
      () => session.snapshot.room.settings.techPreset === "family",
    );
    assert.equal(session.snapshot.room.settings.responseHours, 168);
    await eventually(
      () => !b.root.querySelector("#change-room button").disabled,
    );
    b.input('[data-room-setting="responseHours"]', "12", "change");
    b.submit("#change-room");
    await eventually(() => session.snapshot.room.settings.responseHours === 12);
    assert.equal(
      (await s.service.store.get(session.room)).settings.responseHours,
      12,
    );
    assert.equal(session.snapshot.room.settings.graceHours, 24);
  } finally {
    b.close();
    await s.close();
  }
});

test("landing and local play make no API requests; hidden lobbies defer directory refresh", async () => {
  const s = await server(),
    calls = [];
  let firstDirectory = true,
    directoryComplete = false;
  const b = browser(s.base, {
    fetcher: async (url, init) => {
      calls.push(String(url));
      if (firstDirectory && String(url).endsWith("/rooms")) {
        firstDirectory = false;
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      const response = await fetch(url, init);
      if (String(url).endsWith("/rooms")) {
        await response.clone().json();
        directoryComplete = true;
      }
      return response;
    },
  });
  try {
    await b.app.ready;
    assert.equal(calls.length, 0);
    b.click('[data-mode="local"]');
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(calls.length, 0);
    b.click('[data-mode="async"]');
    await eventually(() => calls.some((url) => url.endsWith("/rooms")));
    await eventually(
      () => !b.root.querySelector("#create-room button").disabled,
    );
    // Availability enables Create before the first directory cycle finishes.
    // Finish that cycle before measuring a later visibility-triggered refresh.
    await eventually(() => directoryComplete);
    await new Promise((resolve) => setTimeout(resolve, 0));
    Object.defineProperty(b.dom.window.document, "visibilityState", {
      configurable: true,
      value: "hidden",
    });
    b.dom.window.document.dispatchEvent(
      new b.dom.window.Event("visibilitychange"),
    );
    const before = calls.length;
    b.click('[data-lobby-action="refresh"]');
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(calls.length, before);
    Object.defineProperty(b.dom.window.document, "visibilityState", {
      configurable: true,
      value: "visible",
    });
    b.dom.window.document.dispatchEvent(
      new b.dom.window.Event("visibilitychange"),
    );
    await eventually(() => calls.length > before);
  } finally {
    b.close();
    await s.close();
  }
});
