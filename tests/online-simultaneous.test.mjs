import test from "node:test";
import assert from "node:assert/strict";
import { sqliteStore } from "../server/sqlite.mjs";
import {
  OnlineService,
  decisionOwners,
  decisionActor,
} from "../work/compiled/online/service.js";
import { actionView } from "../work/compiled/simultaneous.js";
import { applyCommand, replayGame, botCommand, tech } from "./helpers.mjs";
import { simBot, planned } from "./sim-helpers.mjs";
import oldMigration from "./fixtures/v1.2.1-migration-checkpoint.json" with { type: "json" };

const key = () =>
  Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url");
async function room(count = 3, format = "live") {
  const db = sqliteStore(),
    time = { now: Date.now() },
    api = new OnlineService(db.store, () => time.now);
  const host = await api.create({
    name: "Pilot 1",
    secret: key(),
    settings: {
      capacity: count,
      format,
      visibility: "private",
      techPreset: "random",
      events: "full",
      responseHours: 48,
      graceHours: 24,
    },
  });
  const seats = [host.you];
  for (let i = 1; i < count; i++)
    seats.push(
      (await api.join(host.room.id, { name: `Pilot ${i + 1}`, secret: key() }))
        .you,
    );
  for (const seat of seats)
    await api.lobbyAction(host.room.id, seat, "ready", {
      ready: true,
      settings: host.room.settings,
    });
  const current = await db.store.get(host.room.id);
  await api.lobbyAction(host.room.id, host.you, "start", {
    version: current.version,
  });
  return { db, api, seats, id: host.room.id, time };
}
async function send(r, owner, command, snapshot) {
  const s = snapshot ?? (await r.api.get(r.id, r.seats[owner]));
  return r.api.command(r.id, r.seats[owner], {
    id: crypto.randomUUID(),
    revision: s.game.revision,
    decisionId: s.decisionId,
    command,
    confirmIntent: true,
    confirmReserve: true,
  });
}
async function toActions(r) {
  let g = (await r.db.store.get(r.id)).game;
  while (g.phase === "homes" || g.phase === "plan") {
    const command =
      g.phase === "homes"
        ? botCommand(g)
        : { type: "plan", system: g.players[g.turn].home };
    await send(r, g.turn, command);
    g = (await r.db.store.get(r.id)).game;
  }
  assert.equal(g.simultaneous.stage, "choose");
  return g;
}
async function lock(r, owner, slot = "produce", snapshot) {
  const g = (await r.db.store.get(r.id)).game;
  return send(
    r,
    owner,
    { type: "simSelect", system: g.players[owner].home, slot },
    snapshot,
  );
}

test("the server blocks early ATTACK commands and starts all attackers' async clocks only after the other actions finish", async () => {
  const r = await room(5, "async");
  try {
    await toActions(r);
    for (const [owner, slot] of [
      [0, "attack"],
      [1, "move"],
      [2, "produce"],
      [3, "settle"],
      [4, "attack"],
    ])
      await lock(r, owner, slot);
    // An ongoing v1.2 room could already have running clocks for its attackers.
    const legacy = await r.db.store.get(r.id);
    legacy.game.engine = "1.2.0";
    legacy.game.content = "event-decks-board-targets-8";
    delete legacy.game.simultaneousAttackOrderFrom;
    for (const owner of [0, 4])
      legacy.clocks[r.seats[owner]] = {
        key: `sim:1:1:resolve:${owner}:0`,
        since: r.time.now - 100 * 3_600_000,
        pauseBaseline: 0,
      };
    await r.db.store.save(legacy, legacy.version, crypto.randomUUID());
    const before = await Promise.all(
      r.seats.map((seat) => r.api.get(r.id, seat)),
    );
    assert.deepEqual(
      before.map((s) => s.canAct),
      [false, true, true, true, false],
    );
    for (const snapshot of before) {
      assert.deepEqual(snapshot.turnNames, ["Pilot 2", "Pilot 3", "Pilot 4"]);
      assert.deepEqual(
        (await r.api.seatSummary(r.id, snapshot.you)).turnNames,
        snapshot.turnNames,
      );
    }
    for (const owner of [0, 4]) {
      assert.deepEqual(before[owner].simultaneous.attackWaitingFor, [1, 2, 3]);
      assert.ok(!before[owner].clocks.some((c) => c.playerId === owner));
      assert.equal(
        before[owner].removals.find((v) => v.memberId === r.seats[owner])
          .eligible,
        false,
      );
      await assert.rejects(
        () =>
          send(
            r,
            owner,
            {
              type: "resolve",
              ...before[owner].simultaneous.choices[owner],
              invest: true,
            },
            before[owner],
          ),
        /not your decision/,
      );
    }
    r.time.now += 49 * 3_600_000;
    for (const owner of [3, 1, 2]) {
      const s = await r.api.get(r.id, r.seats[owner]);
      await send(
        r,
        owner,
        { type: "resolve", ...s.simultaneous.choices[owner], invest: true },
        s,
      );
    }
    const attacks = await Promise.all(
      [0, 4].map((owner) => r.api.get(r.id, r.seats[owner])),
    );
    for (const s of attacks) {
      assert.equal(s.canAct, true);
      assert.deepEqual(s.turnNames, ["Pilot 1", "Pilot 5"]);
      assert.deepEqual(s.simultaneous.attackWaitingFor, []);
      assert.equal(
        s.clocks.find((c) => c.playerId === s.playerId).dueAt,
        r.time.now + 48 * 3_600_000,
      );
    }
    await Promise.all(
      attacks.map((s, i) =>
        send(
          r,
          [0, 4][i],
          {
            type: "resolve",
            ...s.simultaneous.choices[s.playerId],
            invest: true,
          },
          s,
        ),
      ),
    );
    assert.equal((await r.db.store.get(r.id)).game.simultaneous.wave, 2);
  } finally {
    r.db.close();
  }
});

test("removing the last unresolved non-attacker releases all waiting ATTACK actions", async () => {
  const r = await room(3);
  try {
    await toActions(r);
    for (const [owner, slot] of [
      [0, "attack"],
      [1, "produce"],
      [2, "attack"],
    ])
      await lock(r, owner, slot);
    assert.equal((await r.api.get(r.id, r.seats[0])).canAct, false);
    await r.api.playAction(r.id, r.seats[1], "resign", {});
    for (const owner of [0, 2]) {
      const s = await r.api.get(r.id, r.seats[owner]);
      assert.equal(s.canAct, true);
      assert.deepEqual(s.simultaneous.attackWaitingFor, []);
    }
  } finally {
    r.db.close();
  }
});

test("live and asynchronous rooms default to simultaneous; saved rooms without the setting retain normal turns", async () => {
  for (const format of ["live", "async"]) {
    const r = await room(2, format);
    try {
      const state = await r.api.get(r.id, r.seats[0]);
      assert.equal(state.room.settings.actionMode, "simultaneous");
      assert.equal(state.game.config.actionMode, "simultaneous");
      const record = await r.db.store.get(r.id);
      delete record.settings.actionMode;
      delete record.game.config.actionMode;
      record.game.engine = "1.1.0";
      record.game.content = "event-decks-board-targets-8";
      await r.db.store.save(record, record.version, crypto.randomUUID());
      const recovered = await r.api.get(r.id, r.seats[0]);
      assert.equal(recovered.game.config.actionMode, undefined);
      assert.equal(recovered.game.engine, "1.4.0");
    } finally {
      r.db.close();
    }
  }
});

test("seven stale simultaneous submissions are atomically accepted, secret until reveal, then independently resolvable", async () => {
  const r = await room(7);
  try {
    await toActions(r);
    const snapshots = await Promise.all(
      r.seats.map((seat) => r.api.get(r.id, seat)),
    );
    await lock(r, 6, "produce", snapshots[6]);
    for (let owner = 0; owner < 7; owner++) {
      const s = await r.api.get(r.id, r.seats[owner]);
      assert.equal(s.game.simultaneous, undefined);
      assert.deepEqual(
        Object.keys(s.simultaneous.choices),
        owner === 6 ? ["6"] : [],
      );
      assert.ok(!JSON.stringify(s).includes('"frames"'));
      if (owner !== 6) assert.equal(s.decisionId, snapshots[owner].decisionId);
    }
    await Promise.all(
      snapshots.slice(0, 6).map((s, i) => lock(r, i, "produce", s)),
    );
    const revealed = await r.api.get(r.id, r.seats[0]);
    assert.equal(revealed.simultaneous.stage, "resolve");
    assert.equal(Object.keys(revealed.simultaneous.choices).length, 7);
    const resolving = await Promise.all(
      r.seats.map((seat) => r.api.get(r.id, seat)),
    );
    assert.ok(resolving.every((s) => s.canAct));
    await Promise.all(
      resolving.map((s, i) =>
        send(
          r,
          i,
          { type: "resolve", ...s.simultaneous.choices[i], invest: true },
          s,
        ),
      ),
    );
    const full = (await r.db.store.get(r.id)).game;
    assert.equal(full.simultaneous.wave, 2);
    assert.deepEqual(replayGame(full), full);
  } finally {
    r.db.close();
  }
});

test("reveal immediately starts parallel resolution and removed dependency controls reject API requests", async () => {
  const r = await room(3);
  try {
    await toActions(r);
    await lock(r, 0, "attack");
    await lock(r, 1, "move");
    await lock(r, 2, "settle");
    const all = await Promise.all(r.seats.map((seat) => r.api.get(r.id, seat)));
    assert.deepEqual(
      all.map((s) => s.canAct),
      [false, true, true],
    );
    assert.ok(
      all.every(
        (s) =>
          s.simultaneous.stage === "resolve" &&
          !s.simultaneous.canDeclareDependency,
      ),
    );
    await assert.rejects(
      () => r.api.playAction(r.id, r.seats[1], "dependency", { wave: 1 }),
      (e) => e.status === 404,
    );
    await assert.rejects(
      () => send(r, 1, { type: "simReady", dependency: false }),
      /review step is no longer/,
    );
    await assert.rejects(
      () => send(r, 1, { type: "simDependency", wave: 1 }),
      /no longer available/,
    );
    for (const owner of [2, 1, 0]) {
      const s = await r.api.get(r.id, r.seats[owner]);
      assert.equal(s.canAct, true);
      await send(
        r,
        owner,
        { type: "resolve", ...s.simultaneous.choices[owner], invest: true },
        s,
      );
    }
    assert.equal((await r.db.store.get(r.id)).game.simultaneous.wave, 2);
  } finally {
    r.db.close();
  }
});

test("parallel private pending chains and response clocks survive another actor's accepted action", async () => {
  const r = await room(3, "async");
  try {
    await toActions(r);
    const record = await r.db.store.get(r.id);
    tech(record.game, 0, "population-explosion");
    await r.db.store.save(record, record.version, crypto.randomUUID());
    for (let owner = 0; owner < 3; owner++) await lock(r, owner);
    let s = await r.api.get(r.id, r.seats[0]);
    await send(r, 0, { type: "resolve", ...s.simultaneous.choices[0] }, s);
    s = await r.api.get(r.id, r.seats[0]);
    assert.ok(s.game.pending);
    const due = s.clocks.find((c) => c.playerId === 0).dueAt;
    r.time.now += 60_000;
    const other = await r.api.get(r.id, r.seats[1]);
    await send(
      r,
      1,
      { type: "resolve", ...other.simultaneous.choices[1], invest: true },
      other,
    );
    const after = await r.api.get(r.id, r.seats[0]);
    assert.deepEqual(after.game.pending, s.game.pending);
    assert.equal(after.decisionId, s.decisionId);
    assert.equal(after.clocks.find((c) => c.playerId === 0).dueAt, due);
    assert.equal((await r.api.get(r.id, r.seats[2])).game.pending, null);
    await send(
      r,
      0,
      botCommand(actionView((await r.db.store.get(r.id)).game, 0)),
      s,
    );
    assert.notEqual(
      (await r.api.get(r.id, r.seats[0])).decisionId,
      s.decisionId,
    );
  } finally {
    r.db.close();
  }
});

test("forfeiting an unstarted simultaneous choice removes the wait; started mandatory effects are delegated", async () => {
  const r = await room(4);
  try {
    await toActions(r);
    await lock(r, 0);
    await r.api.playAction(r.id, r.seats[0], "resign", {});
    for (const owner of [1, 2, 3]) await lock(r, owner);
    const record = await r.db.store.get(r.id);
    tech(record.game, 1, "population-explosion");
    await r.db.store.save(record, record.version, crypto.randomUUID());
    const active = await r.api.get(r.id, r.seats[1]);
    await send(
      r,
      1,
      { type: "resolve", ...active.simultaneous.choices[1] },
      active,
    );
    assert.equal(
      (await r.api.get(r.id, r.seats[1])).game.pending.kind,
      "action",
    );
    await r.api.playAction(r.id, r.seats[1], "resign", {});
    let delegated = await r.api.get(r.id, r.seats[2]);
    assert.equal(delegated.actingFor, 1);
    assert.equal(
      delegated.clocks.filter((c) => c.memberId === r.seats[2]).length,
      1,
    );
    for (let n = 0; delegated.actingFor === 1 && n < 30; n++) {
      const g = (await r.db.store.get(r.id)).game;
      await send(r, 2, botCommand(actionView(g, 1)), delegated);
      delegated = await r.api.get(r.id, r.seats[2]);
    }
    assert.equal(delegated.actingFor, null);
    const full = (await r.db.store.get(r.id)).game;
    assert.ok(
      full.systems.every((s) => !s.tokens.includes(0) && !s.tokens.includes(1)),
    );
    for (const owner of [2, 3]) {
      const s = await r.api.get(r.id, r.seats[owner]);
      await send(
        r,
        owner,
        { type: "resolve", ...s.simultaneous.choices[owner], invest: true },
        s,
      );
    }
    assert.equal((await r.db.store.get(r.id)).game.simultaneous.wave, 2);
  } finally {
    r.db.close();
  }
});

test("full live and asynchronous simultaneous rooms retain final state, scores and exact replay", async () => {
  for (const format of ["live", "async"]) {
    const r = await room(3, format);
    try {
      let g = (await r.db.store.get(r.id)).game;
      for (let n = 0; g.phase !== "finished" && n < 3000; n++) {
        const { owner, command } = simBot(g),
          actor = decisionActor(g, owner);
        await send(r, actor, command);
        g = (await r.db.store.get(r.id)).game;
      }
      assert.equal(g.phase, "finished");
      assert.deepEqual(replayGame(g), g);
      assert.deepEqual(
        (await r.api.get(r.id, r.seats[0])).game.scores,
        g.scores,
      );
    } finally {
      r.db.close();
    }
  }
});

test("online Migration validates both systems, persists cross-system placements and retries without moving twice", async () => {
  const r = await room(3, "async");
  try {
    const g = replayGame({
      ...oldMigration,
      commands: oldMigration.commands.slice(0, -1),
    });
    assert.equal(g.pending.event, "event.migration");
    const record = await r.db.store.get(r.id);
    record.game = g;
    record.settings.actionMode = "normal";
    await r.db.store.save(record, record.version, crypto.randomUUID());
    const owner = g.turn,
      ids = [g.players[owner].home, g.players[(owner + 1) % 3].home];
    const source = g.systems
      .find((s) => s.id === ids[0])
      .planets.find((p) => p.home);
    const destination = g.systems
      .find((s) => s.id === ids[1])
      .planets.find((p) => !p.home);
    const placements = {
      [source.id]: source.owners.slice(),
      [destination.id]: destination.owners.slice(),
    };
    placements[source.id][owner]--;
    placements[destination.id][owner]++;
    const before = await r.api.get(r.id, r.seats[owner]);
    await assert.rejects(
      () => send(r, owner, { type: "eventChoice", systems: [ids[0]] }, before),
      /two/,
    );
    const request = {
      id: crypto.randomUUID(),
      revision: g.revision,
      decisionId: before.decisionId,
      command: { type: "eventChoice", systems: ids, settlements: placements },
    };
    const first = await r.api.command(r.id, r.seats[owner], request);
    const retry = await r.api.command(r.id, r.seats[owner], request);
    assert.equal(first.snapshot.game.revision, retry.snapshot.game.revision);
    const full = (await r.db.store.get(r.id)).game;
    assert.equal(
      full.systems
        .find((s) => s.id === ids[1])
        .planets.find((p) => p.id === destination.id).owners[owner],
      destination.owners[owner] + 1,
    );
    assert.deepEqual(full.commands.at(-1).command.systems, ids);
    assert.deepEqual(replayGame(full), full);
  } finally {
    r.db.close();
  }
});

test("Flexibility's public choice has its own clock and choosing ATTACK waits without timing out", async () => {
  const r = await room(3, "async");
  try {
    await toActions(r);
    const record = await r.db.store.get(r.id);
    record.game.activeEvent = {
      id: "event.flexibility",
      owner: 1,
      round: record.game.round,
    };
    await r.db.store.save(record, record.version, crypto.randomUUID());
    for (const [owner, slot] of [
      [0, "attack"],
      [1, "move"],
      [2, "produce"],
    ])
      await lock(r, owner, slot);
    const chooser = await r.api.get(r.id, r.seats[1]);
    assert.equal(chooser.canAct, true);
    assert.equal(chooser.simultaneous.chooseAction, true);
    assert.ok(chooser.clocks.some((c) => c.playerId === 1));
    await send(r, 1, { type: "simAction", action: "attack" }, chooser);
    const waiting = await r.api.get(r.id, r.seats[1]);
    assert.equal(waiting.canAct, false);
    assert.deepEqual(waiting.simultaneous.attackWaitingFor, [2]);
    assert.ok(!waiting.clocks.some((c) => c.playerId === 1));
    r.time.now += 49 * 3_600_000;
    const other = await r.api.get(r.id, r.seats[2]);
    await send(
      r,
      2,
      { type: "resolve", ...other.simultaneous.choices[2], invest: true },
      other,
    );
    const unlocked = await r.api.get(r.id, r.seats[1]);
    assert.equal(unlocked.canAct, true);
    assert.equal(
      unlocked.clocks.find((c) => c.playerId === 1).dueAt,
      r.time.now + 48 * 3_600_000,
    );
  } finally {
    r.db.close();
  }
});
