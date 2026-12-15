import { LEGACY_BASE_ENGINE, LEGACY_BASE_CONTENT } from "../work/compiled/version.js";
import test from "node:test";
import assert from "node:assert/strict";
import {
  computerMove,
  computerDecisionOwner,
} from "../work/compiled/computer.js";
import { computerMove as previous } from "./fixtures/computer-v1.mjs";
import {
  createGame,
  applyCommand,
  replayGame,
  fixture,
  setup,
  tech,
  credits,
  ships,
  settlement,
  production,
  scoreGame,
} from "./helpers.mjs";
import { computerMove as strategy2 } from "./fixtures/computer-v2.mjs";

test("the stronger opponent wins a majority of seat-swapped fresh-map games against the frozen v2.1 strategy", () => {
  let wins = 0,
    margin = 0,
    games = 0;
  const seeds = [1009, 2027, 3011, 4001];
  for (const mode of ["normal", "simultaneous"])
    for (const seed of seeds)
      for (const seat of [0, 1]) {
        let g = historicalGame(2, seed, [], {
          techPreset: ["random", "family", "cunning", "economic"][
            seeds.indexOf(seed)
          ],
          events: seed === 4001 ? "simpler" : "full",
          scenario: "standard",
          actionMode: mode,
          computerPlayers: [0, 1],
        });
        for (let n = 0; n < 1800 && g.phase !== "finished"; n++) {
          const owner = computerDecisionOwner(g),
            move = (owner === seat ? computerMove : previous)(g, owner);
          g = applyCommand(g, owner, move.command);
        }
        assert.equal(g.phase, "finished");
        assert.deepEqual(replayGame(g), g);
        games++;
        if (g.winners.includes(seat)) wins += 1 / g.winners.length;
        margin += g.scores[seat].total - g.scores[1 - seat].total;
      }
  assert.equal(games, 16);
  assert.ok(
    wins >= 10,
    `Only ${wins}/${games} win share against the previous strategy`,
  );
  assert.ok(margin > 0, `Negative cumulative score margin: ${margin}`);
});

test("the auction strategy does not pay for a winning zero bid or exceed a public rival budget unnecessarily", () => {
  const g = setup(2, 404, {
    techPreset: "family",
    scenario: "standard",
    events: "full",
    computerPlayers: [0, 1],
  });
  g.phase = "event";
  g.pending = { kind: "bid" };
  g.turn = g.first = 0;
  g.revealedEvents = ["event.vorsprung", "event.capital-injection"];
  g.auction = { bids: [null, null], winner: null, paid: 0 };
  credits(g, 0, 10);
  assert.deepEqual(computerMove(g).command, { type: "bid", amount: 0 });
  credits(g, 1, 1);
  assert.equal(computerMove(g).command.amount, 1);
  g.first = 1;
  assert.equal(computerMove(g).command.amount, 2);
});

test("strategy 3 beats the frozen strategy 2 across all seat-swapped development maps and both action modes", () => {
  let wins = 0,
    margin = 0,
    games = 0;
  for (const actionMode of ["normal", "simultaneous"])
    for (const seed of [113, 227, 349])
      for (const seat of [0, 1]) {
        let g = historicalGame(2, seed, [], {
          techPreset: "random",
          events: "full",
          scenario: "standard",
          actionMode,
          computerPlayers: [0, 1],
        });
        for (let n = 0; n < 2200 && g.phase !== "finished"; n++) {
          const owner = computerDecisionOwner(g),
            move = (owner === seat ? computerMove : strategy2)(g, owner);
          g = applyCommand(g, owner, move.command);
        }
        assert.equal(g.phase, "finished");
        assert.deepEqual(replayGame(g), g);
        games++;
        if (g.winners.includes(seat)) wins += 1 / g.winners.length;
        margin += g.scores[seat].total - g.scores[1 - seat].total;
      }
  assert.equal(games, 12);
  assert.ok(wins > games / 2, `${wins}/${games} win share against strategy 2`);
  assert.ok(margin > 0, `Cumulative score margin ${margin}`);
});

test("the computer preserves an irreplaceable patrol rather than sacrifice it in an unfavourable exchange", () => {
  const g = fixture(),
    s = g.systems[1];
  g.config.computerPlayers = [0];
  for (const planet of s.planets)
    for (const p of g.players) {
      p.reserve += planet.owners[p.id];
      planet.owners[p.id] = 0;
    }
  g.systems.forEach((tile) => (tile.tokens = []));
  s.tokens = [0];
  g.players[0].used = ["move", "settle", "produce"];
  ships(g, s, 0, 2);
  ships(g, s, 1, 4);
  const move = computerMove(g);
  assert.equal(move.command.action, "attack");
  assert.equal(move.command.invest, true);
  applyCommand(g, move.owner, move.command);
});

test("Strategic Stall is used once when it can improve the final placement order", () => {
  let g = setup(2, 888);
  g.config.computerPlayers = [0];
  tech(g, 0, "strategic-stall");
  let move = computerMove(g);
  assert.equal(move.command.type, "planPass");
  g = applyCommand(g, move.owner, move.command);
  g = applyCommand(g, g.turn, { type: "plan", system: g.players[g.turn].home });
  move = computerMove(g);
  assert.equal(move.command.type, "plan");
  applyCommand(g, move.owner, move.command);
});

test("final-round production favours Credits once movement and settlement slots are spent", () => {
  const g = fixture(),
    s = g.systems[0];
  g.config.computerPlayers = [0];
  g.round = g.roundLimit;
  g.players[0].used = ["move", "settle", "attack"];
  const move = computerMove(g);
  assert.equal(move.command.action, "produce");
  assert.equal(move.command.invest, undefined);
  assert.equal(
    move.command.credits,
    Math.min(g.players[0].reserve, production(g, s)),
  );
  applyCommand(g, move.owner, move.command);
});

test("final Investments become Credits once every legal system already has a patrol", () => {
  const g = fixture();
  g.config.computerPlayers = [0];
  g.round = g.roundLimit;
  g.phase = "investments";
  g.systems.forEach((s) => {
    s.tokens = [];
  });
  g.players[0].reserve -= 3;
  g.players[0].invested = 3;
  const move = computerMove(g);
  assert.equal(move.command.type, "allocate");
  assert.equal(move.command.credits, 3);
  assert.deepEqual(move.command.ships, {});
  applyCommand(g, move.owner, move.command);
});

test("an attack finishes a rival patrol and small settlement instead of spending sacrifices on an unfinished larger target", () => {
  const g = fixture(),
    s = g.systems[0];
  g.config.computerPlayers = [0];
  g.players[0].used = ["move", "settle", "produce"];
  g.players[0].reserve += s.ships[0];
  s.ships[0] = 0;
  ships(g, s, 0, 3);
  ships(g, s, 1, 2);
  const counts = [3, 1, 2];
  for (let i = 1; i < s.planets.length; i++)
    settlement(
      g,
      s,
      i,
      1,
      Math.min(s.planets[i].capacity, counts[(i - 1) % counts.length]),
    );
  const move = computerMove(g, 0),
    old = strategy2(g, 0);
  const next = applyCommand(g, 0, move.command),
    baseline = applyCommand(g, 0, old.command);
  const margin = (game) => {
    const scores = scoreGame(game);
    return scores[0].total - scores[1].total;
  };
  assert.ok(margin(next) > margin(baseline));
  assert.ok(next.systems[0].ships[0] > 0, "Keep our own patrol");
  assert.equal(next.systems[0].ships[1], 0);
});

// The frozen comparison policies predate the selectable opponent-home rule.
function historicalGame(...args) {
  const game = createGame(...args);
  game.engine = LEGACY_BASE_ENGINE;
  game.content = LEGACY_BASE_CONTENT;
  return game;
}
