import { chooseComputerCommand, computerActor } from "./computer.js";
import {
  ultronBodyChoices,
  ultronPlanningTools,
  ultronInputGuard,
} from "./computer-ultron.js";
import {
  copyPosition,
  forecastAction,
  positionValue,
  searchRound,
} from "./computer-search.js";
import { baseClosingValue } from "./computer-ultron-closing.js";
import {
  fundedAttack,
  hardTechValue,
  rivalWeights,
  scoringAttack,
} from "./computer-hard.js";
import {
  attackCost,
  availableSystems,
  blackHoles,
  canMove,
  canSoylent,
  attackTargetAllowed,
  eligibleTokens,
  hasTech,
  isFinalRound,
  production,
  purchaseCost,
  purchaseReason,
  reinforceCount,
  settlementSpace,
  system,
} from "./engine.js";
import { reinforcementSystems } from "./expansion-engine.js";
import type { ActionChoices, Command, Game, System } from "./types.js";
import type { StrategyTools } from "./computer-search.js";

export const ULTRON_BASE_VERSION = "ultron-base-3";
export const ULTRON_BASE_FORBIDDEN = [
  "tech.government-incentives",
  "tech.rapid-advance",
  "tech.banking",
] as const;
const forbidden = new Set<string>(ULTRON_BASE_FORBIDDEN);
const preferred = new Set(["tech.death-sun", "tech.soylent-green"]);
function allowedTech(g: Game, id: string) {
  return (
    !forbidden.has(id) &&
    (!preferred.has(id) ||
      !g.players[g.turn].techs.some(
        (owned) => owned !== id && preferred.has(owned),
      ))
  );
}
const rank = <T>(xs: readonly T[], value: (x: T) => number) =>
  xs
    .map((x, i) => ({ x, i, v: value(x) }))
    .sort((a, b) => b.v - a.v || a.i - b.i)
    .map((o) => o.x);

/** Fixed, public heuristics. Experiments pass alternatives here, never secret game data. */
export interface BaseUltronPolicy {
  planning: boolean;
  economy: number;
  pressure: number;
  bidSaving: number;
  funding?: boolean;
  closingAt?: number;
}
export const ULTRON_BASE_POLICY: Readonly<BaseUltronPolicy> = Object.freeze({
  planning: true,
  economy: 0.4,
  pressure: 0.35,
  bidSaving: 0.65,
  funding: true,
  closingAt: 0,
});
/** Larger games need their existing fleet growth and Event-bidding budget. */
export const ULTRON_BASE_CROWDED_POLICY: Readonly<BaseUltronPolicy> =
  Object.freeze({
    ...ULTRON_BASE_POLICY,
    funding: false,
    bidSaving: 0,
  });

function techValue(g: Game, id: string) {
  const p = g.players[g.turn],
    left = Math.max(0, g.roundLimit - g.round);
  const weights: Record<string, number> = {
    "population-explosion": 3.5,
    "frontier-pioneer": 2.6,
    spice: 2.7,
    "research-lab": 2.2,
    "soylent-green": 2.7,
    "death-sun": 2.2,
    mercenaries: 1.8,
    cloaking: 1.8,
    insurance: 1.6,
    agility: 1.7,
    "flexible-economy": 1.5,
    filibuster: 1.7,
  };
  let value = 4 + left * (weights[id.slice(5)] ?? 1.1);
  if (id === "tech.spice" && hasTech(g, p.id, "population-explosion"))
    value += left * 2;
  if (
    id === "tech.frontier-pioneer" &&
    hasTech(g, p.id, "population-explosion")
  )
    value += left;
  if (preferred.has(id)) value += left ? 7 : 0.1;
  // Establish an income-and-expansion engine before the expensive combat Tech.
  // Population Explosion is especially useful without Government Incentives.
  if (id === "tech.population-explosion" && left >= 2) value += left * 2;
  if (id === "tech.death-sun")
    value +=
      Math.min(
        5,
        g.systems.reduce(
          (n, s) =>
            n +
            Number(
              s.ships[p.id] > 1 &&
                s.ships.some((v, id) => id !== p.id && v > 0),
            ),
          0,
        ),
      ) * 0.5;
  if (id === "tech.soylent-green")
    value +=
      Math.min(
        5,
        g.systems
          .filter((s) => s.revealed)
          .reduce(
            (n, s) =>
              n +
              s.planets.filter(
                (q) => !q.owners[p.id] && q.owners.some((v) => v > 0),
              ).length,
            0,
          ),
      ) * 0.3;
  return hardTechValue(g, id, value);
}
function purchaseOptions(g: Game, candidates = g.market) {
  const rich = {
    ...g,
    players: g.players.map((p) =>
      p.id === g.turn
        ? { ...p, credits: 100, reserve: Math.max(1, p.reserve) }
        : p,
    ),
  };
  return candidates
    .filter(
      (id) =>
        allowedTech(g, id) &&
        id !== "tech.sabotage" &&
        !purchaseReason(rich, id),
    )
    .map((id) => ({ id, cost: purchaseCost(g, id), value: techValue(g, id) }));
}
function combatChoice(
  g: Game,
  options = purchaseOptions(
    g,
    g.market.filter((id) => preferred.has(id)),
  ),
) {
  const choices = options.filter((o) => preferred.has(o.id));
  const affordable = choices.filter((o) => !purchaseReason(g, o.id));
  return rank(
    affordable.length ? affordable : choices,
    (o) => o.value - o.cost * 0.32,
  )[0]?.id;
}
function shopping(g: Game) {
  const options = purchaseOptions(g),
    chosen = combatChoice(g, options);
  return options.filter((o) => !preferred.has(o.id) || o.id === chosen);
}
function shoppingMarket(g: Game) {
  const chosen = combatChoice(g);
  return g.market.filter(
    (id) =>
      allowedTech(g, id) &&
      (!preferred.has(id) ||
        g.players[g.turn].techs.includes(id) ||
        id === chosen),
  );
}
function purchaseGoal(g: Game) {
  const options = shopping(g);
  return rank(options, (o) => o.value - o.cost * 0.32)[0]?.cost ?? 3;
}
function shop(g: Game, fallback: () => Command): Command {
  const p = g.players[g.turn],
    options = shopping(g).filter((o) => !purchaseReason(g, o.id));
  const best = rank(options, (o) =>
    isFinalRound(g)
      ? hardTechValue(g, o.id, 4) - o.cost * 0.08
      : o.value - o.cost * 0.32,
  )[0];
  if (!best || !preferred.has(best.id)) {
    const old = fallback();
    if (old.type === "buy" && old.tech === "tech.sabotage") return old;
  }
  if (!best) return { type: "buy", tech: null };
  if (g.roundLimit - g.round >= 2 && best.id !== "tech.population-explosion") {
    const next = shopping(g).filter(
      (o) =>
        preferred.has(o.id) &&
        o.cost > p.credits &&
        o.cost <=
          p.credits +
            Math.min(
              p.reserve,
              Math.max(3, ...g.systems.map((s) => production(g, s))),
            ),
    );
    if (next.some((o) => o.value > best.value + 5))
      return { type: "buy", tech: null };
  }
  return { type: "buy", tech: best.id };
}
/** Spend the extra planning budget only where a purchased combat power can act. */
function invasionOpportunity(g: Game) {
  const own = g.turn,
    soylent = hasTech(g, own, "soylent-green"),
    death = hasTech(g, own, "death-sun");
  if (!soylent && !death) return false;
  return g.systems.some(
    (s) =>
      s.revealed &&
      (s.ships[own] > 0 ||
        g.systems.some(
          (from) => from.ships[own] > 1 && canMove(g, own, from, s),
        )) &&
      ((soylent &&
        s.planets.some((q) => q.owners.some((n, id) => id !== own && n > 0)) &&
        s.planets
          .filter((q) => !q.blocked)
          .reduce(
            (n, q) =>
              n + Math.max(0, q.capacity - q.owners.reduce((a, b) => a + b, 0)),
            0,
          ) <
          s.ships[own] +
            g.systems
              .filter((from) => canMove(g, own, from, s))
              .reduce((n, from) => n + Math.max(0, from.ships[own] - 1), 0)) ||
        (death &&
          g.players.some(
            (p) =>
              p.id !== own &&
              ((s.ships[p.id] > 0 &&
                attackTargetAllowed(g, own, p.id, "ships")) ||
                (attackTargetAllowed(g, own, p.id, "settlements") &&
                  s.planets.some((q) => !q.owners[own] && q.owners[p.id] > 0))),
          ))),
  );
}
function pressure(g: Game) {
  const own = g.turn,
    p = g.players[own];
  let value = 0;
  for (const s of g.systems.filter((s) => s.revealed && s.ships[own] > 0)) {
    if (
      hasTech(g, own, "soylent-green") &&
      canSoylent(g, s) &&
      (!p.used.includes("settle") ||
        g.round < g.roundLimit ||
        (hasTech(g, own, "population-explosion") &&
          !p.used.includes("produce")))
    )
      value +=
        Math.min(
          Math.max(0, s.ships[own] - 1),
          s.planets.filter((q) => !q.owners[own] && q.owners.some((v) => v > 0))
            .length,
        ) * 0.8;
    if (
      hasTech(g, own, "death-sun") &&
      (!p.used.includes("attack") || g.round < g.roundLimit)
    )
      value +=
        Math.min(
          3,
          Math.max(0, s.ships[own] - 1),
          s.ships.filter((_, id) => id !== own).reduce((a, b) => a + b, 0) / 3,
        ) * 0.4;
  }
  return value;
}
function evaluation(g: Game, policy: BaseUltronPolicy) {
  const base = isFinalRound(g)
    ? baseClosingValue(g, (id) => allowedTech(g, id))
    : positionValue;
  const options = shopping(g),
    horizon = Math.max(0, g.roundLimit - g.round);
  return (state: Game, topology?: readonly (readonly number[])[]) => {
    const p = state.players[g.turn],
      budget = p.credits + p.invested;
    const saving = horizon
      ? Math.max(
          0,
          ...options.map(
            (o) => o.value * Math.min(1, budget / Math.max(1, o.cost)),
          ),
        ) * policy.economy
      : 0;
    return base(state, topology) + saving + pressure(state) * policy.pressure;
  };
}
/** Enumerate legal Soylent choices using public ownership, never Explore outcomes.
 * Keep the patrol alternative, and consider removing a rival's last Settlement
 * even on an already-shared planet. Filling the system is a separate variant.
 */
function settle(g: Game, s: System, variant: number): ActionChoices {
  if (!hasTech(g, g.turn, "soylent-green"))
    return ultronBodyChoices(g, s, "settle", Math.min(2, variant));
  const work = copyPosition(g),
    target = system(work, s.id),
    own = g.turn;
  const weights = rivalWeights(g),
    keep = variant === 2 ? 0 : 1;
  const settlements: Record<string, number> = {},
    replacements: Record<string, Record<string, number>> = {};
  let left = s.ships[own];
  const add = (q: System["planets"][number], n: number) => {
    q.owners[own] += n;
    settlements[q.id] = (settlements[q.id] ?? 0) + n;
    left -= n;
  };
  // One foothold per planet gives a point and unlocks later production.
  for (const q of rank(
    target.planets.filter(
      (q) => !q.owners[own] && settlementSpace(work, q) > 0,
    ),
    (q) => 4 + Number(q.owners.reduce((a, b) => a + b, 0) + 1 >= q.capacity),
  )) {
    if (left <= keep) break;
    add(q, 1);
  }
  if (variant === 4) {
    const deficit = target.planets
      .filter((q) => !q.blocked)
      .reduce(
        (n, q) =>
          n + Math.max(0, q.capacity - q.owners.reduce((a, b) => a + b, 0)),
        0,
      );
    if (deficit < left - keep)
      for (const q of target.planets.filter((q) => !q.blocked))
        add(q, Math.max(0, q.capacity - q.owners.reduce((a, b) => a + b, 0)));
  }
  if (canSoylent(g, s, own, settlements)) {
    while (left > keep) {
      const options = target.planets.flatMap((q) =>
        g.players.flatMap((p) => {
          if (p.id === own || !q.owners[p.id]) return [];
          const counts = q.owners[own] ? [q.owners[p.id]] : [1, q.owners[p.id]];
          return [...new Set(counts)]
            .filter((n) => n <= left - keep)
            .map((n) => ({
              q,
              owner: p.id,
              n,
              value:
                (Number(!q.owners[own]) * 4 +
                  Number(n === q.owners[p.id]) * weights[p.id] * 3) /
                n,
            }));
        }),
      );
      const best = rank(options, (o) => o.value)[0];
      if (!best) break;
      const { q, owner, n } = best;
      (replacements[q.id] ??= {})[owner] =
        (replacements[q.id]?.[owner] ?? 0) + n;
      q.owners[owner] -= n;
      q.owners[own] += n;
      left -= n;
      // A larger removal can refund enough Credits to fund a rival's final
      // Tech. Keep a single-target alternative for the score projection.
      if (variant === 1) break;
    }
  }
  // A production-oriented alternative can fill small planets without forcing it.
  if (variant === 0)
    for (const q of rank(
      target.planets.filter((q) => !q.blocked),
      (q) => -Math.max(0, q.capacity - q.owners.reduce((a, b) => a + b, 0)),
    )) {
      const n = Math.max(0, q.capacity - q.owners.reduce((a, b) => a + b, 0));
      if (n && n <= left - keep) add(q, n);
    }
  return { settlements, replacements };
}
function invasion(g: Game, to: System): ActionChoices {
  const own = g.turn,
    targets = hasTech(g, own, "soylent-green")
      ? to.planets
          .filter((q) => !q.blocked)
          .reduce(
            (n, q) =>
              n + Math.max(0, q.capacity - q.owners.reduce((a, b) => a + b, 0)),
            0,
          ) +
        Math.min(
          5,
          to.planets.reduce(
            (n, q) =>
              n + q.owners.filter((v, id) => id !== own && v > 0).length,
            0,
          ),
        )
      : 0;
  const enemies = to.ships.reduce((n, v, id) => n + (id === own ? 0 : v), 0);
  let wanted =
    Math.max(
      targets + 1,
      hasTech(g, own, "death-sun") ? attackCost(g, enemies, 0) + 1 : 0,
    ) +
    blackHoles(to) -
    to.ships[own];
  const sources: Record<string, number> = {};
  for (const from of rank(
    g.systems.filter((s) => s.ships[own] > 1 && canMove(g, own, s, to)),
    (s) =>
      s.ships[own] -
      s.planets.filter((q) => !q.owners[own] && settlementSpace(g, q) > 0)
        .length,
  )) {
    const n = Math.max(0, Math.min(wanted, from.ships[own] - 1));
    if (n) {
      sources[from.id] = n;
      wanted -= n;
    }
  }
  return { sources };
}
/** Fund the chosen Tech from surplus production while keeping a local settling
 * fleet. This changes a legal allocation, never the production total or stock.
 */
function fundProduction(
  g: Game,
  command: Command,
  policy: BaseUltronPolicy,
): Command {
  if (
    !policy.funding ||
    isFinalRound(g) ||
    (command.type !== "resolve" && command.type !== "act") ||
    command.invest
  )
    return command;
  const action =
    command.type === "resolve"
      ? command.action
      : g.pending?.kind === "action"
        ? g.pending.action
        : undefined;
  if (action !== "produce") return command;
  const target =
    command.type === "resolve"
      ? command.system
      : g.pending?.kind === "action"
        ? g.pending.system
        : undefined;
  if (!target) return command;
  const s = system(g, target),
    own = g.turn,
    p = g.players[own];
  const desired = purchaseGoal(g),
    need = Math.max(0, desired - p.credits);
  if (!need) return command;
  const canSettle =
    !p.used.includes("settle") || hasTech(g, own, "population-explosion");
  const fleet = canSettle
    ? Math.max(
        0,
        s.planets.filter((q) => !q.owners[own] && settlementSpace(g, q) > 0)
          .length +
          1 -
          s.ships[own],
      )
    : 0;
  const spare = Math.max(0, Math.min(p.reserve, production(g, s)) - fleet);
  return {
    ...command,
    credits: Math.max(command.credits ?? 0, Math.min(need, spare)),
  };
}
function planning(
  g: Game,
  policy: BaseUltronPolicy,
  baseline?: Extract<Command, { type: "resolve" }>,
) {
  const t = ultronPlanningTools(g, baseline),
    goal = purchaseGoal(g),
    cache = new WeakMap<Game, Map<string, ActionChoices>>();
  const choices: StrategyTools["choices"] = (state, s, action, variant = 0) => {
    let row = cache.get(state);
    if (!row) cache.set(state, (row = new Map()));
    const key = `${s.id}:${action}:${variant}`;
    const found = row.get(key);
    if (found) return found;
    let result =
      action === "settle"
        ? settle(state, s, variant)
        : ultronBodyChoices(state, s, action, Math.min(2, variant));
    if (result.invest) {
      row.set(key, result);
      return result;
    }
    if (
      variant === 3 &&
      state === g &&
      baseline?.system === s.id &&
      baseline.action === action
    )
      result = baseline;
    else if (action === "produce" && variant === 2)
      result = {
        credits: Math.min(
          state.players[state.turn].reserve,
          production(state, s),
          Math.max(0, goal - state.players[state.turn].credits),
        ),
      };
    else if (action === "move" && variant === 4 && s.revealed)
      result = invasion(state, s);
    else if (action === "attack" && variant === 4)
      result = { attack: scoringAttack(state, s, result.attack!) };
    else if (action === "attack" && variant === 5)
      result = { attack: fundedAttack(state, s, result.attack!, goal, 1) };
    row.set(key, result);
    return result;
  };
  t.position = evaluation(g, policy);
  t.choices = choices;
  t.rootChoices = choices;
  t.variants = (state, s, action) => {
    const values = [0, 1, 2];
    if (
      state === g &&
      baseline?.system === s.id &&
      baseline.action === action &&
      !baseline.invest
    )
      values.push(3);
    if (action === "attack") values.push(4, 5);
    if (action === "settle" && hasTech(state, state.turn, "soylent-green"))
      values.push(4);
    if (
      action === "move" &&
      s.revealed &&
      (hasTech(state, state.turn, "soylent-green") ||
        hasTech(state, state.turn, "death-sun"))
    )
      values.push(4);
    const seen = new Set<string>();
    return values.filter((v) => {
      const key = JSON.stringify(choices(state, s, action, v));
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  };
  return t;
}
function allocation(
  g: Game,
  amount: number,
  creditsAllowed: boolean,
  policy: BaseUltronPolicy,
): Command {
  const work = copyPosition(g),
    own = g.turn,
    p = work.players[own],
    evaluate = evaluation(g, policy),
    ships: Record<string, number> = {};
  let credits = 0;
  if (creditsAllowed) p.invested = 0;
  const count = creditsAllowed ? amount : Math.min(amount, p.reserve);
  for (let i = 0; i < count; i++) {
    const options: { system?: string; value: number }[] = [];
    for (const s of creditsAllowed
      ? availableSystems(work)
      : reinforcementSystems(work)) {
      const trial = copyPosition(work);
      system(trial, s.id).ships[own]++;
      if (!creditsAllowed) trial.players[own].reserve--;
      options.push({ system: s.id, value: evaluate(trial) });
    }
    if (creditsAllowed) {
      const trial = copyPosition(work);
      trial.players[own].credits++;
      options.push({ value: evaluate(trial) });
    }
    const best = rank(options, (o) => o.value)[0];
    if (!best) break;
    if (best.system) {
      ships[best.system] = (ships[best.system] ?? 0) + 1;
      system(work, best.system).ships[own]++;
      if (!creditsAllowed) p.reserve--;
    } else {
      credits++;
      p.credits++;
    }
  }
  return { type: "allocate", ships, credits };
}

/** Receives the same masked observation as HAL/Skynet. Restrictions affect this bot only. */
export function ultronBaseCommand(
  observation: Game,
  policy: BaseUltronPolicy = observation.players.length >= 4
    ? ULTRON_BASE_CROWDED_POLICY
    : ULTRON_BASE_POLICY,
): Command {
  if (observation.config.edition === "expansion")
    throw Error("The Base Ultron policy cannot control an Expansion game.");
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
  const permitted = {
    ...g,
    market: shoppingMarket(g),
  };
  let old: Command | undefined;
  const fallback = () => (old ??= chooseComputerCommand(permitted));
  const p = g.players[g.turn],
    pending = g.pending,
    sim = g.simultaneous;
  if (g.phase === "tech" && !pending) return shop(g, fallback);
  if (pending?.kind === "eventChoice" && pending.event === "event.vorsprung") {
    const c = fallback();
    return c.type === "eventChoice" && c.tech && !allowedTech(g, c.tech)
      ? { type: "eventChoice", skip: true }
      : c;
  }
  if (pending?.kind === "bid") {
    const c = fallback();
    return c.type === "bid"
      ? {
          ...c,
          amount: Math.min(
            c.amount,
            Math.max(
              0,
              p.credits - Math.ceil(purchaseGoal(g) * policy.bidSaving),
            ),
          ),
        }
      : c;
  }
  if (!policy.planning) return ultronInputGuard(g, fallback());
  const invasionReady = invasionOpportunity(g);
  const closing = isFinalRound(g) && p.used.length >= (policy.closingAt ?? 0);
  if ((g.phase === "investments" || g.phase === "reinforce") && !pending)
    return isFinalRound(g) || invasionReady
      ? allocation(
          g,
          g.phase === "investments" ? p.invested : reinforceCount(g),
          g.phase === "investments",
          policy,
        )
      : fallback();
  if (g.phase === "plan" && !pending && (invasionReady || closing)) {
    const t = planning(g, policy),
      result = searchRound(g, t, true);
    if (result) return { type: "plan", system: result.placement };
  }
  if (
    g.phase === "actions" &&
    !pending &&
    (invasionReady || closing) &&
    (!sim || ["choose", "resolve"].includes(sim.stage))
  ) {
    if (sim?.stage === "resolve" && sim.frames[p.id]?.chooseAction)
      return fallback();
    const original = fallback(),
      t = planning(
        g,
        policy,
        original.type === "resolve" ? original : undefined,
      );
    const reserved = sim?.stage === "resolve" ? sim.choices[p.id] : undefined;
    const result = searchRound(
      g,
      t,
      false,
      eligibleTokens(g).map((s) => s.id),
      reserved
        ? { system: reserved.system, action: reserved.action }
        : undefined,
    );
    if (result) {
      const f = result.first;
      if (sim?.stage === "choose")
        return { type: "simSelect", system: f.system, slot: f.action };
      return ultronInputGuard(
        g,
        fundProduction(
          g,
          {
            type: "resolve",
            system: f.system,
            action: f.action,
            ...(reserved ? { slot: reserved.slot } : {}),
            bank: true,
            ...t.choices(g, system(g, f.system), f.action, f.variant),
            invest: f.invest,
          },
          policy,
        ),
      );
    }
  }
  if (pending?.kind === "action" && (invasionReady || closing)) {
    const t = planning(g, policy),
      target = system(g, pending.system);
    const variants = t.variants!(g, target, pending.action),
      evaluate = t.position!;
    const best = rank(variants, (v) =>
      evaluate(
        forecastAction(
          g,
          {
            system: target.id,
            action: pending.action,
            invest: false,
            bodyOnly: true,
            variant: v,
            source: pending.source?.slice(5),
          },
          t,
        ),
      ),
    )[0];
    return ultronInputGuard(
      g,
      fundProduction(
        g,
        {
          type: "act",
          bank: true,
          ...t.choices(g, target, pending.action, best),
        },
        policy,
      ),
    );
  }
  const command = fallback();
  return command.type === "buy" && command.tech && !allowedTech(g, command.tech)
    ? { type: "buy", tech: null }
    : ultronInputGuard(g, fundProduction(g, command, policy));
}
