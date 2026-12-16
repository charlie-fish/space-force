import { computerActor } from "./computer.js";
import { CARD_MAP } from "./content.js";
import { printedTechValue } from "./tribes.js";
import { elephantEventModes, extendedElephantEvents } from "./events.js";
import { elephantNoEffect } from "./elephant-effects.js";
import {
  attackCost,
  attackTargetAllowed,
  availableSystems,
  blackHoles,
  canMove,
  canSoylent,
  eligibleTokens,
  forcedInvestment,
  hasTech,
  featureOptions,
  isFinalRound,
  patrolBlocks,
  production,
  purchaseCost,
  purchaseReason,
  reinforceCount,
  settlementSpace,
  system,
} from "./engine.js";
import { closingValue } from "./computer-closing.js";
import {
  hardFeatureValue,
  hardTechValue,
  openingHomeValue,
  hardMigration,
} from "./computer-hard.js";
import { createOpponentModel } from "./computer-opponents.js";
import { publicResponse } from "./computer-response.js";
import {
  copyPosition,
  forecastAction,
  positionValue,
  searchRound,
} from "./computer-search.js";
import { ACTION_ORDER } from "./simultaneous.js";
import {
  legalHomeSystems,
  lionTechOptions,
  reinforcementSystems,
  storkSetupSystems,
} from "./expansion-engine.js";
import {
  hasAnimal,
  objectiveProgress,
  fertileRequirements,
  ordinaryShips,
  sparklyAt,
  OBJECTIVE_IDS,
  revisedTribes,
  elephantMigrationCopies,
} from "./tribes.js";
import { sparklyFlow } from "./rocket-trace.js";
import type {
  Action,
  ActionChoices,
  Command,
  Game,
  Planet,
  System,
} from "./types.js";
import type { StrategyTools } from "./computer-search.js";

export const ULTRON_VERSION = "ultron-2-live-3";
export const PREVIOUS_ULTRON_VERSION = "ultron-2-live-2";
const sum = (values: Record<string, number> = {}) =>
  Object.values(values).reduce((a, b) => a + b, 0);
const rank = <T>(values: readonly T[], value: (v: T) => number) =>
  values
    .map((v, i) => ({ v, i, value: value(v) }))
    .sort((a, b) => b.value - a.value || a.i - b.i)
    .map((v) => v.v);
const clone = (g: Game) => {
  const next = copyPosition(g);
  next.players = next.players.map((p) => ({
    ...p,
    techs: [...p.techs],
    used: [...p.used],
    ...(p.tribe
      ? { tribe: { ...p.tribe, actions: [...p.tribe.actions] } }
      : {}),
    ...(p.sparkly ? { sparkly: { ...p.sparkly } } : {}),
  }));
  return next;
};
const enemyHome = (g: Game, s: System) =>
  g.players.some((p) => p.id !== g.turn && p.home === s.id);

/** Public progress only. The terminal bonus is exactly the three scoring points. */
export function ultronObjectiveValue(g: Game, id = g.turn): number {
  const p = g.players[id],
    o = p.tribe?.objective;
  if (!o) return 0;
  const progress = objectiveProgress(g, id);
  if (g.phase === "finished" || g.phase === "endgame")
    return progress.met ? 12 : 0;
  const final = isFinalRound(g);
  const weight = final ? 12 : 2 + (4 * g.round) / g.roundLimit;
  if (progress.met) return weight;
  let fraction = Math.min(1, progress.current / progress.target);
  if (o === "primitive" || o === "economical")
    fraction = Math.max(
      0,
      1 - (progress.current - progress.target) / Math.max(3, progress.target),
    );
  if (o === "fertile") {
    const requirement = fertileRequirements(g);
    const counts = g.systems
      .map((s) => s.planets.reduce((n, q) => n + q.owners[id], 0))
      .sort((a, b) => b - a);
    fraction =
      counts
        .slice(0, progress.target)
        .reduce((n, c) => n + Math.min(requirement.settlements, c), 0) /
      (requirement.settlements * progress.target);
  }
  // An unreachable partial criterion never earns imaginary terminal points.
  return weight * Math.min(0.72, fraction * (final ? 0.65 : 0.8));
}
function objectiveDelta(before: Game, after: Game) {
  return ultronObjectiveValue(after) - ultronObjectiveValue(before);
}
/** Account for the remaining public Economy when valuing resource Objectives.
 * Buying returns spent Credits to Reserve; skipping a Tech can preserve +3.
 * This is arithmetic over visible cards, not a rollout of hidden Events. */
function economyObjective(
  g: Game,
  cards: readonly { tech: string | null; cost: number; printed: number }[],
): number {
  const own = g.turn,
    p = g.players[own],
    objective = p.tribe?.objective;
  if (
    !isFinalRound(g) ||
    !["plan", "actions", "investments"].includes(g.phase) ||
    ![
      "bright",
      "primitive",
      "cautious",
      "wealthy",
      "sprawling",
      "economical",
      "threatening",
      "ubiquitous",
    ].includes(objective ?? "")
  )
    return ultronObjectiveValue(g);
  const invested = p.invested;
  const available = availableSystems(g);
  const targets = available.filter((s) => s.ships[own] === 0).length;
  const fleet = g.systems.reduce((n, s) => n + s.ships[own], 0);
  const threatening = g.systems.filter((s) => enemyHome(g, s));
  const invasion = threatening.reduce((n, s) => n + s.ships[own], 0);
  const fleets = Array.from({ length: invested + 1 }, (_, ships) => {
    const patrols = Math.min(ships, targets);
    if (["bright", "primitive", "cautious", "wealthy"].includes(objective!))
      return { met: false, patrols };
    if (objective === "sprawling")
      return {
        met: fleet + ships >= objectiveProgress(g, own).target,
        patrols,
      };
    if (objective === "economical")
      return { met: fleet + ships <= objectiveProgress(g, own).target, patrols };
    if (objective === "threatening") {
      const needed = Math.max(0, objectiveProgress(g, own).target - invasion);
      const legal = available.filter((s) => enemyHome(g, s));
      const newHomes = Math.min(
        needed,
        legal.filter((s) => !s.ships[own]).length,
      );
      return {
        met: needed <= ships && (!needed || !!legal.length),
        patrols:
          newHomes + Math.min(Math.max(0, ships - needed), targets - newHomes),
      };
    }
    // Fill three garrisons of two Ships, retaining the best patrol allocation.
    const held = g.systems.filter((s) => s.ships[own] >= 2).length;
    let best = held >= 3 ? patrols : -1;
    const options = available.filter((s) => s.ships[own] < 2);
    const choose = (
      at: number,
      left: number,
      cost: number,
      newPatrols: number,
    ) => {
      if (cost > ships) return;
      if (!left) {
        best = Math.max(
          best,
          newPatrols + Math.min(ships - cost, targets - newPatrols),
        );
        return;
      }
      for (let i = at; i <= options.length - left; i++)
        choose(
          i + 1,
          left - 1,
          cost + 2 - options[i].ships[own],
          newPatrols + Number(!options[i].ships[own]),
        );
    };
    if (held < 3) choose(0, 3 - held, 0, 0);
    return { met: best >= 0, patrols: Math.max(0, best) };
  });
  const printed = printedTechValue(p);
  let best = -Infinity,
    ordinary = -Infinity;
  for (let coins = 0; coins <= invested; coins++) {
    const liquid = p.credits + coins,
      patrols = Math.min(invested - coins, targets);
    for (const { tech, cost, printed: extra } of cards) {
      if (cost > liquid || (tech && p.reserve + cost < 1)) continue;
      let current =
        objective === "wealthy"
          ? liquid - cost
          : objective === "cautious"
            ? p.reserve + cost - Number(!!tech)
            : printed + extra;
      const target = objectiveProgress(g, own).target;
      if (objective === "cautious" && hasTech(g, own, "flexible-economy"))
        current += Math.min(Math.max(0, target - current), liquid - cost);
      let met =
        objective === "primitive" ? current <= target : current >= target;
      const fraction =
        objective === "primitive"
          ? Math.max(0, 1 - (current - target) / target)
          : Math.min(1, current / target);
      const resource = ["bright", "primitive", "cautious", "wealthy"].includes(
        objective!,
      );
      if (!resource) met = fleets[invested - coins].met;
      const bonus = met
        ? 12
        : resource
          ? 12 * Math.min(0.72, fraction * 0.65)
          : 0;
      const raw = (patrols + Number(!!tech)) * 4;
      ordinary = Math.max(ordinary, raw);
      const goalRaw =
        !resource && met
          ? (fleets[invested - coins].patrols + Number(!!tech)) * 4
          : raw;
      best = Math.max(best, raw, goalRaw + bonus);
    }
  }
  return best - ordinary;
}
function position(root: Game) {
  const base =
    root.phase === "endgame"
      ? terminalPosition
      : isFinalRound(root)
        ? closingValue(root)
        : positionValue;
  const rich = {
    ...root,
    players: root.players.map((p) =>
      p.id === root.turn ? { ...p, credits: 100, reserve: 1 } : p,
    ),
  };
  const cards = [
    { tech: null as string | null, cost: 0, printed: 0 },
    ...root.market
      .filter((t) => t !== "tech.sabotage" && !purchaseReason(rich, t))
      .map((tech) => ({
        tech,
        cost: purchaseCost(root, tech),
        printed: Number(CARD_MAP[tech].cost),
      })),
  ];
  const cache = new WeakMap<Game, number>();
  return (g: Game, topology?: readonly (readonly number[])[]) => {
    const found = cache.get(g);
    if (found !== undefined) return found;
    const rival = Math.max(
      0,
      ...g.players
        .filter((p) => p.id !== g.turn && !p.forfeited)
        .map((p) => ultronObjectiveValue(g, p.id)),
    );
    const value =
      base(g, topology) +
      economyObjective(g, cards) -
      rival * (g.players.length === 2 ? 0.7 : 0.35);
    cache.set(g, value);
    return value;
  };
}
function terminalPosition(g: Game): number {
  const points = g.players.map(
    (p) =>
      p.techs.length +
      g.systems.reduce(
        (n, s) =>
          n +
          Number(s.ships[p.id] > 0) +
          s.planets.filter((q) => q.owners[p.id] > 0).length,
        0,
      ),
  );
  return (
    points[g.turn] * 4 -
    Math.max(
      0,
      ...points.filter((_, id) => id !== g.turn && !g.players[id].forfeited),
    ) *
      (g.players.length === 2 ? 2.5 : 1.7) +
    g.players[g.turn].credits * 0.035
  );
}
function planetValue(g: Game, s: System, q: Planet) {
  const own = g.turn,
    objective = g.players[own].tribe?.objective;
  let value = q.owners[own] ? 0.2 : 5;
  if (!q.owners[own] && q.owners.some((n, id) => id !== own && n))
    value += objective === "amicable" ? 2 : 0.2;
  if (!q.owners[own] && objective === "diverse") {
    const count = g.systems
      .flatMap((s) => s.planets)
      .filter(
        (p) => !p.blocked && p.capacity === q.capacity && p.owners[own],
      ).length;
    if (count < (q.capacity === 3 ? 1 : 2) && q.capacity <= 3) value += 3;
  }
  if (
    objective === "invasive" &&
    q.home &&
    enemyHome(g, s) &&
    !objectiveProgress(g, own).met
  )
    value += 4;
  if (objective === "fertile") {
    const n = s.planets.reduce((n, p) => n + p.owners[own], 0),
      threshold = fertileRequirements(g).settlements;
    if (n < threshold) value += n === threshold - 1 ? 3 : 1.2;
  }
  return (
    value +
    (q.owners.reduce((a, b) => a + b, 0) + 1 >= q.capacity ? 0.7 : 0) -
    q.capacity * 0.015
  );
}
function settle(g: Game, s: System, variant = 0): ActionChoices {
  const work = clone(g),
    target = system(work, s.id),
    own = g.turn;
  const settlements: Record<string, number> = {},
    replacements: Record<string, Record<string, number>> = {};
  let left = s.ships[own];
  // Spread onto new planets first. Extra Settlements must not consume the
  // last patrol Ship unless the full-spend alternative is deliberately chosen.
  for (const q of rank(
    target.planets.filter(
      (q) => !q.owners[own] && settlementSpace(work, q) > 0,
    ),
    (q) => planetValue(work, target, q),
  )) {
    if (left <= (variant === 1 ? 1 : 0)) break;
    q.owners[own]++;
    settlements[q.id] = 1;
    left--;
  }
  const keep = variant === 2 ? 0 : 1;
  if (variant !== 1)
    while (left > keep) {
      const q = rank(
        target.planets.filter((q) => settlementSpace(work, q) > 0),
        (q) => planetValue(work, target, q),
      )[0];
      if (!q) break;
      q.owners[own]++;
      settlements[q.id] = (settlements[q.id] ?? 0) + 1;
      left--;
    }
  if (canSoylent(g, s, own, settlements))
    for (const q of rank(s.planets, (q) => planetValue(g, s, q))) {
      if (q.owners[own] + (settlements[q.id] ?? 0)) continue;
      const other = rank(
        g.players.filter((p) => p.id !== own && q.owners[p.id]),
        (p) => p.techs.length + s.ships[p.id],
      )[0];
      if (!other || left <= keep) continue;
      replacements[q.id] = { [other.id]: 1 };
      left--;
    }
  return { settlements, replacements };
}
function move(
  g: Game,
  to: System,
  variant = 0,
  allowed?: string[],
): ActionChoices {
  const own = g.turn,
    p = g.players[own];
  let wanted =
    (to.revealed
      ? to.planets.filter((q) => !q.owners[own] && settlementSpace(g, q) > 0)
          .length
      : 4) +
    1 +
    blackHoles(to) -
    to.ships[own];
  if (p.tribe?.objective === "threatening" && enemyHome(g, to))
    wanted = Math.max(
      wanted,
      (g.players.length === 2 ? 2 : 3) - to.ships[own] + blackHoles(to),
    );
  if (p.tribe?.objective === "ubiquitous")
    wanted = Math.max(wanted, 2 - to.ships[own]);
  if (variant === 1) wanted = Math.max(1, 1 + blackHoles(to) - to.ships[own]);
  if (variant === 2)
    wanted = Math.max(
      wanted,
      to.ships.reduce((n, v, id) => n + (id === own ? 0 : v), 0) + 2,
    );
  wanted = Math.max(0, wanted);
  const sources: Record<string, number> = {};
  for (const from of rank(
    g.systems.filter(
      (s) =>
        s.ships[own] &&
        (!allowed || allowed.includes(s.id)) &&
        canMove(g, own, s, to),
    ),
    (s) =>
      s.ships[own] -
      s.planets.filter((q) => !q.owners[own] && settlementSpace(g, q) > 0)
        .length,
  )) {
    const keep = variant === 2 ? Number(from.ships[own] > 1) : 1;
    const n = Math.min(wanted, Math.max(0, from.ships[own] - keep));
    if (n) {
      sources[from.id] = n;
      wanted -= n;
    }
  }
  return { sources, ...(!to.revealed && sum(sources) ? { reveal: true } : {}) };
}
function attack(g: Game, s: System, variant = 0): ActionChoices {
  const own = g.turn,
    budget = ordinaryShips(g, own, s.id);
  const a = {
    sacrifice: 0,
    ships: {} as Record<string, number>,
    settlements: {} as Record<string, Record<string, number>>,
  };
  const work = clone(g),
    target = system(work, s.id),
    value = positionValue;
  for (let step = 0; step < 60; step++) {
    let best:
      | {
          id: number;
          planet?: string;
          amount: number;
          cost: number;
          value: number;
        }
      | undefined;
    const ns = sum(a.ships),
      np = Object.values(a.settlements).reduce((n, v) => n + sum(v), 0);
    for (const p of g.players.filter((p) => p.id !== own && !p.forfeited)) {
      const options: { id: number; planet?: string; amount: number }[] = [];
      const n = ordinaryShips(g, p.id, s.id) - (a.ships[p.id] ?? 0);
      if (n > 0 && attackTargetAllowed(g, own, p.id, "ships"))
        options.push({ id: p.id, amount: variant === 1 ? 1 : n });
      if (
        attackTargetAllowed(g, own, p.id, "settlements") &&
        !patrolBlocks(g, s, p.id, a.ships[p.id] ?? 0)
      )
        for (const q of s.planets) {
          const n =
            q.owners[p.id] -
            sparklyAt(p, `settlements:${q.id}`) -
            (a.settlements[q.id]?.[p.id] ?? 0);
          if (!q.owners[own] && n > 0)
            options.push({
              id: p.id,
              planet: q.id,
              amount: variant === 1 ? 1 : n,
            });
        }
      for (const o of options) {
        const cost = attackCost(
          g,
          ns + (o.planet ? 0 : o.amount),
          np + (o.planet ? o.amount : 0),
        );
        if (cost > budget || (cost === s.ships[own] && variant !== 2)) continue;
        const trial = copyPosition(work),
          dest = system(trial, s.id);
        dest.ships[own] -= cost - a.sacrifice;
        trial.players[own].credits += cost - a.sacrifice;
        if (o.planet)
          dest.planets.find((q) => q.id === o.planet)!.owners[o.id] -= o.amount;
        else dest.ships[o.id] -= o.amount;
        const delta =
          value(trial) -
          value(work) +
          objectiveDelta(work, trial) -
          (hasAnimal(g, o.id, "pangolins") && g.players[o.id].reserve
            ? 1.5
            : 0);
        if (delta > 0 && (!best || delta > best.value))
          best = { ...o, cost, value: delta };
      }
    }
    if (!best) break;
    target.ships[own] -= best.cost - a.sacrifice;
    work.players[own].credits += best.cost - a.sacrifice;
    a.sacrifice = best.cost;
    if (best.planet) {
      (a.settlements[best.planet] ??= {})[best.id] =
        (a.settlements[best.planet]?.[best.id] ?? 0) + best.amount;
      target.planets.find((q) => q.id === best.planet)!.owners[best.id] -=
        best.amount;
    } else {
      a.ships[best.id] = (a.ships[best.id] ?? 0) + best.amount;
      target.ships[best.id] -= best.amount;
    }
  }
  if (variant === 2 && isFinalRound(g)) {
    const objective = g.players[own].tribe?.objective;
    const needed =
      objective === "economical"
        ? g.systems.reduce((n, s) => n + s.ships[own], 0) -
          objectiveProgress(g, own).target
        : objective === "wealthy"
          ? objectiveProgress(g, own).target - g.players[own].credits
          : 0;
    // Excess sacrifices are an ordinary legal choice: exchange surplus Ships
    // for Credits, including when no opposing pieces need to be destroyed.
    if (needed > 0)
      a.sacrifice = Math.max(a.sacrifice, Math.min(budget, needed));
  }
  return { attack: a };
}
function choices(
  g: Game,
  s: System,
  action: Action,
  variant = 0,
): ActionChoices {
  if (forcedInvestment(g, action)) return { invest: true };
  if (action === "move") return move(g, s, variant);
  if (action === "settle") return settle(g, s, variant);
  if (action === "attack") return attack(g, s, variant);
  const output = Math.min(g.players[g.turn].reserve, production(g, s));
  const wealthy =
    g.players[g.turn].tribe?.objective === "wealthy"
      ? Math.max(0, objectiveProgress(g).target - g.players[g.turn].credits)
      : 0;
  return {
    credits:
      variant === 1 ? output : variant === 2 ? Math.min(output, wealthy) : 0,
  };
}
function tools(
  g: Game,
  baseline?: Extract<Command, { type: "resolve" }>,
): StrategyTools {
  const opponents = createOpponentModel(g);
  const cache = new WeakMap<Game, Map<string, ActionChoices>>();
  const cached: StrategyTools["choices"] = (state, s, action, v = 0) => {
    let row = cache.get(state);
    if (!row) cache.set(state, (row = new Map()));
    const key = `${s.id}:${action}:${v}`;
    if (!row.has(key))
      row.set(
        key,
        v === 3 &&
          state === g &&
          s.id === baseline?.system &&
          action === baseline.action
          ? baseline
          : choices(state, s, action, v),
      );
    return row.get(key)!;
  };
  const result: StrategyTools = {
    choices: cached,
    rootChoices: cached,
    position: position(g),
    variants: (state, s, a) => {
      const seen = new Set<string>();
      const variants =
        state === g &&
        s.id === baseline?.system &&
        a === baseline.action &&
        !baseline.invest &&
        !baseline.power
          ? [0, 1, 2, 3]
          : [0, 1, 2];
      return variants.filter((v) => {
        const key = JSON.stringify(cached(state, s, a, v));
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    },
    consumeTokens: true,
    consumeAnyToken: opponents.consumeAnyToken,
    quickValue: opponents.quickValue,
    tempo: opponents.tempo,
    evaluate: opponents.evaluate,
  };
  // Preserve the tactical reply search while adding Objectives. The shared
  // base-game response heuristic otherwise replaces the final-round score
  // with a base-only score, which would erase the Objective bonus.
  const response = publicResponse(g, result, choices, opponents.predictions);
  const base = closingValue(g);
  result.finish = (after, plan, placements, planning) =>
    response(after, plan, placements, planning) +
    result.position!(after) -
    base(after);
  return result;
}
function bestBody(g: Game, s: System, action: Action, bodyOnly = false) {
  const t: StrategyTools = { choices },
    evaluate = position(g);
  const source =
    g.pending && "source" in g.pending ? g.pending.source : g.context?.source;
  const candidates = [0, 1, 2].map((v) => ({
    choice: choices(g, s, action, v),
    value: evaluate(
      forecastAction(
        g,
        {
          system: s.id,
          action,
          invest: false,
          variant: v,
          bodyOnly,
          source: bodyOnly ? source?.slice(5) : undefined,
        },
        t,
      ),
    ),
  }));
  return rank(candidates, (v) => v.value)[0];
}
function greedyAllocation(
  g: Game,
  amount: number,
  creditsAllowed: boolean,
  destinations?: System[],
): Extract<Command, { type: "allocate" }> {
  const work = clone(g),
    p = work.players[g.turn],
    own = g.turn,
    ships: Record<string, number> = {};
  const evaluate = position(g);
  let credits = 0;
  if (creditsAllowed) p.invested = 0;
  for (let i = 0; i < amount; i++) {
    const options: { system?: string; value: number }[] = [];
    for (const s of destinations ??
      (creditsAllowed ? availableSystems(work) : reinforcementSystems(work))) {
      const trial = copyPosition(work),
        q = trial.players[own];
      if (!creditsAllowed && !q.reserve) continue;
      if (!creditsAllowed) q.reserve--;
      system(trial, s.id).ships[own]++;
      options.push({ system: s.id, value: evaluate(trial) });
    }
    if (creditsAllowed) {
      const trial = copyPosition(work);
      trial.players[own].credits++;
      options.push({ value: evaluate(trial) });
    }
    const best = rank(options, (o) => o.value)[0];
    if (
      !best ||
      (!creditsAllowed && isFinalRound(g) && best.value < evaluate(work) - 0.01)
    )
      break;
    if (best.system) {
      ships[best.system] = (ships[best.system] ?? 0) + 1;
      system(work, best.system).ships[own]++;
      if (!creditsAllowed) p.reserve--;
    } else {
      credits++;
      p.credits++;
    }
  }
  return { type: "allocate", credits, ships };
}
/** Seed complete Objective allocations before greedy filling. A two-Ship
 * garrison must be considered together; its first Ship alone is not the goal. */
function allocation(
  g: Game,
  amount: number,
  creditsAllowed: boolean,
): Extract<Command, { type: "allocate" }> {
  const old = greedyAllocation(g, amount, creditsAllowed);
  if (!creditsAllowed || !isFinalRound(g)) return old;
  const own = g.turn,
    p = g.players[own],
    evaluate = position(g),
    available = availableSystems(g),
    seeds: Record<string, number>[] = [{}];
  if (p.tribe?.objective === "ubiquitous") {
    const needed = 3 - g.systems.filter((s) => s.ships[own] >= 2).length;
    const options = available.filter((s) => s.ships[own] < 2);
    const choose = (
      at: number,
      left: number,
      ships: Record<string, number>,
    ) => {
      if (!left) {
        seeds.push(ships);
        return;
      }
      for (let i = at; i <= options.length - left; i++)
        choose(i + 1, left - 1, {
          ...ships,
          [options[i].id]: 2 - options[i].ships[own],
        });
    };
    if (needed > 0) choose(0, needed, {});
  }
  if (
    p.tribe?.objective === "threatening" ||
    p.tribe?.objective === "sprawling"
  ) {
    const threatening = p.tribe.objective === "threatening";
    const current = g.systems
      .filter((s) => !threatening || enemyHome(g, s))
      .reduce((n, s) => n + s.ships[own], 0);
    const target = objectiveProgress(g).target;
    const targets = rank(
      available.filter((s) => !threatening || enemyHome(g, s)),
      (s) => Number(!s.ships[own]),
    );
    const ships: Record<string, number> = {};
    if (targets.length && target > current) {
      for (let i = 0; i < target - current; i++) {
        const s = targets[Math.min(i, targets.length - 1)];
        ships[s.id] = (ships[s.id] ?? 0) + 1;
      }
      seeds.push(ships);
    }
  }
  const candidates = [old];
  for (const forced of seeds)
    for (let coins = 0; coins <= amount - sum(forced); coins++) {
      const trial = clone(g);
      trial.players[own].credits += coins;
      trial.players[own].invested = 0;
      for (const [id, n] of Object.entries(forced))
        system(trial, id).ships[own] += n;
      const rest = greedyAllocation(trial, amount - coins - sum(forced), true);
      const ships = { ...rest.ships };
      for (const [id, n] of Object.entries(forced))
        ships[id] = (ships[id] ?? 0) + n;
      candidates.push({
        type: "allocate",
        credits: coins + rest.credits,
        ships,
      });
    }
  return rank(candidates, (c) => {
    const trial = clone(g);
    trial.players[own].invested = 0;
    trial.players[own].credits += c.credits;
    for (const [id, n] of Object.entries(c.ships))
      system(trial, id).ships[own] += n;
    return evaluate(trial);
  })[0];
}
function powerAction(g: Game, fallback: Command): Command {
  const p = g.players[g.turn],
    pending = g.pending;
  const sim = g.simultaneous;
  const base =
    pending?.kind === "animal" && pending.stage === "action"
      ? { system: pending.system!, action: pending.action! }
      : sim?.stage === "resolve" && sim.frames[p.id]?.choosePower
        ? sim.choices[p.id]
        : fallback.type === "resolve"
          ? fallback
          : null;
  if (!base || !p.reserve) return fallback;
  if (p.tribe?.animal !== "chameleons" && p.tribe?.animal !== "newts")
    return fallback;
  const isAnimal = pending?.kind === "animal",
    isSim = !!sim?.frames[p.id]?.choosePower;
  if (!isAnimal && !isSim && sim && p.tribe.animal === "chameleons")
    return fallback;
  const target = system(g, base.system),
    evaluate = position(g);
  const kept = bestBody(g, target, base.action, isAnimal);
  const keepValue =
    fallback.type === "resolve" && fallback.invest
      ? evaluate(
          forecastAction(
            g,
            { system: target.id, action: base.action, invest: true },
            tools(g),
          ),
        )
      : kept.value;
  const actions =
    p.tribe.animal === "chameleons"
      ? ACTION_ORDER.filter(
          (a) => !p.tribe!.actions.includes(a) && a !== base.action,
        )
      : [base.action];
  const systems =
    p.tribe.animal === "newts" && p.tribe.tokens < 2
      ? g.systems.filter((s) => s.revealed && s.id !== base.system)
      : p.tribe.animal === "chameleons"
        ? [target]
        : [];
  let best:
    | { action: Action; s: System; value: number; choice: ActionChoices }
    | undefined;
  for (const s of systems)
    for (const action of actions) {
      if (forcedInvestment(g, action)) continue;
      const paid = clone(g);
      paid.players[p.id].reserve--;
      const body = bestBody(paid, system(paid, s.id), action, isAnimal);
      const value = body.value;
      if (
        value > keepValue + (isFinalRound(g) ? 0.25 : 3) &&
        (!best || value > best.value)
      )
        best = { s, action, value, choice: body.choice };
    }
  if (!best)
    return isAnimal
      ? { type: "animal", skip: true }
      : isSim
        ? fallback.type === "simPower"
          ? fallback
          : { type: "simPower", skip: true }
        : fallback;
  if (isAnimal)
    return {
      type: "animal",
      ...(p.tribe.animal === "chameleons"
        ? { action: best.action }
        : { system: best.s.id }),
    };
  if (isSim) return { type: "simPower", action: best.action };
  return {
    type: "resolve",
    system: base.system,
    action: p.tribe.animal === "chameleons" ? best.action : base.action,
    slot:
      fallback.type === "resolve"
        ? (fallback.slot ?? fallback.action)
        : base.action,
    bank: true,
    ...best.choice,
    invest: false,
    power:
      p.tribe.animal === "chameleons"
        ? { action: best.action }
        : { system: best.s.id },
  };
}

/** Preview only the visible placement; an unrevealed Explore token stays unknown. */
function genesisChoice(g: Game) {
  const own = g.turn;
  return rank(
    featureOptions(g, "tech.genesis").map((option) => {
      const trial = clone(g),
        q = system(trial, option.system).planets.find(
          (q) => q.id === option.planet,
        )!;
      trial.players[own].reserve--;
      q.owners[own]++;
      return {
        option,
        trial,
        value:
          (hardFeatureValue(g, "tech.genesis", option) ?? 0) +
          objectiveDelta(g, trial),
      };
    }),
    (v) => v.value,
  )[0];
}

/** Input is an already masked observation. Never sample engine RNG or hidden decks. */
function decideUltron(
  observation: Game,
  fallback: (g: Game) => Command,
): Command {
  const g = {
    ...observation,
    config: {
      ...observation.config,
      harderComputerPlayers: [
        ...new Set([
          ...(observation.config.harderComputerPlayers ?? []),
          computerActor(observation, observation.turn),
        ]),
      ],
    },
  };
  if (g.config.edition !== "expansion") return fallback(g);
  const p = g.players[g.turn],
    pending = g.pending;
  let previous: Command | undefined;
  const baseline = () => {
    if (previous) return previous;
    const command = fallback(g);
    previous =
      command.type === "resolve" && command.power?.action
        ? {
            ...command,
            slot: command.slot ?? command.action,
            action: command.power.action,
          }
        : command;
    return previous;
  };
  if (pending?.kind === "bid" && isFinalRound(g)) {
    const old = baseline();
    if (old.type === "bid" && p.tribe?.objective === "wealthy") {
      const target = objectiveProgress(g).target;
      const canRecover =
        g.revealedEvents.includes("event.capital-injection") &&
        p.reserve >= target - p.credits + old.amount;
      if (p.credits >= target || !canRecover)
        return {
          type: "bid",
          amount: Math.min(old.amount, Math.max(0, p.credits - target)),
        };
    }
    return old;
  }
  // Heads-up play rewards the existing tactical response model. Keep that
  // planner, with the Objective-aware bidding above and Tech decisions below.
  if (
    g.players.length === 2 &&
    !isFinalRound(g) &&
    !(g.phase === "tech" && !pending) &&
    pending?.kind !== "genesis" &&
    pending?.kind !== "animal" &&
    pending?.kind !== "sparkly" &&
    !(g.phase === "reinforce" && hasAnimal(g, p.id, "storks"))
  )
    return baseline();
  if (pending?.kind === "sparkly" && pending.flow) {
    const placements = sparklyFlow(pending.flow, undefined, (z) => {
      if (z.startsWith("ships:")) {
        const s = g.systems.find((s) => `ships:${s.id}` === z);
        return s
          ? 5 +
              Number(s.ships[p.id] === 1) * 3 +
              s.ships
                .filter((_, id) => id !== p.id)
                .reduce((a, b) => a + b, 0) *
                0.1
          : 3;
      }
      if (z.startsWith("settlements:")) return 7;
      return z === "reserve" ? 1 : 0;
    });
    if (placements) return { type: "sparkly", placements };
  }
  if (pending?.kind === "animal") {
    if (pending.stage === "setup" && pending.animal === "lions") {
      const preferences: Record<string, number> = {
        "tech.government-incentives": 18,
        "tech.frontier-pioneer": 14,
        "tech.banking": 13,
        "tech.soylent-green": 12,
        "tech.genesis": 8,
        "tech.mercenaries": 7,
        "tech.filibuster": 6,
        "tech.patrol": 4,
      };
      const choices = rank(
        lionTechOptions(g),
        (t) => hardTechValue(g, t, preferences[t] ?? 2) + (preferences[t] ?? 0),
      );
      if (!revisedTribes(g)) return { type: "animal", tech: choices[0] };
      const government = "tech.government-incentives",
        second = choices.find((t) => t !== government)!,
        rotation =
          g.config.ultronLionRotation ??
          OBJECTIVE_IDS.indexOf(p.tribe!.objective) % 3,
        tech =
          rotation === 0 && choices.includes(government)
            ? government
            : rotation === 1
              ? second
              : choices.find((t) => t !== government && t !== second)!;
      return {
        type: "animal",
        tech,
      };
    }
    if (pending.stage === "setup" && pending.animal === "storks")
      return {
        type: "animal",
        ships: greedyAllocation(g, 3, false, storkSetupSystems(g)).ships,
      };
    if (pending.stage === "event") {
      const event = g.activeEvent!,
        selector = event.owner === p.id;
      const optionalBeneficiaries = [
        "all-your-base",
        "capital-injection",
        "hive-mind",
        "multicultural-tension",
        "spacetime-rip",
        "vorsprung",
        "el-mayarah",
        "alliance",
        "stealth-invasion",
      ];
      const negative = [
        "famine",
        "communist-decree",
        "luddite-decree",
        "ammo-shortage",
        "black-cloud",
        "force-field",
        "ion-storm",
        "turtling",
      ];
      let mode: "apply" | "ignore" | "normal" = "normal";
      if (elephantEventModes(g).includes("apply") && (
        (elephantMigrationCopies(g) && hardMigration(g) !== null) ||
        (!selector &&
          (optionalBeneficiaries.some((e) => event.id === `event.${e}`) ||
            (extendedElephantEvents(g) && event.id === "event.galactic-summit")))
      ))
        mode = "apply";
      const shared = g.systems
        .flatMap((s) => s.planets)
        .filter(
          (q) => q.owners[p.id] && q.owners.some((n, id) => id !== p.id && n),
        ).length;
      if (
        mode === "apply" &&
        ((["event.hive-mind", "event.el-mayarah"].includes(event.id) &&
          !shared) ||
          (event.id === "event.multicultural-tension" &&
            !g.systems.some(
              (s) =>
                enemyHome(g, s) &&
                s.planets.some((q) => q.home && settlementSpace(g, q) > 0),
            )))
      )
        mode = "normal";
      if (negative.some((e) => event.id === `event.${e}`)) {
        const credits = p.credits,
          ships = g.systems.reduce((n, s) => n + s.ships[p.id], 0),
          techs = p.techs.length;
        const harmful =
          event.id === "event.communist-decree"
            ? credits > 4
            : event.id === "event.luddite-decree"
              ? techs > 0
              : event.id === "event.turtling"
                ? credits > 4 &&
                  !(isFinalRound(g) && p.tribe?.objective === "cautious")
                : event.id === "event.famine"
                  ? (() => {
                      const home = system(g, p.home!);
                      const n = home.planets.reduce(
                        (n, q) => n + q.owners[p.id],
                        0,
                      );
                      const planets = home.planets.filter(
                        (q) => q.owners[p.id] > 0,
                      ).length;
                      const threshold = fertileRequirements(g).settlements;
                      return (
                        planets > Math.floor(n / 2) ||
                        (p.tribe?.objective === "fertile" &&
                          n >= threshold &&
                          n < 2 * threshold)
                      );
                    })()
                  : ships > 3;
        if (harmful) mode = "ignore";
      }
      if (extendedElephantEvents(g) && mode !== "normal" && elephantNoEffect(g, mode)) mode = "normal";
      return { type: "animal", mode: p.reserve > 1 ? mode : "normal" };
    }
    if (pending.stage === "reward" && pending.animal === "minks") {
      const limit = Math.min(
        3,
        Math.max(
          0,
          p.reserve -
            (isFinalRound(g) && p.tribe?.objective === "cautious"
              ? objectiveProgress(g).target
              : 0),
        ),
      );
      if (!limit || isFinalRound(g)) return { type: "animal", amount: limit };
      // Preserve production stock once the next useful Tech is funded. This
      // asks the ordinary buying policy about visible cards, never a deck.
      const funded = clone(g);
      funded.players[p.id].credits += limit;
      funded.players[p.id].reserve -= limit;
      const purchase = fallback({
        ...funded,
        phase: "tech",
        pending: null,
        context: null,
        simultaneous: undefined,
      });
      const needed =
        purchase.type === "buy" && purchase.tech
          ? Math.max(
              0,
              purchaseCost(
                funded,
                purchase.tech,
                p.id,
                !!purchase.fullPrice,
                purchase.value ?? 0,
              ) - p.credits,
            )
          : limit;
      return { type: "animal", amount: Math.min(limit, needed) };
    }
    if (pending.stage === "reward" && pending.animal === "pangolins") {
      const s = system(g, pending.system!);
      const q = rank(
        s.planets.filter((q) => settlementSpace(g, q) > 0),
        (q) => planetValue(g, s, q),
      )[0];
      return q &&
        p.reserve &&
        !(
          isFinalRound(g) &&
          p.tribe?.objective === "cautious" &&
          p.reserve === objectiveProgress(g).target &&
          q.owners[p.id]
        )
        ? { type: "animal", planet: q.id }
        : { type: "animal", skip: true };
    }
    if (pending.stage === "action")
      return powerAction(g, { type: "animal", skip: true });
  }
  if (
    g.simultaneous?.stage === "resolve" &&
    g.simultaneous.frames[p.id]?.chooseAction
  ) {
    if (!isFinalRound(g)) return baseline();
    const target = system(g, g.simultaneous.choices[p.id].system);
    return {
      type: "simAction",
      action: rank(
        ACTION_ORDER,
        (action) => bestBody(g, target, action).value,
      )[0],
    };
  }
  if (simPowerChoice(g)) return powerAction(g, baseline());
  if (pending?.kind === "eminent") {
    const home = system(g, p.home!),
      evaluate = position(g);
    return {
      type: "eminent",
      use: bestBody(g, home, "settle").value > evaluate(g) + 0.001,
    };
  }
  if (g.phase === "homes" && !pending) {
    const s = rank(
      legalHomeSystems(g),
      (s) =>
        openingHomeValue(g, s) +
        s.planets.filter((q) => q.capacity === 3).length *
          Number(p.tribe?.objective === "diverse"),
    )[0];
    return { type: "home", system: s.id };
  }
  if (g.phase === "investments" && !pending)
    return isFinalRound(g) ? allocation(g, p.invested, true) : baseline();
  if (g.phase === "reinforce" && !pending)
    return isFinalRound(g) || hasAnimal(g, p.id, "storks")
      ? allocation(g, reinforceCount(g), false)
      : baseline();
  if (pending?.kind === "genesis") {
    const choice = genesisChoice(g);
    if (choice) return { type: "feature", ...choice.option };
  }
  if (g.phase === "tech" && !pending) {
    const old = baseline();
    if (old.type !== "buy") return old;
    const options: { command: Command; value: number }[] = [
      { command: { type: "buy", tech: null }, value: 0 },
    ];
    if (
      isFinalRound(g) &&
      p.tribe?.objective === "cautious" &&
      p.reserve < objectiveProgress(g).target &&
      p.credits &&
      hasTech(g, p.id, "flexible-economy")
    ) {
      const count = Math.min(
          objectiveProgress(g).target - p.reserve,
          p.credits,
        ),
        trial = clone(g);
      trial.players[p.id].reserve += count;
      trial.players[p.id].credits -= count;
      options.push({
        command: { type: "returnCredits", count },
        value: objectiveDelta(g, trial),
      });
    }
    for (const t of g.market) {
      if (t === "tech.sabotage" || purchaseReason(g, t)) continue;
      const trial = clone(g),
        q = trial.players[p.id],
        cost = purchaseCost(g, t);
      q.credits -= cost;
      q.reserve += cost - 1;
      q.techs.push(t);
      const placed =
        t === "tech.genesis" ? genesisChoice(trial)?.trial : undefined;
      const end = placed ?? trial;
      let recover = 0;
      if (
        isFinalRound(g) &&
        p.tribe?.objective === "cautious" &&
        hasTech(g, p.id, "flexible-economy")
      ) {
        recover = Math.min(
          Math.max(0, objectiveProgress(g).target - end.players[p.id].reserve),
          end.players[p.id].credits,
        );
        end.players[p.id].credits -= recover;
        end.players[p.id].reserve += recover;
      }
      const delta = objectiveDelta(g, end);
      const strategic = t === old.tech ? 3 : 1;
      const value = isFinalRound(g)
        ? hardTechValue(g, t, 4) +
          delta +
          Number(t === old.tech) * 0.05 -
          cost * 0.0001
        : strategic + delta + (t === old.tech ? 2 : 0);
      if (t === old.tech || Math.abs(delta) > 0.01)
        options.push({
          command:
            recover && hasTech(g, p.id, "flexible-economy")
              ? { type: "returnCredits", count: recover }
              : { type: "buy", tech: t },
          value,
        });
    }
    if (old.tech === "tech.sabotage") return old;
    if (!isFinalRound(g) && !options.some((o) => o.value > 5.1)) return old;
    return rank(options, (o) => o.value)[0].command;
  }
  // Retain Skynet's opening and round plans. Jointly compare the final two
  // normal slots with public Objectives, when the scoring trade-offs are close.

  if (g.phase === "plan" && !pending && isFinalRound(g)) {
    const result = searchRound(g, tools(g), true);
    if (result) return { type: "plan", system: result.placement };
  }
  if (
    g.phase === "actions" &&
    !pending &&
    objectivePlanning(g) &&
    (!g.simultaneous || ["choose", "resolve"].includes(g.simultaneous.stage))
  ) {
    const reserved = g.simultaneous?.choices[p.id];
    const old = baseline();
    const planning = tools(g, old.type === "resolve" ? old : undefined);
    const result = searchRound(
      g,
      planning,
      false,
      eligibleTokens(g).map((s) => s.id),
      reserved
        ? { system: reserved.system, action: reserved.action }
        : undefined,
    );
    if (result) {
      const f = result.first;
      if (g.simultaneous?.stage === "choose")
        return { type: "simSelect", system: f.system, slot: f.action };
      const command: Command = {
        type: "resolve",
        system: f.system,
        action: f.action,
        ...(reserved ? { slot: reserved.slot } : {}),
        bank: true,
        ...planning.choices(g, system(g, f.system), f.action, f.variant),
        invest: f.invest,
      };
      return powerAction(g, command);
    }
  }
  if (pending?.kind === "settle" || pending?.kind === "rapid") {
    const s = system(g, pending.system);
    if (pending.kind === "rapid") {
      const q = rank(
        s.planets.filter((q) => settlementSpace(g, q) > 0),
        (q) => planetValue(g, s, q),
      )[0];
      return q
        ? { type: "rapid", planet: q.id }
        : { type: "rapid", skip: true };
    }
    if (!isFinalRound(g)) return baseline();
    const choice = bestBody(g, s, "settle", true).choice;
    return {
      type: "settleBatch",
      settlements: choice.settlements!,
      replacements: choice.replacements,
    };
  }
  if (pending?.kind === "action" && isFinalRound(g)) {
    const s = system(g, pending.system),
      b = bestBody(g, s, pending.action, true);
    return { type: "act", bank: true, ...b.choice };
  }
  if (pending?.kind === "move" && isFinalRound(g)) {
    const s = system(g, pending.system),
      allowed = pending.entrySources;
    const candidates = [0, 1, 2].map((v) => move(g, s, v, allowed));
    const legal = candidates.filter((c) => sum(c.sources) > 0);
    if (legal.length) {
      const evaluate = position(g),
        t = tools(g);
      const choice = rank(legal, (c) =>
        evaluate(
          forecastAction(
            g,
            { system: s.id, action: "move", invest: false, bodyOnly: true },
            { ...t, rootChoices: () => c },
          ),
        ),
      )[0];
      return { type: "move", sources: choice.sources! };
    }
  }
  const command = baseline();
  if (command.type === "resolve") return powerAction(g, command);
  return command;
}
function objectivePlanning(g: Game) {
  return (
    isFinalRound(g) && g.phase !== "plan" && g.players[g.turn].used.length >= 2
  );
}

function simPowerChoice(g: Game) {
  return (
    g.simultaneous?.stage === "resolve" &&
    g.simultaneous.frames[g.turn]?.choosePower
  );
}

/** Public-input corrections only: preserve Flexibility sequencing, pay a power
 * marker before production, and recheck Patrol after ordinary-Ship limits. */
export function ultronInputGuard(g: Game, command: Command): Command {
  if (
    command.type === "simPower" &&
    !command.skip &&
    (!command.action ||
      !g.players[g.turn].reserve ||
      g.players[g.turn].tribe?.actions.includes(command.action))
  )
    return { type: "simPower", skip: true };
  if (
    command.type === "resolve" &&
    g.simultaneous?.stage === "resolve" &&
    g.simultaneous.frames[g.turn]?.chooseAction
  )
    return { type: "simAction", action: command.action };
  if (
    (command.type === "resolve" || command.type === "act") &&
    !command.invest &&
    command.attack
  ) {
    const originalAttack = command.attack;
    const target =
      command.power?.system ??
      (command.type === "resolve"
        ? command.system
        : g.pending && "system" in g.pending
          ? g.pending.system
          : g.context?.system);
    const s = g.systems.find((s) => s.id === target);
    if (
      s &&
      Object.values(originalAttack.settlements).some((targets) =>
        Object.entries(targets).some(
          ([id, n]) =>
            n > 0 &&
            patrolBlocks(g, s, Number(id), originalAttack.ships[id] ?? 0),
        ),
      )
    ) {
      const repaired = bestBody(g, s, "attack", true).choice.attack;
      if (repaired) command = { ...command, attack: repaired };
    }
  }
  if ((command.type !== "resolve" && command.type !== "act") || command.invest)
    return command;
  const choice = g.simultaneous?.choices[g.turn],
    action =
      command.type === "resolve"
        ? command.action
        : g.pending?.kind === "action"
          ? g.pending.action
          : undefined,
    pays =
      !!command.power ||
      (command.type === "resolve" &&
        !!choice?.power &&
        !g.simultaneous?.frames[g.turn]?.started);
  if (action !== "produce" || !pays) return command;
  return {
    ...command,
    credits: Math.min(
      command.credits ?? 0,
      Math.max(0, g.players[g.turn].reserve - 1),
    ),
  };
}

/** The caller has already removed all hidden information from this view. */
export function ultronCommand(
  observation: Game,
  fallback: (g: Game) => Command,
): Command {
  return ultronInputGuard(observation, decideUltron(observation, fallback));
}

// Reuse the existing public-information tactics without changing Expansion's policy.
export { choices as ultronBodyChoices, tools as ultronPlanningTools };
