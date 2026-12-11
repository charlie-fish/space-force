import test from "node:test";
import assert from "node:assert/strict";
import {
  computerMove,
  computerDecisionOwner,
  computerObservation,
} from "../work/compiled/computer.js";
import { computerMove as previous } from "./fixtures/computer-v2.mjs";
import {
  createGame,
  applyCommand,
  replayGame,
  hasTech,
  fixture,
  tech,
  system,
} from "./helpers.mjs";
import { restoreGame } from "../work/compiled/persistence.js";

function freeze(value) {
  if (value && typeof value === "object") {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}
function changeSecrets(game, owner) {
  const g = structuredClone(game);
  g.seed = 987654321;
  g.rng = 123456789;
  g.commands.reverse();
  g.log.push({
    revision: g.revision,
    round: g.round,
    player: null,
    text: "Unobservable history",
  });
  g.events = g.events.map((card, i) =>
    hasTech(g, owner, "foresight") && i < 2 ? card : "different-hidden-event",
  );
  g.exploreBag = g.exploreBag.map(() => "blackHole");
  for (const s of g.systems) {
    if (!s.revealed) {
      s.template = "different-hidden-design";
      s.rotation = 5;
      s.extraHoles = 3;
      s.extraWarp = true;
      s.planets = [];
    } else
      for (const p of s.planets)
        if (p.explore && !p.exploreFaceUp)
          p.explore = p.explore === "blackHole" ? "credit3" : "blackHole";
  }
  if (g.pending?.kind === "bid")
    g.auction.bids = g.auction.bids.map((bid, id) =>
      id !== owner && bid !== null ? bid + 7 : bid,
    );
  if (g.simultaneous) {
    const s = g.simultaneous;
    for (const p of g.players)
      if (p.id !== owner) {
        s.frames[p.id] = {
          pending: { kind: "bid" },
          context: null,
          started: true,
          done: true,
          version: 99,
        };
        if (s.stage === "choose" || s.stage === "insurance")
          s.choices[p.id] = {
            system: p.home,
            slot: "attack",
            action: "attack",
          };
      }
  }
  return g;
}

for (const count of [2, 4])
  for (const actionMode of ["normal", "simultaneous"])
    for (const difficulty of ["easier", "harder"])
      test(`changing hidden information cannot influence ${count}-seat ${actionMode} ${difficulty} decisions at multiple game checkpoints`, () => {
        let g = createGame(count, 181 + count, [], {
          techPreset: "random",
          events: "full",
          scenario: "standard",
          actionMode,
          computerPlayers: Array.from({ length: count }, (_, id) => id),
          ...(difficulty === "harder"
            ? {
                harderComputerPlayers: Array.from(
                  { length: count },
                  (_, id) => id,
                ),
              }
            : {}),
        });
        let checked = 0;
        for (let n = 0; n < 245 && g.phase !== "finished"; n++) {
          const owner = computerDecisionOwner(g);
          if ([0, 12, 25, 49, 84, 120, 177, 244].includes(n)) {
            const before = JSON.stringify(g);
            const changed = freeze(changeSecrets(g, owner));
            assert.deepEqual(
              computerObservation(g, owner),
              computerObservation(changed, owner),
            );
            const a = computerMove(freeze(g), owner);
            assert.deepEqual(a, computerMove(changed, owner));
            assert.equal(JSON.stringify(g), before);
            // The proposed command still goes through the unmodified authoritative rules.
            applyCommand(g, a.owner, a.command);
            checked++;
          }
          const move = previous(g, owner);
          g = applyCommand(g, owner, move.command);
        }
        assert.ok(checked >= 6);
      });

for (const difficulty of ["easier", "harder"])
  test(`${difficulty} Foresight exposes exactly its owner's next two cards; another owner's power and the remaining deck stay private`, () => {
    const g = fixture();
    g.config.computerPlayers = [0, 1];
    if (difficulty === "harder") g.config.harderComputerPlayers = [0, 1];
    g.events = [
      "event.famine",
      "event.turtling",
      "event.alliance",
      "event.migration",
    ];
    tech(g, 1, "foresight");
    assert.deepEqual(computerObservation(g, 0).events, Array(4).fill("hidden"));
    tech(g, 0, "foresight");
    assert.deepEqual(computerObservation(g, 0).events, [
      g.events[0],
      g.events[1],
      "hidden",
      "hidden",
    ]);
    assert.deepEqual(computerMove(g, 0), computerMove(changeSecrets(g, 0), 0));
    const p = g.systems[0].planets[0];
    p.explore = "credit3";
    p.exploreFaceUp = true;
    assert.equal(
      computerObservation(g, 0).systems[0].planets[0].explore,
      "credit3",
    );
  });

test("a game started by strategy 2 resumes with strategy 3 without changing any committed move or rules version", () => {
  let g = createGame(2, 641, [], {
    techPreset: "economic",
    events: "full",
    scenario: "standard",
    actionMode: "simultaneous",
    computerPlayers: [0, 1],
  });
  for (let n = 0; n < 110; n++) {
    const owner = computerDecisionOwner(g),
      move = previous(g, owner);
    g = applyCommand(g, owner, move.command);
  }
  const prefix = structuredClone(g.commands),
    engine = g.engine;
  g = restoreGame(JSON.parse(JSON.stringify(g)));
  for (let n = 0; n < 2200 && g.phase !== "finished"; n++) {
    const move = computerMove(g);
    g = applyCommand(g, move.owner, move.command);
  }
  assert.equal(g.phase, "finished");
  assert.equal(g.engine, engine);
  assert.deepEqual(g.commands.slice(0, prefix.length), prefix);
  assert.deepEqual(replayGame(g), g);
});

test("last-round allocations preserve an Eminent Domain opportunity instead of turning every spare investment into Credits", () => {
  const g = fixture();
  g.config.computerPlayers = [0];
  g.round = g.roundLimit;
  g.phase = "investments";
  const home = system(g, g.players[0].home);
  tech(g, 0, "eminent-domain");
  g.players[0].reserve -= 2;
  g.players[0].invested = 2;
  const move = computerMove(g);
  assert.equal(move.command.type, "allocate");
  assert.ok(move.command.ships[home.id] >= 1);
  applyCommand(g, 0, move.command);
});
