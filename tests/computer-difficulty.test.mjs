import { computerMove } from "../work/compiled/computer-expansion.js";
import test from "node:test";
import assert from "node:assert/strict";
import {
  computerDifficulty,
  computerStrategy,
  computerDecisionOwner,
} from "../work/compiled/computer.js";
import { computerMove as original } from "./fixtures/computer-v3.mjs";
import {
  createGame,
  applyCommand,
  replayGame,
  setup,
  fixture,
  tech,
  credits,
  CARD_MAP,
  IMPLEMENTED_TECHS,
  scoreGame,
} from "./helpers.mjs";
import { restoreGame } from "../work/compiled/persistence.js";
import { sqliteStore } from "../server/sqlite.mjs";
import { OnlineService } from "../work/compiled/online/service.js";
import { harness } from "./ui-harness.mjs";

const config = (count, mode, harder = []) => ({
  techPreset: "random",
  events: "full",
  scenario: "standard",
  actionMode: mode,
  computerPlayers: Array.from({ length: count }, (_, id) => id),
  ...(harder.length ? { harderComputerPlayers: harder } : {}),
});
function finish(initial, compareEasy = false) {
  let g = initial;
  for (let n = 0; n < 2500 && g.phase !== "finished"; n++) {
    const move = computerMove(g);
    assert.ok(move);
    if (compareEasy && computerDifficulty(g, move.owner) === "easier")
      assert.deepEqual(move, original(g, move.owner));
    g = applyCommand(g, move.owner, move.command);
    if (n === 80) g = restoreGame(JSON.parse(JSON.stringify(g)));
  }
  assert.equal(g.phase, "finished");
  assert.deepEqual(replayGame(g), g);
  return g;
}
for (const mode of ["normal", "simultaneous"])
  test(`Computer (HAL) preserves every v2.1.2 decision through a complete ${mode} game`, () => {
    finish(createGame(2, 433, [], config(2, mode)), true);
  });
for (const count of [2, 3, 4, 5, 6, 7])
  for (const mode of ["normal", "simultaneous"])
    test(`${count}-player ${mode} harder computers finish, save and replay through the ordinary rules`, () => {
      const g = finish(
        createGame(
          count,
          659 + count,
          [],
          config(
            count,
            mode,
            Array.from({ length: count }, (_, id) => id),
          ),
        ),
      );
      assert.deepEqual(
        g.config.harderComputerPlayers,
        Array.from({ length: count }, (_, id) => id),
      );
    });
test("mixed difficulties preserve easier decisions and both controllers across save/restore", () => {
  const g = finish(
    createGame(4, 761, [], config(4, "simultaneous", [1, 3])),
    true,
  );
  assert.deepEqual(g.config.harderComputerPlayers, [1, 3]);
});
test("difficulty follows the delegated controller and cannot be assigned to a human-only seat", () => {
  const g = setup(3, 81, config(3, "normal", [1]));
  g.players[0].forfeited = true;
  assert.equal(computerDifficulty(g, 0), "harder");
  assert.equal(computerStrategy(g, 0), 6);
  assert.equal(computerStrategy(g, 2), 3);
  assert.throws(
    () =>
      createGame(2, 1, [], {
        ...config(2, "normal"),
        computerPlayers: [1],
        harderComputerPlayers: [0],
      }),
    /Harder computer seats/,
  );
  assert.throws(
    () =>
      createGame(2, 1, [], {
        ...config(2, "normal"),
        harderComputerPlayers: [1, 1],
      }),
    /Harder computer seats/,
  );
});
test("harder computers resolve all Events and all Tech acquisition decisions", () => {
  for (const event of Object.values(CARD_MAP).filter(
    (c) => c.type === "event",
  )) {
    let g = setup(3, 185, config(3, "normal", [0, 1, 2]));
    const other = Object.values(CARD_MAP).find(
      (c) => c.type === "event" && c.id !== event.id,
    ).id;
    g.phase = "event";
    g.pending = { kind: "eventSelect" };
    g.auction = { bids: [0, 0, 0], winner: 0, paid: 0 };
    g.revealedEvents = [event.id, other];
    g.turn = 0;
    g = applyCommand(g, 0, { type: "selectEvent", event: event.id });
    for (let n = 0; n < 180 && g.phase === "event"; n++) {
      const m = computerMove(g);
      g = applyCommand(g, m.owner, m.command);
    }
    assert.notEqual(g.phase, "event", event.id);
  }
  for (const id of IMPLEMENTED_TECHS) {
    let g = setup(2, 198, config(2, "normal", [0, 1]));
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
    for (let n = 0; n < 100 && (g.turn === 0 || g.pending); n++) {
      const m = computerMove(g);
      g = applyCommand(g, m.owner, m.command);
      if (g.turn !== 0 && !g.pending) break;
    }
    assert.equal(g.turn, 1, id);
  }
});
test("harder Migration preserves every rocket while spreading its own scoring presence and consolidating rivals", () => {
  let g = setup(2, 123, config(2, "normal", [0]));
  const homes = g.systems.filter((s) => s.planets.some((p) => p.home));
  for (const s of homes)
    for (const p of s.planets) {
      g.players.forEach((owner) => (owner.reserve += p.owners[owner.id]));
      p.owners.fill(0);
    }
  const ownHome = homes[0].planets.find((p) => p.home);
  ownHome.owners[0] = 3;
  g.players[0].reserve -= 3;
  for (const s of homes)
    for (const p of s.planets.slice(0, 3)) {
      p.owners[1] = 1;
      g.players[1].reserve--;
    }
  g.phase = "event";
  g.pending = { kind: "eventSelect" };
  g.auction = { bids: [0, 0], winner: 0, paid: 0 };
  g.revealedEvents = ["event.migration", "event.famine"];
  g.turn = 0;
  g = applyCommand(g, 0, { type: "selectEvent", event: "event.migration" });
  const before = scoreGame(g),
    totals = g.players.map((p) =>
      g.systems
        .flatMap((s) => s.planets)
        .reduce((n, pl) => n + pl.owners[p.id], 0),
    );
  const move = computerMove(g);
  assert.equal(move.command.type, "eventChoice");
  g = applyCommand(g, 0, move.command);
  assert.ok(scoreGame(g)[0].planets > before[0].planets);
  assert.ok(scoreGame(g)[1].planets < before[1].planets);
  assert.deepEqual(
    g.players.map((p) =>
      g.systems
        .flatMap((s) => s.planets)
        .reduce((n, pl) => n + pl.owners[p.id], 0),
    ),
    totals,
  );
});
for (const format of ["live", "async"])
  for (const actionMode of ["normal", "simultaneous"])
    test(`${format} ${actionMode} rooms persist mixed difficulty settings and audit the right strategy`, async () => {
      const db = sqliteStore(),
        api = new OnlineService(db.store),
        secret = Buffer.from(
          crypto.getRandomValues(new Uint8Array(32)),
        ).toString("base64url");
      try {
        let s = await api.create({
          name: "Human",
          secret,
          settings: {
            capacity: 3,
            computers: 2,
            computerDifficulties: ["easier", "harder"],
            visibility: "private",
            format,
            actionMode,
            techPreset: "random",
            events: "full",
            responseHours: 24,
            graceHours: 24,
          },
        });
        assert.deepEqual(
          s.room.members
            .filter((m) => m.computer)
            .map((m) => m.computerDifficulty),
          ["easier", "harder"],
        );
        const who = s.you,
          room = s.room.id;
        await api.lobbyAction(room, who, "ready", {
          ready: true,
          settings: s.room.settings,
        });
        s = await api.get(room, who);
        s = await api.lobbyAction(room, who, "start", {
          version: s.room.version,
        });
        let stored = await db.store.get(room);
        assert.deepEqual(stored.game.config.harderComputerPlayers, [2]);
        for (let n = 0; n < 1000 && s.game.phase !== "finished"; n++) {
          if (!s.canAct) {
            s = await api.get(room, who);
            continue;
          }
          stored = await db.store.get(room);
          const m = computerMove(stored.game, 0);
          const reply = await api.command(room, who, {
            id: crypto.randomUUID(),
            revision: s.game.revision,
            decisionId: s.decisionId,
            command: m.command,
            confirmIntent: true,
            confirmReserve: true,
          });
          assert.ok(!reply.confirmation);
          s = reply.snapshot;
        }
        assert.equal(s.game.phase, "finished");
        stored = await db.store.get(room);
        assert.deepEqual(replayGame(stored.game), stored.game);
        assert.ok(stored.audit.some((a) => a.details?.strategy === 3));
        assert.ok(stored.audit.some((a) => a.details?.strategy === 6));
      } finally {
        db.close();
      }
    });
for (const selected of ["harder", "ultron"])
test(`local seats expose all three opponent labels and save the ${selected} controller`, () => {
  const h = harness();
  try {
    const choices = [
      ...h.root.querySelector('[data-controller="1"]').options,
    ].map((o) => o.textContent);
    assert.deepEqual(choices, ["Human", "Computer (HAL)", "Computer (Skynet)", "Computer (Ultron)"]);
    h.input('[data-controller="1"]', selected);
    h.root
      .querySelector("#setup-form")
      .dispatchEvent(
        new h.window.Event("submit", { bubbles: true, cancelable: true }),
      );
    assert.deepEqual(h.app.getGame().config[selected === "harder" ? "harderComputerPlayers" : "ultronComputerPlayers"], [1]);
    assert.deepEqual(h.app.getGame().config.computerPlayers, [1]);
  } finally {
    h.close();
  }
});

test("harder Investments complete a useful purchase when later Reinforcements can cover the patrols", () => {
  const g = fixture();
  g.config.computerPlayers = [0];
  g.config.harderComputerPlayers = [0];
  g.config.events = "full";
  g.phase = "investments";
  g.players[0].reserve -= 1;
  g.players[0].invested = 1;
  g.players[0].techs.push("tech.government-incentives");
  g.players[0].reserve--;
  g.market = IMPLEMENTED_TECHS.slice();
  // Restrict the desired power through public Patents, while keeping an initial
  // 10-card-or-larger legal market and one Credit short of the purchase.
  tech(g, 1, "patents");
  for (const id of IMPLEMENTED_TECHS.filter(
    (id) =>
      ![
        "tech.rapid-advance",
        "tech.sabotage",
        "tech.government-incentives",
        "tech.patents",
      ].includes(id),
  )) {
    g.players[1].techs.push(id);
    g.players[1].reserve--;
  }
  credits(g, 0, 4);
  const move = computerMove(g, 0);
  assert.equal(move.command.type, "allocate");
  assert.equal(move.command.credits, 1);
  applyCommand(g, 0, move.command);
});

test("harder Tech purchases favour a lasting growth power over a speculative one-round blockade", () => {
  const g = fixture();
  g.config.computerPlayers = [0];
  g.config.harderComputerPlayers = [0];
  g.config.events = "full";
  g.phase = "tech";
  g.round = 2;
  g.market = IMPLEMENTED_TECHS.slice();
  tech(g, 0, "rapid-advance");
  credits(g, 0, 7);
  const move = computerMove(g, 0);
  assert.equal(move.command.type, "buy");
  assert.notEqual(move.command.tech, "tech.disruptor");
  applyCommand(g, 0, move.command);
});

test("harder computers buy an affordable Tech instead of saving against production an empty Reserve cannot supply", () => {
  const g = fixture();
  g.config.events = "full";
  g.config.computerPlayers = [0];
  g.config.harderComputerPlayers = [0];
  g.phase = "tech";
  g.round = 2;
  g.market = IMPLEMENTED_TECHS.slice();
  credits(g, 0, 3);
  g.systems[0].ships[0] += g.players[0].reserve;
  g.players[0].reserve = 0;
  const move = computerMove(g, 0);
  assert.equal(move.command.type, "buy");
  assert.ok(move.command.tech);
  applyCommand(g, 0, move.command);
});

test("harder computers can turn surplus Ships into Credits through the ordinary ATTACK control while keeping their patrol", () => {
  const g = fixture();
  g.config.computerPlayers = [0];
  g.config.harderComputerPlayers = [0];
  g.round = g.roundLimit;
  g.players[0].used = ["move", "settle", "produce"];
  const selected = g.systems.find((s) => s.tokens.at(-1) === 0);
  assert.equal(selected.ships[0], 3);
  const before = scoreGame(g)[0];
  const move = computerMove(g, 0);
  assert.equal(move.command.type, "resolve");
  assert.equal(move.command.action, "attack");
  assert.equal(move.command.attack.sacrifice, 2);
  const after = applyCommand(g, 0, move.command);
  assert.equal(after.systems.find((s) => s.id === selected.id).ships[0], 1);
  assert.equal(after.players[0].credits, 2);
  assert.equal(scoreGame(after)[0].total, before.total);
});

test("only a waiting-room host can change difficulties, and invalid lists leave settings intact", async () => {
  const db = sqliteStore(),
    api = new OnlineService(db.store),
    key = () =>
      Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString(
        "base64url",
      );
  const settings = {
    capacity: 4,
    computers: 1,
    computerDifficulties: ["easier"],
    visibility: "private",
    format: "async",
    actionMode: "simultaneous",
    techPreset: "family",
    events: "full",
    responseHours: 24,
    graceHours: 24,
  };
  try {
    const host = await api.create({ name: "Host", secret: key(), settings });
    const guest = await api.join(host.room.id, {
      name: "Guest",
      secret: key(),
    });
    await assert.rejects(
      api.lobbyAction(host.room.id, guest.you, "settings", {
        settings: { ...settings, computerDifficulties: ["harder"] },
      }),
      /Only the room host/,
    );
    await assert.rejects(
      api.lobbyAction(host.room.id, host.you, "settings", {
        settings: { ...settings, computerDifficulties: ["unknown"] },
      }),
      /Choose HAL, Skynet or Ultron/,
    );
    await assert.rejects(
      api.lobbyAction(host.room.id, host.you, "settings", {
        settings: { ...settings, computerDifficulties: ["easier", "harder"] },
      }),
      /Choose HAL, Skynet or Ultron/,
    );
    assert.deepEqual(
      (await api.get(host.room.id, host.you)).room.settings
        .computerDifficulties,
      ["easier"],
    );
    const changed = await api.lobbyAction(host.room.id, host.you, "settings", {
      settings: { ...settings, computerDifficulties: ["harder"] },
    });
    assert.equal(
      changed.room.members.find((m) => m.computer).computerDifficulty,
      "harder",
    );
  } finally {
    db.close();
  }
});
