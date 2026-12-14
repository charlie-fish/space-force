import test from "node:test";
import assert from "node:assert/strict";
import { sqliteStore } from "../server/sqlite.mjs";
import { OnlineService } from "../work/compiled/online/service.js";
import { computerMove } from "../work/compiled/computer-expansion.js";
const key = () =>
  Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url");
for (const format of ["live", "async"])
  for (const actionMode of ["normal", "simultaneous"])
    test(`isolated ${format}/${actionMode} rooms preserve expansion settings, public Tribes, legal setup and versioned saves`, async () => {
      const db = sqliteStore(),
        api = new OnlineService(db.store);
      try {
        const host = await api.create({
            name: "A",
            secret: key(),
            settings: {
              edition: "expansion",
              capacity: 3,
              format,
              actionMode,
              visibility: "private",
              techPreset: "random",
              events: "full",
              responseHours: 24,
              graceHours: 24,
            },
          }),
          id = host.room.id,
          seats = [host.you];
        for (const name of ["B", "C"])
          seats.push((await api.join(id, { name, secret: key() })).you);
        for (const seat of seats)
          await api.lobbyAction(id, seat, "ready", {
            ready: true,
            settings: host.room.settings,
          });
        await api.lobbyAction(id, host.you, "start", {
          version: (await db.store.get(id)).version,
        });
        let room = await db.store.get(id),
          g = room.game;
        assert.equal(g.config.edition, "expansion");
        assert.equal(g.engine, "2.0.0-expansion.2");
        for (const seat of seats) {
          const snapshot = await api.get(id, seat);
          assert.ok(snapshot.game.players.every((p) => p.tribe));
          assert.ok(
            snapshot.game.systems
              .filter((s) => !s.revealed)
              .every((s) => s.template === null),
          );
        }
        for (let n = 0; g.phase === "homes" && n < 60; n++) {
          const move = computerMove(g, g.turn),
            seat = room.members.find((m) => m.playerId === move.owner).id,
            s = await api.get(id, seat);
          await api.command(id, seat, {
            id: crypto.randomUUID(),
            revision: g.revision,
            decisionId: s.decisionId,
            command: move.command,
            confirmIntent: true,
            confirmReserve: true,
          });
          room = await db.store.get(id);
          g = room.game;
        }
        assert.equal(g.phase, "plan");
        assert.equal(g.expansion.stage, "ready");
        assert.equal(room.settings.edition, "expansion");
      } finally {
        db.close();
      }
    });
