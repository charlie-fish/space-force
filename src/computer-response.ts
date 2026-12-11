import {
  copyPosition,
  forecastAction,
  positionValue,
} from "./computer-search.js";
import type { ForecastAction, StrategyTools } from "./computer-search.js";
import { ACTION_ORDER } from "./simultaneous.js";
import { canPlan, eligibleTokens, eventIs, hasTech } from "./engine.js";
import type { Action, ActionChoices, Game, System } from "./types.js";
import type { PublicIntention } from "./computer-opponents.js";
import { closingValue } from "./computer-closing.js";

type Choices = (g: Game, s: System, action: Action) => ActionChoices;
type Predictions = (g?: Game) => PublicIntention[];

/** Simulate public responses only. Never run the real engine or draw a hidden card. */
export function publicResponse(
  root: Game,
  ownTools: StrategyTools,
  enemyChoices: Choices,
  predictions: Predictions,
) {
  const own = root.turn;
  const enemyTools: StrategyTools = { choices: enemyChoices };
  const enemyIds = root.players
    .filter((p) => p.id !== own && !p.forfeited)
    .map((p) => p.id);
  const score = (g: Game) =>
    (ownTools.position ?? positionValue)(g) + (ownTools.economy?.(g) ?? 0);
  const closing = closingValue(root);
  const cyber = eventIs(root, "cyber-attack");
  const eligible = (g: Game, id: number, s: string) =>
    eligibleTokens(g, id).some((t) => t.id === s);

  const apply = (g: Game, id: number, choice: ForecastAction) => {
    const next = forecastAction(
      { ...g, turn: id },
      choice,
      id === own ? ownTools : enemyTools,
    );
    if (!choice.bodyOnly) {
      next.players[id].used = [...next.players[id].used, choice.action];
      const s = next.systems.find((s) => s.id === choice.system)!;
      const index = cyber ? s.tokens.length - 1 : s.tokens.lastIndexOf(id);
      if (index >= 0) s.tokens = s.tokens.filter((_, n) => n !== index);
    }
    next.turn = own;
    next.context = null;
    next.pending = null;
    return next;
  };

  const opponent = (g: Game, id: number): ForecastAction | null => {
    const places = eligibleTokens(g, id);
    if (!places.length) return null;
    const intents = predictions(g).filter((p) => p.player === id);
    const best = intents
      .filter((p) => places.some((s) => s.id === p.system))
      .slice(0, 2);
    const candidates: ForecastAction[] = best.map((i) => ({
      system: i.system,
      action: i.action,
      invest: false,
    }));
    const unused = ACTION_ORDER.filter((a) => !g.players[id].used.includes(a));
    const leastNeeded = unused
      .slice()
      .sort(
        (a, b) =>
          Math.max(
            0,
            ...intents.filter((i) => i.action === a).map((i) => i.value),
          ) -
          Math.max(
            0,
            ...intents.filter((i) => i.action === b).map((i) => i.value),
          ),
      )[0];
    if (leastNeeded)
      candidates.push({
        system: places[0].id,
        action: leastNeeded,
        invest: true,
      });
    let selected: ForecastAction | null = null,
      value = -Infinity;
    for (const choice of candidates) {
      const after = apply(g, id, choice);
      const utility = closing({ ...after, turn: id });
      if (utility > value) {
        value = utility;
        selected = choice;
      }
    }
    return selected;
  };

  const insurance = (g: Game, id: number) => {
    const p = g.players[id];
    if (
      !hasTech(g, id, "insurance") ||
      !p.reserve ||
      p.used.length >= 4 ||
      !g.systems.some((s) => s.tokens.includes(id))
    )
      return g;
    const next = copyPosition(g);
    next.players[id].reserve--;
    const target = next.systems
      .filter(
        (s) =>
          !s.ships[id] &&
          (s.id === p.home || s.planets.some((p) => p.owners[id])),
      )
      .sort(
        (a, b) =>
          b.planets.filter((p) => p.owners[id]).length -
          a.planets.filter((p) => p.owners[id]).length,
      )[0];
    if (target) target.ships[id]++;
    else next.players[id].credits++;
    return next;
  };

  const prepare = (placements: readonly string[], planning: boolean) => {
    let g = copyPosition(root);
    g.systems = g.systems.map((s) => ({ ...s, tokens: s.tokens.slice() }));
    if (planning) {
      const planned = predictions();
      const choices = root.players.map((p) =>
        p.id === own
          ? [...placements]
          : planned.filter((i) => i.player === p.id).map((i) => i.system),
      );
      const counters = root.players.map(() => 0);
      for (let step = 0; step < root.players.length * 4; step++) {
        const id = (own + step) % root.players.length,
          p = g.players[id];
        if (!p.unplaced || p.forfeited) continue;
        const sequence = choices[id];
        const target = sequence.length
          ? sequence[counters[id]++ % sequence.length]
          : p.home;
        const system =
          g.systems.find((s) => s.id === target && canPlan(g, s, id)) ??
          g.systems.find((s) => canPlan(g, s, id));
        if (system) {
          system.tokens = [...system.tokens, id];
          p.unplaced--;
        }
      }
    }
    g.phase = "actions";
    return g;
  };

  return (
    noResponse: Game,
    plan: readonly ForecastAction[],
    placements: readonly string[],
    planning: boolean,
  ): number => {
    if (!enemyIds.length || !plan.length) return 0;
    let g = prepare(placements, planning);
    const remaining = plan.slice();
    const limit = g.players.length * g.players.length * 4 + g.players.length;
    const takeOwn = (): ForecastAction | null => {
      const index = remaining.findIndex(
        (a) => a.bodyOnly || eligible(g, own, a.system),
      );
      return index >= 0 ? remaining.splice(index, 1)[0] : null;
    };
    if (root.config.actionMode === "simultaneous") {
      for (let wave = 0; wave < g.players.length * 4 + 1; wave++) {
        const moves = enemyIds.flatMap((id) => {
          const a = opponent(g, id);
          return a ? [{ id, action: a }] : [];
        });
        const ownAction = takeOwn();
        if (ownAction) moves.push({ id: own, action: ownAction });
        if (!moves.length) break;
        // A public, deterministic ordering hypothesis. ATTACK always follows
        // MOVE INTO/SETTLE/PRODUCE; no actual sealed choices are consulted.
        moves.sort(
          (a, b) =>
            Number(a.action.action === "attack") -
              Number(b.action.action === "attack") ||
            ((a.id - g.first + g.players.length) % g.players.length) -
              ((b.id - g.first + g.players.length) % g.players.length),
        );
        for (const move of moves)
          if (move.action.bodyOnly || eligible(g, move.id, move.action.system))
            g = apply(g, move.id, move.action);
        for (const id of enemyIds)
          if (!moves.some((m) => m.id === id)) g = insurance(g, id);
        if (!ownAction) g = insurance(g, own);
      }
    } else {
      const start = planning ? g.first : own;
      let progress = false;
      for (let turn = 0; turn < limit; turn++) {
        const id = (start + turn) % g.players.length;
        if (g.players[id].forfeited) continue;
        const action = id === own ? takeOwn() : opponent(g, id);
        if (action) {
          g = apply(g, id, action);
          progress = true;
        } else g = insurance(g, id);
        if ((turn + 1) % g.players.length === 0) {
          if (!progress) break;
          progress = false;
        }
      }
    }
    // Mixed real-time ordering and unplaced tokens are uncertain. Keep the
    // original own-plan score and blend only the public-response difference.
    const confidence = root.config.actionMode === "simultaneous" ? 0.65 : 1;
    const finalRound = root.finalEconomy || root.round >= root.roundLimit;
    return finalRound
      ? closing(noResponse) +
          (closing(g) - closing(noResponse)) * confidence -
          score(noResponse)
      : (score(g) - score(noResponse)) * confidence;
  };
}
