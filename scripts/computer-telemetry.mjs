// Synthetic benchmark measurements only; never imported by the game or service.
import { scoreGame, attackCost } from "../work/compiled/engine.js";
import { actionView } from "../work/compiled/simultaneous.js";

export function telemetry(count, harderSeat, strategies) {
  const players = Array.from({ length: count }, (_, id) => ({
    id,
    difficulty: strategies ? "harder" : id === harderSeat ? "harder" : "easier",
    ...(strategies ? { strategy: strategies[id] } : {}),
    blockingPlacements: 0,
    remoteBlockingPlacements: 0,
    heldBlocks: 0,
    purchases: [],
    production: [],
    sacrifices: 0,
    surplusSacrifices: 0,
    financialAttacks: 0,
    opposingPointsRemoved: 0,
    ownPatrolsLost: 0,
    banking: 0,
    investments: 0,
    freeActions: 0,
    emptyReserveRounds: new Set(),
    featureImpacts: [],
  }));
  return {
    accept(before, after, owner, command) {
      const view = actionView(before, owner);
      if (command.type === "plan") {
        const target = before.systems.find((s) => s.id === command.system);
        const top = target?.tokens.at(-1);
        if (top !== undefined && top !== owner) {
          players[owner].blockingPlacements++;
          if (
            !target.ships[owner] &&
            !target.planets.some((p) => p.owners[owner])
          )
            players[owner].remoteBlockingPlacements++;
        }
      }
      if (
        command.type === "resolve" &&
        before.systems.some(
          (s) =>
            s.id !== command.system &&
            s.tokens.at(-1) === owner &&
            s.tokens.some((id) => id !== owner),
        )
      )
        players[owner].heldBlocks++;
      const entries = after.log.slice(before.log.length);
      if (
        (command.type === "act" || command.type === "resolve") &&
        command.attack &&
        !command.invest &&
        entries.some(
          (entry) =>
            entry.player === owner && /^Sacrificed \d+ Ships;/.test(entry.text),
        )
      ) {
        const count = (xs = {}) => Object.values(xs).reduce((a, b) => a + b, 0);
        const attack = command.attack;
        const surplus =
          attack.sacrifice -
          attackCost(
            view,
            count(attack.ships),
            Object.values(attack.settlements ?? {}).reduce(
              (n, targets) => n + count(targets),
              0,
            ),
          );
        if (surplus > 0) {
          players[owner].surplusSacrifices += surplus;
          players[owner].financialAttacks++;
        }
      }
      for (const entry of entries) {
        if (entry.player === null) continue;
        const p = players[entry.player];
        let m;
        if ((m = entry.text.match(/^Produced (\d+) Credits and (\d+) Ships/)))
          p.production.push({
            round: before.round,
            credits: +m[1],
            ships: +m[2],
          });
        if ((m = entry.text.match(/^Bought (.+) for (\d+) Credits\./)))
          p.purchases.push({
            round: before.round,
            tech: m[1],
            paid: +m[2],
            source: command.type,
          });
        if ((m = entry.text.match(/^Banking: invested (\d+)/)))
          p.banking += +m[1];
        if ((m = entry.text.match(/^Invested (\d+)/))) p.investments += +m[1];
        if (entry.text.includes(": begin a free ")) p.freeActions++;
        if ((m = entry.text.match(/^Sacrificed (\d+) Ships;/))) {
          p.sacrifices += +m[1];
          const a = scoreGame(before),
            b = scoreGame(after);
          p.opposingPointsRemoved += a
            .filter((s) => s.player !== owner)
            .reduce((n, s) => n + Math.max(0, s.total - b[s.player].total), 0);
          p.ownPatrolsLost += Math.max(0, a[owner].systems - b[owner].systems);
        }
      }
      for (const p of after.players) {
        if (after.phase === "actions" && p.reserve === 0)
          players[p.id].emptyReserveRounds.add(after.round);
        if (!before.players[p.id].home && p.home) {
          const home = after.systems.find((s) => s.id === p.home);
          players[p.id].home = home.template;
          const planets = home.planets
            .filter((p) => !p.home && !p.blocked)
            .sort((a, b) => a.capacity - b.capacity);
          players[p.id].openingProduction =
            1 +
            Math.min(3, planets.length) +
            planets.slice(0, 3).filter((p) => p.capacity === 1).length;
          players[p.id].homePlanets = home.planets.length;
        }
      }
      const kind =
        command.type === "feature" && view.pending?.kind === "feature"
          ? view.pending.tech
          : command.type === "eventChoice" &&
              view.pending?.kind === "eventChoice"
            ? view.pending.event
            : null;
      if (kind === "tech.planet-killer" || kind === "event.migration") {
        const a = scoreGame(before),
          b = scoreGame(after),
          rivals = a.filter((p) => p.player !== owner);
        players[owner].featureImpacts.push({
          round: before.round,
          kind,
          ownPoints: b[owner].total - a[owner].total,
          rivalPointsRemoved: rivals.reduce(
            (n, p) => n + p.total - b[p.player].total,
            0,
          ),
          strongestRivalDrop:
            Math.max(...rivals.map((p) => p.total)) -
            Math.max(
              ...b.filter((p) => p.player !== owner).map((p) => p.total),
            ),
        });
      }
    },
    finish(g) {
      return players.map((p) => ({
        ...p,
        emptyReserveRounds: [...p.emptyReserveRounds],
        score: g.scores[p.id],
        winner: g.winners.includes(p.id),
      }));
    },
  };
}
