import {
  applyCommand,
  assertInvariants,
  createGame,
  production,
  system,
  player,
  applyConfirmedTechRules,
  applyActiveReserveRules,
  replayGame,
  applyCurrentSimultaneousRules,
} from "./engine.js";
import type { Command, Game, GameConfig } from "./types.js";
import { ENGINE_VERSION, GAME_SCHEMA, LEGACY_BASE_ENGINE, LEGACY_BASE_CONTENT } from "./version.js";

/** Replay compatible older records, accepting only the newly added pauses. */
export function restoreGame(value: unknown): Game {
  const original = value as Game;
  const [major, minor] = original.engine.split(".").map(Number);
  if (
    (major === 0 || (major === 1 && minor < 3)) &&
    original.config?.events === "full" &&
    original.migrationRulesFrom === undefined
  )
    value = { ...original, migrationRulesFrom: original.revision };
  if (
    original.engine !== ENGINE_VERSION &&
    original.engine !== LEGACY_BASE_ENGINE &&
    original.config?.edition !== "expansion" &&
    original.config?.actionMode === "simultaneous" &&
    original.simultaneousFlowFrom === undefined
  )
    value = { ...(value as Game), simultaneousFlowFrom: original.revision };
  const stored = value as {
    engine: string;
    schema: number;
    content: string;
    revision: number;
    seed: number;
    players: { name: string }[];
    commands: { actor: number; command: Command }[];
    config?: GameConfig;
    legacyRulesUntil?: number;
    reserveRecoveryFrom?: number;
    confirmedTechRulesFrom?: number;
  };
  if (
    ["0.22.0", "1.0.0", "1.1.0", "1.2.0", "1.2.1", "1.3.0"].includes(
      stored.engine,
    )
  ) {
    // Additive online-mode fields preserve normal-turn saves and their committed history.
    const compatible: Game = { ...(value as Game), engine: LEGACY_BASE_ENGINE };
    if (
      compatible.config.actionMode === "simultaneous" &&
      compatible.simultaneousAttackOrderFrom === undefined
    )
      compatible.simultaneousAttackOrderFrom = compatible.revision;
    if (compatible.simultaneous)
      compatible.simultaneous = JSON.parse(
        JSON.stringify(compatible.simultaneous),
      );
    applyCurrentSimultaneousRules(compatible);
    assertInvariants(compatible);
    return compatible;
  }
  if (["0.20.0", "0.21.0"].includes(stored.engine)) {
    if (stored.schema !== 10 || stored.content !== "full-events-bidding-7")
      throw Error("Invalid legacy save.");
    const compatible: Game = {
      ...(value as Game),
      schema: GAME_SCHEMA,
      engine: LEGACY_BASE_ENGINE,
      content: LEGACY_BASE_CONTENT,
      initialEventCards:
        stored.players.length <= 3 ||
        (stored.config?.eventBatch && stored.config.eventBatch !== "standard")
          ? 10
          : 8,
    };
    assertInvariants(compatible);
    return replayGame(compatible);
  }
  if (["0.18.0", "0.19.0"].includes(stored.engine)) {
    if (
      stored.schema !== 9 ||
      stored.content !== "active-player-reserve-checks-6" ||
      !Array.isArray(stored.commands) ||
      stored.commands.length !== stored.revision ||
      !stored.config ||
      !Array.isArray(stored.players)
    )
      throw Error("Invalid legacy save.");
    return replayGame(value as Game);
  }
  if (stored.engine === "0.14.0") {
    if (
      stored.schema !== 5 ||
      stored.content !== "tech-chains-simple-events-2" ||
      !Array.isArray(stored.commands) ||
      stored.commands.length !== stored.revision ||
      !Array.isArray(stored.players) ||
      !stored.config
    )
      throw Error("Invalid legacy save.");
    let game = createLegacyGame(
      stored.players.length,
      stored.seed,
      stored.players.map((p) => p.name),
      stored.config,
    );
    game.activeReserveChecksFrom = stored.revision;
    for (const record of stored.commands)
      game = applyCommand(game, record.actor, record.command);
    return game;
  }
  if (["0.15.0", "0.16.0", "0.17.0"].includes(stored.engine)) {
    const version16 = stored.engine !== "0.15.0";
    const version17 = stored.engine === "0.17.0";
    if (
      stored.schema !== (version17 ? 8 : version16 ? 7 : 6) ||
      stored.content !==
        (version17
          ? "ordered-techs-shortfall-review-5"
          : version16
            ? "confirmed-techs-reserve-recovery-4"
            : "all-techs-event-tracker-3") ||
      !Array.isArray(stored.commands) ||
      stored.commands.length !== stored.revision ||
      !Array.isArray(stored.players) ||
      !stored.config
    )
      throw Error("Invalid legacy save.");
    let game = createLegacyGame(
      stored.players.length,
      stored.seed,
      stored.players.map((p) => p.name),
      stored.config,
    );
    game.legacyRulesUntil = version16
      ? stored.legacyRulesUntil!
      : stored.revision;
    game.reserveRecoveryFrom = version16
      ? stored.reserveRecoveryFrom!
      : stored.revision;
    game.confirmedTechRulesFrom = version17
      ? stored.confirmedTechRulesFrom!
      : stored.revision;
    game.activeReserveChecksFrom = stored.revision;
    let recovery: { before: Game; index: number } | null = null;
    for (const [index, record] of stored.commands.entries()) {
      const before = game;
      game = applyCommand(game, record.actor, record.command);
      if (
        game.pending?.kind === "ack" &&
        game.pending.messages.some((m) => m.includes("Reserve"))
      ) {
        if (record.command.type !== "returnCredits")
          recovery = { before, index };
      } else recovery = null;
    }
    // An unacknowledged old shortfall can use the new continuation, without undoing its gains.
    if (recovery && !version16) {
      let upgraded = {
        ...recovery.before,
        reserveRecoveryFrom: recovery.before.revision,
      };
      for (const record of stored.commands.slice(recovery.index))
        upgraded = applyCommand(upgraded, record.actor, record.command);
      if (upgraded.pending?.kind === "reserve") game = upgraded;
    }
    applyConfirmedTechRules(game);
    applyActiveReserveRules(game);
    assertInvariants(game);
    return game;
  }
  if (["0.8.0", "0.9.0", "0.10.0", "0.11.0"].includes(stored.engine)) {
    const expected =
      stored.engine === "0.8.0"
        ? 1
        : stored.engine === "0.9.0"
          ? 2
          : stored.engine === "0.10.0"
            ? 3
            : 4;
    if (
      stored.schema !== expected ||
      stored.content !== "family-simple-events-1" ||
      !Array.isArray(stored.commands) ||
      stored.commands.length !== stored.revision ||
      !Array.isArray(stored.players)
    )
      throw Error("Invalid legacy save.");
    let game = createLegacyGame(
      stored.players.length,
      stored.seed,
      stored.players.map((p) => p.name),
    );
    // Older migrations can insert acknowledgements or remove obsolete commands.
    game.activeReserveChecksFrom = Number.MAX_SAFE_INTEGER;
    const advanceAddedPauses = () => {
      if (stored.engine === "0.10.0" || stored.engine === "0.11.0") return;
      for (let i = 0; i < 100; i++) {
        if (game.pending?.kind === "ack")
          game = applyCommand(game, game.turn, { type: "acknowledge" });
        else if (game.pending?.kind === "redistribute")
          game = applyCommand(game, game.turn, {
            type: "redistribute",
            ships: game.pending.amount,
            settlements: {},
          });
        else if (stored.engine === "0.8.0" && game.phase === "event")
          game = applyCommand(game, game.turn, { type: "continueEvent" });
        else return;
      }
      throw Error("Legacy resolution could not complete.");
    };
    let obsoleteDisruptorChoice = false;
    for (const record of stored.commands) {
      advanceAddedPauses();
      if (obsoleteDisruptorChoice && record.command.type === "feature") {
        obsoleteDisruptorChoice = false;
        continue;
      }
      obsoleteDisruptorChoice =
        record.command.type === "buy" &&
        record.command.tech === "tech.disruptor" &&
        (game.finalEconomy || game.round >= (game.players.length <= 3 ? 6 : 5));
      if (record.command.type === "nextRound" && game.phase === "plan")
        continue;
      let command = record.command;
      if (
        command.type === "resolve" &&
        command.action === "produce" &&
        command.credits === undefined
      )
        command = {
          ...command,
          credits: Math.min(
            player(game).reserve,
            production(game, system(game, command.system)),
          ),
        };
      game = applyCommand(game, record.actor, command);
    }
    advanceAddedPauses();
    game.activeReserveChecksFrom = game.revision;
    const previousTurn = game.turn;
    applyActiveReserveRules(game);
    if (game.turn !== previousTurn && game.decisions.length)
      game.decisions[game.decisions.length - 1].player = game.turn;
    assertInvariants(game);
    return game;
  }
  assertInvariants(value as Game);
  return value as Game;
}

/** Old migration paths retain the pre-correction Event identity. */
function createLegacyGame(...args: Parameters<typeof createGame>): Game {
  const game = createGame(...args);
  delete game.config.techNames;
  game.engine = LEGACY_BASE_ENGINE;
  game.content = LEGACY_BASE_CONTENT;
  return replayGame(game);
}
