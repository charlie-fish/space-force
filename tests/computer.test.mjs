import { humanTestCommand } from "./computer-driver.mjs";
import { computerMove } from "../work/compiled/computer-expansion.js";
import test from "node:test";
import assert from "node:assert/strict";
import { sqliteStore } from "../server/sqlite.mjs";
import {
  computerObservation,
  chooseComputerCommand,
  computerDecisionOwner,
} from "../work/compiled/computer.js";
import {
  OnlineService,
  decisionOwners,
} from "../work/compiled/online/service.js";
import {
  createGame,
  applyCommand,
  replayGame,
  setup,
  fixture,
  tech,
  ships,
  settlement,
  credits,
  CARD_MAP,
  IMPLEMENTED_TECHS,
} from "./helpers.mjs";
import { restoreGame } from "../work/compiled/persistence.js";
import { harness } from "./ui-harness.mjs";
import { planned } from "./sim-helpers.mjs";

const config = (count, actionMode = "normal", extra = {}) => ({
  techPreset: "random",
  events: "full",
  scenario: "standard",
  actionMode,
  computerPlayers: Array.from({ length: count }, (_, id) => id),
  ...extra,
});
function complete(initial) {
  let g = initial;
  for (let n = 0; n < 2400 && g.phase !== "finished"; n++) {
    const move = computerMove(g);
    assert.ok(move, `No computer for ${g.phase}/${g.pending?.kind}`);
    const before = JSON.stringify(g);
    g = applyCommand(g, move.owner, move.command);
    assert.notEqual(JSON.stringify(g), before);
    if (n === 70) g = restoreGame(JSON.parse(JSON.stringify(g)));
  }
  assert.equal(g.phase, "finished");
  assert.deepEqual(replayGame(g), g);
  assert.ok(
    g.commands.some(({ command }) => command.type === "buy" && command.tech),
  );
  assert.ok(g.scores.some((score) => score.planets > 1));
  return g;
}
for (const count of [2, 3, 4, 5, 6, 7])
  for (const mode of ["normal", "simultaneous"])
    test(`computer players finish and replay a ${count}-seat ${mode} game, including a saved checkpoint`, () => {
      complete(createGame(count, 103 + count, [], config(count, mode)));
    });

test("the strategy boundary masks unrevealed systems, Explore results, deck order and other sealed bids", () => {
  const g = setup(3, 55, config(3));
  g.systems.find((s) => s.revealed && s.planets.length).planets[0].explore =
    "otherShips";
  const mutated = structuredClone(g);
  mutated.seed = 123456;
  mutated.rng = 999;
  mutated.events.reverse();
  mutated.exploreBag.reverse();
  for (const s of mutated.systems.filter((s) => !s.revealed)) {
    s.template = "secret-other-design";
    s.rotation = 5;
    s.planets = [];
  }
  for (const s of mutated.systems)
    for (const p of s.planets)
      if (p.explore && !p.exploreFaceUp) p.explore = "blackHole";
  assert.deepEqual(
    computerObservation(g, g.turn),
    computerObservation(mutated, g.turn),
  );
  assert.deepEqual(computerMove(g), computerMove(mutated));
  g.phase = "event";
  g.pending = { kind: "bid" };
  g.revealedEvents = ["event.capital-injection", "event.famine"];
  g.auction = { bids: [null, 1, null], winner: null, paid: 0 };
  const other = structuredClone(g);
  other.auction.bids[1] = 9;
  assert.deepEqual(computerMove(g, 0), computerMove(other, 0));
  tech(g, 0, "foresight");
  assert.deepEqual(
    computerObservation(g, 0).events.slice(0, 2),
    g.events.slice(0, 2),
  );
  assert.ok(
    computerObservation(g, 0)
      .events.slice(2)
      .every((id) => id === "hidden"),
  );
});

test("another player's locked simultaneous choice cannot change the computer's secret selection", () => {
  let g = setup(3, 79, config(3, "simultaneous"));
  while (g.phase === "plan")
    g = applyCommand(g, g.turn, {
      type: "plan",
      system: g.players[g.turn].home,
    });
  const other = structuredClone(g),
    id = g.simultaneous.participants[1],
    owner = g.simultaneous.participants[0];
  other.simultaneous.choices[id] = {
    system: g.players[id].home,
    slot: "attack",
    action: "attack",
  };
  assert.deepEqual(computerObservation(g, owner).simultaneous.choices, {});
  assert.deepEqual(computerMove(g, owner), computerMove(other, owner));
});

test("computer attacks wait for human non-attack actions and observation scoring never mutates state", () => {
  let g = planned(3);
  g.config.computerPlayers = [1];
  for (const [owner, slot] of [
    [0, "move"],
    [1, "attack"],
    [2, "produce"],
  ])
    g = applyCommand(g, owner, {
      type: "simSelect",
      system: g.players[owner].home,
      slot,
    });
  assert.equal(computerDecisionOwner(g), null);
  const raw = JSON.stringify(g);
  const view = computerObservation(g, 1);
  const freeze = (value) => {
    if (value && typeof value === "object") {
      Object.values(value).forEach(freeze);
      Object.freeze(value);
    }
    return value;
  };
  freeze(view);
  assert.equal(chooseComputerCommand(view).type, "resolve");
  assert.equal(JSON.stringify(g), raw);
});

test("computer attacks obey Death Sun, shared planets, Patrol and Black Cloud", () => {
  const g = fixture(),
    s = g.systems[0];
  g.config.computerPlayers = [0];
  tech(g, 0, "death-sun");
  tech(g, 1, "patrol");
  ships(g, s, 0, 3);
  ships(g, s, 1, 2);
  settlement(g, s, 0, 0, 1);
  settlement(g, s, 0, 1, 1);
  const view = computerObservation(g, 0);
  const command = chooseComputerCommand(view);
  if (command.action === "attack" && !command.invest) {
    assert.equal(command.attack.settlements[s.planets[0].id], undefined);
    assert.ok(command.attack.sacrifice <= s.ships[0]);
  }
  applyCommand(g, 0, command);
  g.activeEvent = { id: "event.black-cloud", owner: 1, round: g.round };
  g.config.events = "full";
  const cloud = chooseComputerCommand(computerObservation(g, 0));
  if (cloud.action === "attack" && !cloud.invest)
    assert.equal(Object.keys(cloud.attack.ships).length, 0);
  applyCommand(g, 0, cloud);
});

test("computers resolve every Event card, including forced decisions and board redistribution", () => {
  for (const event of Object.values(CARD_MAP).filter(
    (card) => card.type === "event",
  )) {
    let g = setup(3, 185, config(3));
    const other = Object.values(CARD_MAP).find(
      (card) => card.type === "event" && card.id !== event.id,
    ).id;
    g.phase = "event";
    g.pending = { kind: "eventSelect" };
    g.auction = { bids: [0, 0, 0], winner: 0, paid: 0 };
    g.revealedEvents = [event.id, other];
    g.turn = 0;
    g = applyCommand(g, 0, { type: "selectEvent", event: event.id });
    for (let n = 0; n < 160 && g.phase === "event"; n++) {
      const move = computerMove(g);
      assert.ok(move, event.id);
      g = applyCommand(g, move.owner, move.command);
    }
    assert.notEqual(g.phase, "event", event.id);
  }
});

test("every Tech's acquisition decision is resolved, and the five-Tech action chain completes", () => {
  for (const id of IMPLEMENTED_TECHS) {
    let g = setup(2, 198, config(2));
    g.market = IMPLEMENTED_TECHS.slice();
    credits(g, 0, 12);
    tech(g, 1, "research-lab");
    g.phase = "tech";
    g.turn = 0;
    g = applyCommand(g, 0, {
      type: "buy",
      tech: id,
      ...(id === "tech.sabotage"
        ? {
            value: Number(CARD_MAP["tech.research-lab"].cost),
            target: { player: 1, tech: "tech.research-lab" },
          }
        : {}),
    });
    for (let n = 0; n < 80 && (g.turn === 0 || g.pending); n++) {
      const move = computerMove(g);
      g = applyCommand(g, move.owner, move.command);
      if (g.turn !== 0 && !g.pending) break;
    }
    assert.equal(g.turn, 1, id);
  }
  complete(
    createGame(
      3,
      205,
      [],
      config(3, "normal", {
        techPreset: "chains",
        scenario: "five-tech-chain",
      }),
    ),
  );
});

test("Flexible Economy replenishes Reserve before the computer completes a limited effect", () => {
  let g = fixture();
  g.config.computerPlayers = [0];
  tech(g, 0, "flexible-economy");
  credits(g, 0, 5);
  ships(g, g.systems[0], 0, g.players[0].reserve);
  g = applyCommand(g, 0, {
    type: "resolve",
    system: g.systems[0].id,
    action: "produce",
  });
  assert.equal(g.pending.kind, "reserve");
  let move = computerMove(g);
  assert.equal(move.command.type, "returnCredits");
  g = applyCommand(g, move.owner, move.command);
  move = computerMove(g);
  assert.equal(move.command.type, "completeReserve");
  g = applyCommand(g, move.owner, move.command);
  assert.notEqual(g.pending?.kind, "reserve");
});

const key = () =>
  Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url");
const roomSettings = (format, actionMode, computers = 2) => ({
  capacity: 3,
  computers,
  visibility: "private",
  format,
  actionMode,
  techPreset: "random",
  events: "full",
  responseHours: 24,
  graceHours: 24,
});
async function computerTable(
  format = "live",
  mode = "simultaneous",
  extra = {},
) {
  const db = sqliteStore(),
    api = new OnlineService(db.store);
  let snap = await api.create({
    name: "Human",
    secret: key(),
    settings: { ...roomSettings(format, mode), ...extra },
  });
  const room = snap.room.id,
    who = snap.you;
  await api.lobbyAction(room, who, "ready", {
    ready: true,
    settings: snap.room.settings,
  });
  snap = await api.get(room, who);
  snap = await api.lobbyAction(room, who, "start", {
    version: snap.room.version,
  });
  return { db, api, room, who, snap };
}
for (const format of ["live", "async"])
  for (const mode of ["normal", "simultaneous"])
    test(`${format} online ${mode} computers play server-side through an entire game without a second browser`, async () => {
      const t = await computerTable(format, mode);
      try {
        let snap = t.snap;
        for (
          let step = 0;
          step < 1300 && snap.game.phase !== "finished";
          step++
        ) {
          if (!snap.canAct) {
            snap = await t.api.get(t.room, t.who);
            continue;
          }
          const record = await t.db.store.get(t.room),
            owner = decisionOwners(record.game).find(
              (id) => id === snap.playerId || record.game.players[id].forfeited,
            );
          const command = humanTestCommand(record.game, owner);
          const result = await t.api.command(t.room, t.who, {
            id: crypto.randomUUID(),
            revision: snap.game.revision,
            decisionId: snap.decisionId,
            command,
            confirmIntent: true,
            confirmReserve: true,
          });
          assert.ok(!result.confirmation);
          snap = result.snapshot;
        }
        assert.equal(snap.game.phase, "finished");
        const stored = await t.db.store.get(t.room);
        assert.deepEqual(replayGame(stored.game), stored.game);
        assert.ok(
          stored.audit.some((entry) =>
            entry.action.startsWith("Computer accepted"),
          ),
        );
        assert.ok(
          snap.room.members
            .filter((m) => m.computer)
            .every((m) => m.ready && m.connected),
        );
        assert.ok(snap.clocks.every((c) => c.memberId === t.who));
      } finally {
        t.db.close();
      }
    });

test("computer rooms enforce capacity, host control, readiness and private seats", async () => {
  const db = sqliteStore(),
    api = new OnlineService(db.store);
  try {
    for (const computers of [-1, 1.5, 3, "2"])
      await assert.rejects(
        () =>
          api.create({
            name: "Host",
            secret: key(),
            settings: roomSettings("live", "normal", computers),
          }),
        /computer seats/,
      );
    let snap = await api.create({
      name: "Host",
      secret: key(),
      settings: roomSettings("live", "normal", 1),
    });
    assert.equal(snap.room.members.length, 2);
    assert.equal(snap.room.members[1].computer, true);
    const bot = snap.room.members[1];
    await assert.rejects(
      () =>
        api.lobbyAction(snap.room.id, bot.id, "ready", {
          ready: false,
          settings: snap.room.settings,
        }),
      /controlled by the server/,
    );
    await assert.rejects(
      () => api.authenticate(snap.room.id, key()),
      /invalid/,
    );
    const guest = await api.join(snap.room.id, {
      name: "Guest",
      secret: key(),
    });
    assert.equal(guest.room.members.filter((m) => m.computer)[0].ready, true);
    await assert.rejects(
      () =>
        api.lobbyAction(snap.room.id, guest.you, "settings", {
          settings: roomSettings("live", "normal", 2),
        }),
      /Only the room host/,
    );
    await assert.rejects(
      () =>
        api.lobbyAction(snap.room.id, snap.you, "settings", {
          settings: { ...roomSettings("live", "normal", 2), capacity: 3 },
        }),
      /more players/,
    );
    snap = await api.lobbyAction(snap.room.id, snap.you, "settings", {
      settings: { ...snap.room.settings, computers: 0 },
    });
    assert.equal(snap.room.members.length, 2);
    assert.ok(snap.room.members.every((m) => !m.computer && !m.ready));
  } finally {
    db.close();
  }
});

test("concurrent refreshes apply computer decisions once and pause stops all automatic turns", async () => {
  const t = await computerTable("async", "normal");
  try {
    const stored = await t.db.store.get(t.room),
      revision = stored.version;
    stored.game = applyCommand(stored.game, 0, {
      type: "home",
      system: stored.game.systems.find((s) => s.planets.some((p) => p.home)).id,
    });
    await t.db.store.save(stored, revision, crypto.randomUUID());
    await t.api.playAction(t.room, t.who, "pause", {});
    const paused = await t.db.store.get(t.room),
      pausedRevision = paused.game.revision;
    assert.notEqual(paused.pause.since, null);
    await Promise.all(
      Array.from({ length: 5 }, () => t.api.get(t.room, t.who)),
    );
    assert.equal((await t.db.store.get(t.room)).game.revision, pausedRevision);
    await t.api.playAction(t.room, t.who, "pause", { resume: true });
    await Promise.all(
      Array.from({ length: 5 }, () => t.api.get(t.room, t.who)),
    );
    const final = (await t.db.store.get(t.room)).game;
    assert.equal(
      final.commands.filter(
        ({ actor, command }) => actor !== 0 && command.type === "home",
      ).length,
      2,
    );
    assert.equal(computerDecisionOwner(final), null);
    assert.deepEqual(replayGame(final), final);
  } finally {
    t.db.close();
  }
});

test("local setup saves controller choices and a resumed computer turn advances without taking a human turn", async () => {
  const h = harness();
  try {
    assert.equal(h.root.querySelector('[data-controller="1"]').value, "human");
    h.input('[data-controller="1"]', "computer");
    assert.equal(h.root.querySelector('[data-name="1"]').value, "HAL 1");
    h.root
      .querySelector("#setup-form")
      .dispatchEvent(
        new h.window.Event("submit", { bubbles: true, cancelable: true }),
      );
    const g = h.app.getGame();
    assert.deepEqual(g.config.computerPlayers, [1]);
    const home = g.systems.find((s) => s.planets.some((p) => p.home));
    h.app.setGame(applyCommand(g, 0, { type: "home", system: home.id }));
    assert.match(h.root.textContent, /Computer is deciding/);
    for (let i = 0; i < 150 && h.app.getGame().phase === "homes"; i++)
      await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(h.app.getGame().phase, "plan");
    assert.equal(h.app.getGame().turn, 0);
    assert.equal(h.app.getGame().commands.length, 2);
    await new Promise((resolve) => setTimeout(resolve, 230));
    assert.equal(h.app.getGame().commands.length, 2);
  } finally {
    h.close();
  }
});
