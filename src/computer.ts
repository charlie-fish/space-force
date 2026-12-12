import { CARD_MAP } from "./content.js";
import { createOpponentModel } from "./computer-opponents.js";
import { publicResponse } from "./computer-response.js";
import { closingValue } from "./computer-closing.js";
import {
  TERRITORY_WEIGHTS,
  guaranteedExit,
  relayFleetDemand,
  orientationValue,
  orientationPreservesRoutes,
  territoryFeatureValue,
} from "./computer-territory.js";
import {
  hardFeatureValue,
  hardMigration,
  hardTechValue,
  openingHomeValue,
  sabotageValue,
  scoringAttack,
  fundedAttack,
} from "./computer-hard.js";
import {
  forecastAction,
  positionValue,
  searchRound,
} from "./computer-search.js";
import {
  activePlayerIds,
  attackCost,
  attackTargetAllowed,
  availableSystems,
  blackHoles,
  canMove,
  canPlan,
  canSoylent,
  eligibleTokens,
  eventTechOptions,
  featureOptions,
  forcedInvestment,
  hasTech,
  isFinalRound,
  patrolBlocks,
  player,
  production,
  prophecyOptions,
  purchaseCost,
  purchaseReason,
  reinforceCount,
  sabotageTargets,
  scoreGame,
  settlementSpace,
  system,
} from "./engine.js";
import {
  ACTION_ORDER,
  actionView,
  simultaneousOwners,
} from "./simultaneous.js";
import type {
  Action,
  ActionChoices,
  AttackPayload,
  Command,
  Game,
  Planet,
  System,
} from "./types.js";

/** Independent of the rules version: committed computer commands replay normally. */
export const COMPUTER_VERSION = 6;
export const EASIER_COMPUTER_VERSION = 3;
export const computerDifficulty = (g: Game, owner = g.turn) =>
  g.config.harderComputerPlayers?.includes(computerActor(g, owner))
    ? "harder"
    : "easier";
export const computerStrategy = (g: Game, owner = g.turn) =>
  computerDifficulty(g, owner) === "harder"
    ? COMPUTER_VERSION
    : EASIER_COMPUTER_VERSION;
const hard = (g: Game) => computerDifficulty(g) === "harder";
// Keep the established full-table policy: the new terrain forecast did not
// improve seven-player development results.
const enhanced = (g: Game) => g.players.length < 7 && hard(g);
export const isComputer = (g: Game, id: number) =>
  g.config.computerPlayers?.includes(id) ?? false;
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const total = (values: Record<string, number> = {}) =>
  sum(Object.values(values));
const ranked = <T>(xs: readonly T[], value: (item: T) => number): T[] =>
  xs
    .map((item, index) => ({ item, index, value: value(item) }))
    .sort((a, b) => b.value - a.value || a.index - b.index)
    .map((x) => x.item);

export function computerActor(g: Game, owner: number): number {
  for (let n = 0; n < g.players.length; n++) {
    const id = (owner + n) % g.players.length;
    if (!g.players[id].forfeited) return id;
  }
  throw Error("No active player can make this decision.");
}
export function computerDecisionOwner(g: Game): number | null {
  if (g.phase === "finished" || !g.config.computerPlayers?.length) return null;
  const owners = g.simultaneous
    ? simultaneousOwners(g)
    : g.pending?.kind === "bid"
      ? activePlayerIds(g).filter((id) => g.auction!.bids[id] === null)
      : [g.turn];
  return owners.find((owner) => isComputer(g, computerActor(g, owner))) ?? null;
}

/** Only public state and this seat's own information cross the strategy boundary. */
export function computerObservation(game: Game, owner: number): Game {
  const g = actionView(game, owner),
    s = g.simultaneous;
  return {
    ...g,
    turn: owner,
    seed: 0,
    rng: 0,
    commands: [],
    log: [],
    events: g.events.map((card, index) =>
      hasTech(g, owner, "foresight") && index < 2 ? card : "hidden",
    ),
    exploreBag: g.exploreBag.map(() => "credit1"),
    players: g.players.map((p) => ({
      ...p,
      techs: p.techs.slice(),
      used: p.used.slice(),
    })),
    systems: g.systems.map((s) => ({
      ...s,
      template: s.revealed ? s.template : "hidden",
      rotation: s.revealed ? s.rotation : 0,
      extraHoles: s.revealed ? s.extraHoles : 0,
      extraWarp: s.revealed && s.extraWarp,
      ships: s.ships.slice(),
      tokens: s.tokens.slice(),
      extraEdges: s.extraEdges.slice(),
      planets: s.revealed
        ? s.planets.map((p) => ({
            ...p,
            owners: p.owners.slice(),
            explore: p.exploreFaceUp ? p.explore : p.explore ? "credit1" : null,
          }))
        : [],
    })),
    auction: g.auction
      ? {
          ...g.auction,
          bids: g.auction.bids.map((bid, id) =>
            g.pending?.kind === "bid" && id !== owner
              ? bid === null
                ? null
                : 0
              : bid,
          ),
        }
      : null,
    ...(s
      ? {
          simultaneous: {
            ...s,
            choices:
              s.stage === "choose" || s.stage === "insurance"
                ? s.choices[owner]
                  ? { [owner]: { ...s.choices[owner] } }
                  : {}
                : Object.fromEntries(
                    Object.entries(s.choices).map(([id, c]) => [id, { ...c }]),
                  ),
            frames: s.frames[owner] ? { [owner]: { ...s.frames[owner] } } : {},
          },
        }
      : {}),
  };
}

function expansion(g: Game, s: System): number {
  if (!s.revealed) return 3.4;
  return sum(
    s.planets.map((p) =>
      p.blocked
        ? 0
        : (p.owners[g.turn] ? 0.35 : 1.5) * Math.min(1, settlementSpace(g, p)),
    ),
  );
}
function fleetValue(g: Game, s: System): number {
  const n = s.ships[g.turn];
  return (
    expansion(g, s) / (n + 1) +
    g.systems
      .filter((to) => canMove(g, g.turn, s, to))
      .reduce((best, to) => Math.max(best, expansion(g, to) / (n + 2)), 0) +
    (n ? 0 : 1.3)
  );
}
function planetValue(g: Game, p: Planet): number {
  if (
    p.exploreFaceUp &&
    p.explore === "otherSettlement" &&
    settlementSpace(g, p) === 1
  )
    return -2;
  return (
    (p.owners[g.turn] ? 0.4 : 3) +
    (p.explore ? 0.35 : 0) +
    (sum(p.owners) + 1 >= p.capacity ? 0.7 : 0) -
    p.capacity * 0.015
  );
}
function moveChoices(
  g: Game,
  to: System,
  allowed?: string[],
  variant = 0,
  exploredExits = g.phase === "actions",
): ActionChoices {
  const own = g.turn,
    sources: Record<string, number> = {};
  let wanted = Math.max(
    1,
    Math.ceil(expansion(g, to)) +
      (to.revealed ? blackHoles(to) : 0) +
      1 -
      to.ships[own],
  );
  if (variant === 1)
    wanted = Math.max(
      0,
      (to.revealed
        ? to.planets.filter((p) => !p.owners[own] && settlementSpace(g, p) > 0)
            .length
        : 4) +
        (to.revealed ? blackHoles(to) : 0) +
        1 -
        to.ships[own],
    );
  if (variant === 2)
    wanted = Math.max(
      wanted,
      sum(to.ships) -
        to.ships[own] +
        sum(to.planets.map((p) => sum(p.owners) - p.owners[own])) +
        1 -
        to.ships[own],
    );
  if (variant === 2 && enhanced(g) && exploredExits)
    wanted = Math.max(wanted, relayFleetDemand(g, to) ?? 0);
  const origins = ranked(
    g.systems.filter(
      (from) =>
        from.ships[own] > 0 &&
        (!allowed || allowed.includes(from.id)) &&
        (canMove(g, own, from, to) ||
          (enhanced(g) &&
            exploredExits &&
            TERRITORY_WEIGHTS.beliefs &&
            !from.revealed &&
            from.planets.some((planet) => planet.id.startsWith("forecast:")) &&
            guaranteedExit(g, from, to))),
    ),
    (s) => s.ships[own] - fleetValue(g, s),
  );
  for (const from of origins) {
    const keep = from.ships[own] > 1 ? 1 : 0;
    const n = Math.min(wanted, from.ships[own] - keep);
    if (n > 0) {
      sources[from.id] = n;
      wanted -= n;
    }
  }
  return {
    sources,
    ...(!to.revealed && total(sources) ? { reveal: true } : {}),
  };
}
function settleChoices(g: Game, s: System, variant = 0): ActionChoices {
  const placements: Record<string, number> = {},
    replacements: Record<string, Record<string, number>> = {};
  let left = s.ships[g.turn];
  const planets = ranked(
    s.planets.filter((p) => settlementSpace(g, p) > 0),
    (p) => planetValue(g, p),
  );
  for (const p of planets)
    if (
      left > (variant === 1 ? 1 : 0) &&
      !p.owners[g.turn] &&
      planetValue(g, p) >= 0
    ) {
      placements[p.id] = 1;
      left--;
    }
  for (const p of planets) {
    if (variant === 1) break;
    const n = Math.min(
      Math.max(0, left - (variant === 2 ? 0 : 1)),
      settlementSpace(g, p) - (placements[p.id] ?? 0),
    );
    if (n) {
      placements[p.id] = (placements[p.id] ?? 0) + n;
      left -= n;
    }
  }
  if (canSoylent(g, s, g.turn, placements))
    for (const p of ranked(s.planets, (p) => (p.owners[g.turn] ? 0 : 2)))
      for (const other of g.players.filter((p) => p.id !== g.turn)) {
        const n = Math.min(left, p.owners[other.id]);
        if (n) {
          (replacements[p.id] ??= {})[other.id] = n;
          left -= n;
        }
      }
  return {
    settlements: placements,
    ...(Object.keys(replacements).length ? { replacements } : {}),
  };
}
function attackChoices(g: Game, s: System): AttackPayload {
  let payload: AttackPayload = { sacrifice: 0, ships: {}, settlements: {} };
  let bestPayload: AttackPayload = { sacrifice: 0, ships: {}, settlements: {} },
    bestUtility = 0;
  const budget = s.ships[g.turn];
  const scores = scoreGame(g),
    ownScore = scores[g.turn].total;
  const leader = Math.max(
    ...scores
      .filter(
        (score) =>
          score.player !== g.turn && !g.players[score.player].forfeited,
      )
      .map((score) => score.total),
  );
  const priority = (id: number) =>
    g.players[id].forfeited
      ? 0.05
      : g.players.length === 2
        ? 1
        : 0.25 + 0.75 * Math.exp((scores[id].total - leader) / 3);
  const utility = () => {
    let value =
      -(payload.sacrifice === budget ? 4 : 0) - payload.sacrifice * 0.08;
    for (const other of g.players.filter((p) => p.id !== g.turn)) {
      const removed = payload.ships[other.id] ?? 0;
      value +=
        priority(other.id) *
        (removed * 0.12 + (removed && removed === s.ships[other.id] ? 4 : 0));
      for (const planet of s.planets) {
        const n = payload.settlements[planet.id]?.[other.id] ?? 0;
        value +=
          priority(other.id) *
          (n * 0.25 + (n && n === planet.owners[other.id] ? 4 : 0));
      }
    }
    return value;
  };
  // Compare casualty-by-casualty pressure with completing whole scoring targets.
  // Both use the public board and the engine's actual combat costs/protection rules.
  for (const grouped of [false, true]) {
    payload = { sacrifice: 0, ships: {}, settlements: {} };
    for (let n = 0; n < 280 && budget; n++) {
      const candidates: {
        score: number;
        cost: number;
        planet?: string;
        owner: number;
        amount: number;
      }[] = [];
      const ships = total(payload.ships),
        settlements = sum(Object.values(payload.settlements).map(total));
      for (const p of g.players.filter((p) => p.id !== g.turn)) {
        const pressure =
          priority(p.id) *
          (0.7 + Math.max(0, scores[p.id].total - ownScore) * 0.04);
        if (
          attackTargetAllowed(g, g.turn, p.id, "ships") &&
          (payload.ships[p.id] ?? 0) < s.ships[p.id]
        ) {
          const amount = grouped
            ? s.ships[p.id] - (payload.ships[p.id] ?? 0)
            : 1;
          const cost = attackCost(g, ships + amount, settlements);
          candidates.push({
            owner: p.id,
            amount,
            cost,
            score: grouped
              ? (pressure * (4 + amount * 0.12)) /
                Math.max(1, cost - payload.sacrifice)
              : pressure *
                (0.28 +
                  ((payload.ships[p.id] ?? 0) + 1 === s.ships[p.id] ? 0.9 : 0)),
          });
        }
        if (
          !attackTargetAllowed(g, g.turn, p.id, "settlements") ||
          patrolBlocks(g, s, p.id, payload.ships[p.id] ?? 0)
        )
          continue;
        for (const planet of s.planets)
          if (
            !planet.owners[g.turn] &&
            (payload.settlements[planet.id]?.[p.id] ?? 0) < planet.owners[p.id]
          ) {
            const amount = grouped
              ? planet.owners[p.id] -
                (payload.settlements[planet.id]?.[p.id] ?? 0)
              : 1;
            const cost = attackCost(g, ships, settlements + amount);
            candidates.push({
              owner: p.id,
              amount,
              planet: planet.id,
              cost,
              score: grouped
                ? (pressure * (4 + amount * 0.25)) /
                  Math.max(1, cost - payload.sacrifice)
                : pressure *
                  (0.55 +
                    ((payload.settlements[planet.id]?.[p.id] ?? 0) + 1 ===
                    planet.owners[p.id]
                      ? 1.25
                      : 0)),
            });
          }
      }
      const best = ranked(
        candidates.filter((c) => c.cost <= budget),
        (c) =>
          c.score -
          (c.cost - payload.sacrifice) * 0.18 -
          (c.cost === budget && c.cost > payload.sacrifice ? 0.8 : 0),
      )[0];
      if (!best) break;
      if (best.planet)
        (payload.settlements[best.planet] ??= {})[best.owner] =
          (payload.settlements[best.planet]?.[best.owner] ?? 0) + best.amount;
      else
        payload.ships[best.owner] =
          (payload.ships[best.owner] ?? 0) + best.amount;
      payload.sacrifice = best.cost;
      const value = utility();
      if (value > bestUtility) {
        bestUtility = value;
        bestPayload = {
          sacrifice: payload.sacrifice,
          ships: { ...payload.ships },
          settlements: Object.fromEntries(
            Object.entries(payload.settlements).map(([id, targets]) => [
              id,
              { ...targets },
            ]),
          ),
        };
      }
    }
  }
  return hard(g) ? scoringAttack(g, s, bestPayload) : bestPayload;
}
function actionChoices(
  g: Game,
  s: System,
  action: Action,
  plannedCreditGoal?: number,
  variant = 0,
  exploredExits = g.phase === "actions",
): ActionChoices {
  if (forcedInvestment(g, action)) return { invest: true };
  if (action === "move")
    return moveChoices(g, s, undefined, variant, exploredExits);
  if (action === "settle") return settleChoices(g, s, variant);
  if (action === "attack") {
    const base = attackChoices(g, s);
    return {
      attack: hard(g)
        ? fundedAttack(g, s, base, plannedCreditGoal ?? creditGoal(g), variant)
        : base,
    };
  }
  const p = player(g),
    output = Math.min(p.reserve, production(g, s));
  const goal = plannedCreditGoal ?? creditGoal(g);
  const neededShips = Math.min(5, Math.ceil(expansion(g, s)) + 1);
  const credits = Math.min(
    output,
    Math.max(0, goal - p.credits),
    Math.max(0, output - Math.max(0, neededShips - s.ships[p.id])),
  );
  if (variant === 1) return { credits: 0 };
  if (variant === 2) return { credits: output };
  return {
    credits:
      isFinalRound(g) &&
      player(g).used.includes("move") &&
      (player(g).used.includes("settle") || expansion(g, s) < 0.5)
        ? output
        : credits,
  };
}
function actionValue(
  g: Game,
  s: System,
  action: Action,
  choices = actionChoices(g, s, action),
): number {
  return (
    positionValue(
      forecastAction(
        g,
        { system: s.id, action, invest: Boolean(choices.invest) },
        planningTools(g),
      ),
    ) - positionValue(g)
  );
}
/* Raw opportunity estimates remain useful when distributing reinforcement Ships. */
function opportunityValue(
  g: Game,
  s: System,
  action: Action,
  choices = actionChoices(g, s, action),
): number {
  if (choices.invest) return 0;
  const p = player(g);
  if (action === "move") {
    const incoming = total(choices.sources);
    if (!incoming)
      return hasTech(g, g.turn, "mercenaries") && p.credits ? 1 : -1;
    const losses = s.revealed ? blackHoles(s) : 0;
    return (
      (s.ships[p.id] ? 0 : 1.3) +
      Math.min(Math.max(0, incoming - losses), expansion(g, s)) * 1.15 -
      losses * 0.8 +
      (hasTech(g, p.id, "rapid-advance") ? 1.5 : 0)
    );
  }
  if (action === "settle")
    return (
      sum(
        s.planets.map((p) =>
          (choices.settlements?.[p.id] ?? 0)
            ? planetValue(g, p) + (choices.settlements![p.id] - 1) * 0.3
            : 0,
        ),
      ) +
      sum(Object.values(choices.replacements ?? {}).map(total)) * 1.6
    );
  if (action === "produce")
    return (
      Math.min(p.reserve, production(g, s)) * 0.9 +
      (hasTech(g, p.id, "spice") ? 1.5 : 0) +
      (hasTech(g, p.id, "population-explosion") ? 1.5 : 0)
    );
  const attack = choices.attack!;
  return (
    total(attack.ships) * 0.45 +
    sum(Object.values(attack.settlements).map(total)) * 1.4 -
    attack.sacrifice * 0.15 -
    (attack.sacrifice && attack.sacrifice === s.ships[p.id] ? 0.8 : 0)
  );
}
function bestAction(
  g: Game,
  systems: System[],
  actions = ACTION_ORDER.filter((a) => !player(g).used.includes(a)),
) {
  return ranked(
    systems.flatMap((s) =>
      actions.map((action) => ({
        s,
        action,
        value: actionValue(g, s, action),
      })),
    ),
    (v) => v.value,
  )[0];
}
function allocation(
  g: Game,
  amount: number,
  allowCredits: boolean,
): { credits: number; ships: Record<string, number> } {
  const ships: Record<string, number> = {},
    p = player(g);
  let credits = 0;
  const goal = creditGoal(g);
  const final = isFinalRound(g);
  const endgameSettlement = (s: System) =>
    s.id === p.home &&
    hasTech(g, p.id, "eminent-domain") &&
    !forcedInvestment(g, "settle") &&
    s.ships[p.id] > 0 &&
    s.ships[p.id] <=
      s.planets.filter(
        (planet) => !planet.owners[p.id] && settlementSpace(g, planet) > 0,
      ).length;
  for (let i = 0; i < amount; i++) {
    const targets = availableSystems(g).map((s) => ({
      ...s,
      ships: s.ships.map(
        (n, id) => n + (id === g.turn ? (ships[s.id] ?? 0) : 0),
      ),
    }));
    // Match the round forecast's intended purchase. Reinforcements arrive after
    // the Tech step and can restore these patrols without using the Investment.
    if (
      hard(g) &&
      allowCredits &&
      !final &&
      p.credits + credits < goal &&
      p.credits + credits + amount - i >= goal &&
      targets.filter((s) => !s.ships[p.id]).length <=
        Math.min(
          hasTech(g, p.id, "assembly-line") ? 4 : 3,
          Math.max(0, p.reserve + goal - 1),
        )
    ) {
      credits++;
      continue;
    }
    const best = ranked(targets, (s) =>
      final
        ? Number(!s.ships[p.id]) * 4 + Number(endgameSettlement(s)) * 4.1
        : fleetValue(g, s),
    )[0];
    if (
      allowCredits &&
      ((final &&
        (!best || (best.ships[p.id] > 0 && !endgameSettlement(best)))) ||
        (p.credits + credits < goal && (!best || fleetValue(g, best) < 1.5)))
    )
      credits++;
    else if (best) ships[best.id] = (ships[best.id] ?? 0) + 1;
    else if (allowCredits) credits++;
  }
  return { credits, ships };
}
const TECH_VALUES: Record<string, number> = {
  "research-lab": 4,
  "population-explosion": 4.2,
  "government-incentives": 3.5,
  "frontier-pioneer": 3.3,
  "rapid-advance": 3.8,
  spice: 4,
  "flexible-economy": 2.8,
  mercenaries: 3,
  arcologies: 2.5,
  "soylent-green": 2.5,
  "rocket-bank": 2.4,
  insurance: 2.6,
  "eminent-domain": 2.4,
  "death-sun": 2.6,
  patrol: 2.3,
  agility: 2.6,
  "strategic-stall": 1.9,
  patents: 2,
  foresight: 1.5,
  "gravity-drive": 1.4,
  filibuster: 2.8,
  genesis: 3.2,
  "planet-nine": 2.8,
};
function techValue(g: Game, id: string): number {
  const left = Math.max(0, g.roundLimit - g.round),
    key = id.slice(5);
  const p = player(g),
    income = sum(g.systems.map((s) => production(g, s))),
    unowned = g.systems.reduce(
      (n, s) =>
        n +
        s.planets.filter(
          (planet) => !planet.owners[p.id] && settlementSpace(g, planet) > 0,
        ).length,
      0,
    );
  let value = 4 + (TECH_VALUES[key] ?? 1.2) * left * 0.5;
  if (key === "population-explosion") value = 4 + left * (income ? 3.1 : 1.4);
  if (key === "rapid-advance") value = 4 + left * 3;
  if (key === "government-incentives") value = 4 + left * 2.3;
  if (key === "frontier-pioneer")
    value = 4 + left * (hasTech(g, p.id, "population-explosion") ? 2.8 : 1.8);
  if (key === "banking") value = 4 + left * 3.1;
  if (key === "research-lab") value = 4 + Math.max(0, left - 0.5) * 2.5;
  if (key === "spice")
    value = 4 + left * (hasTech(g, p.id, "population-explosion") ? 4 : 1.5);
  if (key === "eminent-domain")
    value =
      4 +
      (p.home
        ? system(g, p.home).planets.filter(
            (planet) => !planet.owners[p.id] && settlementSpace(g, planet),
          ).length * 2.8
        : 0);
  if (key === "patents")
    value =
      4 +
      left *
        (p.techs.some((id) =>
          [
            "tech.population-explosion",
            "tech.rapid-advance",
            "tech.research-lab",
          ].includes(id),
        )
          ? 1.8
          : 0.6);
  if (
    key === "gravity-drive" ||
    key === "disruptor" ||
    key === "kessler-syndrome"
  )
    value = 4 + left * 0.45;
  if (key === "death-sun" || key === "soylent-green")
    value = 4 + left * 0.9 + Math.min(4, unowned) * 0.15;
  if (key === "genesis") value = 4 + (featureOptions(g, id).length ? 4 : 0);
  if (key === "spice" && hasTech(g, g.turn, "population-explosion"))
    value += left;
  if (key === "government-incentives" && hasTech(g, g.turn, "frontier-pioneer"))
    value += left * 0.7;
  return hard(g) ? hardTechValue(g, id, value) : value;
}
function purchasableTechs(g: Game) {
  const p = player(g);
  const legal = g.market.filter(
    (id) =>
      id !== "tech.sabotage" &&
      !p.techs.includes(id) &&
      !g.players.some(
        (other) =>
          other.id !== p.id &&
          hasTech(g, other.id, "patents") &&
          other.techs.includes(id),
      ),
  );
  return legal.map((id) => ({
    id,
    cost: purchaseCost(g, id),
    value: techValue(g, id),
  }));
}
function creditGoal(g: Game): number {
  return (
    ranked(purchasableTechs(g), (tech) => tech.value - tech.cost * 0.38)[0]
      ?.cost ?? 3
  );
}
function planningTools(g: Game) {
  // Response simulations change their phase to ACTIONS. The permission to
  // forecast an unknown exit belongs to the real decision, not that simulation.
  const exploredExits = g.phase === "actions";
  const opponents = hard(g) ? createOpponentModel(g) : null;
  const opportunities = purchasableTechs(g);
  const goal =
    ranked(opportunities, (tech) => tech.value - tech.cost * 0.38)[0]?.cost ??
    3;
  const purchases = isFinalRound(g) ? [] : opportunities;
  const economy = Array.from({ length: 41 }, (_, budget) =>
    Math.max(
      0,
      ...purchases.map(
        (tech) =>
          tech.value * 0.65 * Math.min(1, budget / Math.max(1, tech.cost)),
      ),
    ),
  );
  const cache = new WeakMap<Game, Map<string, ActionChoices>>();
  // Search nodes are immutable; interrupted/free-effect forecasts are mutable
  // and deliberately use the uncached choices callback below.
  const rootChoices = (
    forecast: Game,
    target: System,
    action: Action,
    variant = 0,
  ): ActionChoices => {
    let entries = cache.get(forecast);
    if (!entries) cache.set(forecast, (entries = new Map()));
    const key = `${target.id}:${action}:${variant}`;
    let result = entries.get(key);
    if (!result) {
      result =
        action === "attack" &&
        hard(forecast) &&
        variant > 0 &&
        !forcedInvestment(forecast, action)
          ? {
              attack: fundedAttack(
                forecast,
                target,
                rootChoices(forecast, target, action, 0).attack!,
                goal,
                variant,
              ),
            }
          : action === "move" &&
              g.pending?.kind === "move" &&
              target.id === g.pending.system
            ? moveChoices(
                forecast,
                target,
                g.pending.entrySources,
                variant,
                exploredExits,
              )
            : actionChoices(
                forecast,
                target,
                action,
                goal,
                variant,
                exploredExits,
              );
      entries.set(key, result);
    }
    return result;
  };
  const tools = {
    ...(opponents
      ? {
          position: isFinalRound(g) ? closingValue(g) : undefined,
          evaluate: opponents.evaluate,
          quickValue: opponents.quickValue,
          tempo: opponents.tempo,
          consumeTokens: true,
          consumeAnyToken: opponents.consumeAnyToken,
        }
      : {}),
    choices: (forecast: Game, target: System, action: Action, variant = 0) =>
      actionChoices(forecast, target, action, goal, variant, exploredExits),
    rootChoices,
    economy: (forecast: Game) =>
      economy[
        Math.min(
          40,
          forecast.players[g.turn].credits + forecast.players[g.turn].invested,
        )
      ],
    variants: (forecast: Game, target: System, action: Action) => {
      if (forcedInvestment(forecast, action)) return [0];
      if (action === "attack") {
        if (!hard(forecast)) return [0];
        // Cloaking adds its Ship before the real payload is chosen. Retain a
        // funding alternative even when the current stack has no surplus yet.
        if (
          hasTech(forecast, forecast.turn, "cloaking") &&
          forecast.players[forecast.turn].reserve > 0
        )
          return [0, 1, 2, 3];
      }
      const seen = new Set<string>();
      return (action === "attack" ? [0, 1, 2, 3] : [0, 1, 2]).filter(
        (variant) => {
          const key = JSON.stringify(
            rootChoices(forecast, target, action, variant),
          );
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        },
      );
    },
  };
  if (opponents)
    return {
      ...tools,
      finish: publicResponse(
        g,
        tools,
        (position, target, action) =>
          actionChoices(
            {
              ...position,
              config: { ...position.config, harderComputerPlayers: [] },
            },
            target,
            action,
          ),
        opponents.predictions,
      ),
    };
  return tools;
}
function eventValue(g: Game, id: string): number {
  const p = player(g),
    key = id.slice(6),
    own = scoreGame(g)[p.id].total;
  if (hard(g) && key === "migration") return hardMigration(g)?.gain ?? 0;
  if (key === "vorsprung")
    return Math.max(0, ...eventTechOptions(g).map((id) => techValue(g, id)));
  if (key === "capital-injection") return Math.min(10, p.reserve) * 0.5;
  if (key === "consolidation")
    return Math.max(0, ...g.systems.map((s) => actionValue(g, s, "settle")));
  if (key === "all-your-base")
    return Math.max(0, ...g.systems.map((s) => actionValue(g, s, "move")));
  if (key === "communist-decree" || key === "turtling")
    return 3 - p.credits * 0.4;
  if (key === "ragnarok")
    return own >=
      Math.max(
        ...scoreGame(g)
          .filter((s) => s.player !== p.id)
          .map((s) => s.total),
      )
      ? 3
      : -3;
  if (key === "spacetime-rip" || key === "stealth-invasion") return 3;
  if (key === "economic-boom") return p.reserve >= 4 ? 2 : 0;
  if (key === "hive-mind" || key === "el-mayarah")
    return (
      g.systems.reduce(
        (n, s) =>
          n +
          s.planets.filter(
            (planet) =>
              planet.owners[p.id] &&
              planet.owners.some((v, id) => id !== p.id && v > 0),
          ).length,
        0,
      ) * 1.3
    );
  if (key === "luddite-decree") return -p.techs.length * 0.4;
  if (key === "famine")
    return (
      -sum(system(g, p.home!).planets.map((planet) => planet.owners[p.id])) *
      0.4
    );
  return 1;
}

function featureCommand(g: Game, tech: string): Command {
  const options = featureOptions(g, tech);
  const value = (option: (typeof options)[number]) => {
    if (hard(g)) {
      const result =
        (enhanced(g) ? territoryFeatureValue(g, tech, option) : null) ??
        hardFeatureValue(g, tech, option);
      if (result !== null) return result;
    }
    const s = system(g, option.system),
      p = s.planets.find((p) => p.id === option.planet);
    if (tech === "tech.planet-killer")
      return p
        ? sum(p.owners.map((n, id) => (id === g.turn ? -n * 4 : n * 2)))
        : 0;
    if (tech === "tech.disruptor")
      return (
        sum(s.ships.map((n, id) => (id === g.turn ? -n : n))) -
        s.ships[g.turn] * 2
      );
    if (p) return planetValue(g, p);
    return fleetValue(g, s) + (s.planets.some((p) => p.owners[g.turn]) ? 2 : 0);
  };
  const best = ranked(options, value)[0];
  if (g.pending?.kind === "rapid")
    return best
      ? { type: "rapid", planet: best.planet }
      : { type: "rapid", skip: true };
  if (
    !best ||
    (g.pending?.kind === "feature" && g.pending.optional && value(best) < 0)
  )
    return { type: "feature", skip: true };
  return { type: "feature", ...best };
}
function eventCommand(g: Game, id: string): Command {
  const p = player(g),
    key = id.slice(6);
  if (key === "politics") {
    const worst = ranked(
      ACTION_ORDER,
      (action) => -Math.max(...g.systems.map((s) => actionValue(g, s, action))),
    )[0];
    return { type: "eventChoice", action: worst };
  }
  if (key === "famine") {
    const home = system(g, p.home!),
      ships: Record<string, number> = {};
    let left = Math.ceil(
      sum(home.planets.map((planet) => planet.owners[p.id])) / 2,
    );
    for (const planet of ranked(
      home.planets,
      (planet) => planet.owners[p.id],
    )) {
      const n = Math.min(left, planet.owners[p.id]);
      if (n) {
        ships[planet.id] = n;
        left -= n;
      }
    }
    return { type: "eventChoice", ships };
  }
  if (key === "vorsprung") {
    const tech = ranked(eventTechOptions(g), (id) => techValue(g, id))[0];
    return { type: "eventChoice", ...(tech ? { tech } : { skip: true }) };
  }
  if (key === "prophecy") {
    const seen = new Set<string>();
    const planets = ranked(prophecyOptions(g), (o) =>
      fleetValue(g, system(g, o.system)),
    )
      .filter((o) => {
        if (seen.has(o.system)) return false;
        seen.add(o.system);
        return true;
      })
      .slice(0, Math.min(3, g.exploreBag.length))
      .map((o) => o.planet);
    return { type: "eventChoice", planets };
  }
  if (key === "migration") {
    const count = g.revision < (g.migrationRulesFrom ?? 0) ? 1 : 2;
    if (hard(g)) {
      const result = hardMigration(g);
      if (result)
        return {
          type: "eventChoice",
          ...(count === 1
            ? { system: result.systems[0] }
            : { systems: result.systems }),
          settlements: result.settlements,
        };
    }
    const targets = ranked(
      g.systems.filter((s) => s.revealed),
      (s) =>
        sum(s.planets.map((planet) => planet.owners[p.id])) + expansion(g, s),
    ).slice(0, count);
    if (targets.length < count) return { type: "eventChoice", skip: true };
    const planets = targets.flatMap((s) => s.planets),
      placements = Object.fromEntries(
        planets.map((p) => [p.id, p.owners.slice()]),
      );
    for (const destination of planets) {
      if (
        destination.blocked ||
        placements[destination.id][p.id] ||
        sum(placements[destination.id]) >= destination.capacity
      )
        continue;
      const from = planets.find((planet) => placements[planet.id][p.id] > 1);
      if (!from) break;
      placements[from.id][p.id]--;
      placements[destination.id][p.id]++;
    }
    return {
      type: "eventChoice",
      ...(count === 1
        ? { system: targets[0].id }
        : { systems: targets.map((s) => s.id) }),
      settlements: placements,
    };
  }
  if (key === "alliance")
    return {
      type: "eventChoice",
      player: ranked(
        g.players.filter((other) => other.id !== p.id),
        (other) =>
          sum(
            g.systems.map(
              (s) =>
                s.ships[other.id] *
                (s.ships[p.id] ||
                s.planets.some((planet) => planet.owners[p.id])
                  ? 1
                  : 0),
            ),
          ),
      )[0].id,
    };
  if (key === "galactic-summit") {
    const target = ranked(
      g.systems.filter((s) => !s.planets.some((planet) => planet.home)),
      (s) => expansion(g, s),
    )[0];
    return {
      type: "eventChoice",
      ...(target ? { system: target.id } : { skip: true }),
    };
  }
  if (key === "all-your-base" || key === "consolidation") {
    const best = bestAction(g, g.systems, [
      key === "consolidation" ? "settle" : "move",
    ]);
    return best && best.value > 0
      ? { type: "eventChoice", system: best.s.id }
      : { type: "eventChoice", skip: true };
  }
  if (key === "stealth-invasion" || key === "turtling") {
    const target =
      key === "turtling"
        ? system(g, p.home!)
        : ranked(
            g.systems.filter((s) => s.revealed),
            (s) => fleetValue(g, s),
          )[0];
    return {
      type: "eventChoice",
      ships: target ? { [target.id]: Math.min(3, p.reserve) } : {},
    };
  }
  if (key === "capital-injection")
    return { type: "eventChoice", amount: Math.min(10, p.reserve) };
  // Hive Mind and Multicultural Tension have no target choice.
  return { type: "eventChoice" };
}

/** Deterministic heuristic strategy. Does not execute commands or inspect engine secrets. */
export function chooseComputerCommand(observation: Game): Command {
  const g = observation,
    p = player(g),
    pending = g.pending,
    sim = g.simultaneous;
  if (sim?.stage === "choose") {
    const prediction = searchRound(
      g,
      planningTools(g),
      false,
      eligibleTokens(g).map((s) => s.id),
    );
    const best = prediction
      ? {
          s: system(g, prediction.first.system),
          action: prediction.first.action,
        }
      : bestAction(g, eligibleTokens(g));
    return { type: "simSelect", system: best.s.id, slot: best.action };
  }
  if (sim?.stage === "review") return { type: "simReady", dependency: false };
  if (sim?.stage === "resolve" && sim.frames[p.id]?.chooseAction) {
    const choice = sim.choices[p.id],
      best = bestAction(g, [system(g, choice.system)], [...ACTION_ORDER]);
    return { type: "simAction", action: best.action };
  }
  if (pending?.kind === "bid") {
    const values = g.revealedEvents.map((id) => eventValue(g, id)),
      value = Math.max(...values),
      contrast = value - Math.min(...values),
      order = activePlayerIds(g).sort(
        (a, b) =>
          ((a - g.first + g.players.length) % g.players.length) -
          ((b - g.first + g.players.length) % g.players.length),
      ),
      earliest = order[0] === p.id,
      rivalBudget = Math.max(
        0,
        ...g.players
          .filter((other) => other.id !== p.id && !other.forfeited)
          .map((other) => other.credits),
      );
    return {
      type: "bid",
      amount: Math.max(
        0,
        Math.min(
          p.credits,
          rivalBudget + Number(!earliest),
          Math.ceil(p.credits * 0.55),
          Math.floor(Math.max(0, value) * 0.42 + contrast * 0.3),
          6,
        ),
      ),
    };
  }
  if (pending?.kind === "eventSelect")
    return {
      type: "selectEvent",
      event: ranked(g.revealedEvents, (id) => eventValue(g, id))[0],
    };
  if (pending?.kind === "eventChoice") {
    if (
      pending.event === "event.vorsprung" &&
      !p.reserve &&
      p.credits &&
      hasTech(g, p.id, "flexible-economy")
    )
      return { type: "returnCredits", count: 1 };
    return eventCommand(g, pending.event);
  }
  if (pending?.kind === "ack") return { type: "acknowledge" };
  if (pending?.kind === "reserve") {
    const deficit = pending.remaining - p.reserve;
    if (
      deficit > 0 &&
      p.credits &&
      hasTech(g, p.id, "flexible-economy") &&
      pending.effect.kind !== "credits"
    )
      return { type: "returnCredits", count: Math.min(p.credits, deficit) };
    return {
      type: "completeReserve",
      ...(pending.effect.kind === "reinforce"
        ? {
            ships: allocation(g, Math.min(p.reserve, pending.remaining), false)
              .ships,
          }
        : {}),
    };
  }
  if (pending?.kind === "filibuster") {
    const options = g.systems.flatMap((s) =>
      s.tokens.flatMap((owner, index) =>
        owner === p.id ? [{ s, index }] : [],
      ),
    );
    const best = ranked(
      options,
      ({ s, index }) =>
        (s.tokens.length - index - 1) * 2 + bestAction(g, [s])?.value,
    )[0];
    return best && best.index < best.s.tokens.length - 1
      ? { type: "filibuster", system: best.s.id, index: best.index }
      : { type: "filibuster", skip: true };
  }
  if (pending?.kind === "scrambler") {
    const best = ranked(
      g.systems.filter(
        (s) =>
          s.tokens.length && s.tokens[0] === p.id && s.tokens.at(-1) !== p.id,
      ),
      (s) => s.tokens.length,
    )[0];
    return best
      ? { type: "scramble", system: best.id }
      : { type: "scramble", skip: true };
  }
  if (pending?.kind === "insurance") {
    const target = ranked(availableSystems(g), (s) => fleetValue(g, s))[0];
    return {
      type: "insurance",
      ...(target && fleetValue(g, target) > 1.5 ? { system: target.id } : {}),
    };
  }
  if (pending?.kind === "eminent") return { type: "eminent", use: true };
  if (pending?.kind === "afterOrder")
    return { type: "orderAfter", tech: "mercenaries" };
  if (pending?.kind === "mercenaries")
    return {
      type: "mercenaries",
      count: Math.min(
        3,
        p.credits,
        Math.max(
          0,
          Math.ceil(expansion(g, system(g, pending.system))) +
            1 -
            system(g, pending.system).ships[p.id],
        ),
      ),
    };
  if (pending?.kind === "rapid") return featureCommand(g, "tech.rapid-advance");
  if (pending?.kind === "feature" || pending?.kind === "genesis")
    return featureCommand(
      g,
      pending.kind === "genesis" ? "tech.genesis" : pending.tech,
    );
  if (pending?.kind === "orient") {
    const target = system(g, pending.system);
    const options = pending.rotations.map((rotation) => {
      const oriented = { ...target, rotation };
      const value =
        sum(
          g.systems
            .filter((s) => canMove(g, p.id, oriented, s))
            .map((s) => expansion(g, s)),
        ) +
        sum(
          g.systems
            .filter((s) => s.ships[p.id] && canMove(g, p.id, s, oriented))
            .map((s) => s.ships[p.id]),
        );
      return { rotation, value };
    });
    const baseline = ranked(options, (option) => option.value)[0];
    const rotation = enhanced(g)
      ? ranked(
          options.filter((option) =>
            orientationPreservesRoutes(
              g,
              target,
              option.rotation,
              baseline.rotation,
            ),
          ),
          // Preserve meaningful preferences. Deny visible entry threats only
          // when doing so keeps every route available to the previous choice.
          (option) =>
            option.value +
            orientationValue(g, target, option.rotation) * 0.000001,
        )[0].rotation
      : baseline.rotation;
    return { type: "orient", rotation };
  }
  if (pending?.kind === "move") {
    const prediction =
      g.phase === "actions" &&
      enhanced(g) &&
      relayFleetDemand(g, system(g, pending.system)) !== null
        ? searchRound(g, planningTools(g), false, undefined, {
            system: pending.system,
            action: "move",
            bodyOnly: true,
            source: g.context?.source?.slice(5),
          })
        : null;
    const choices = moveChoices(
      g,
      system(g, pending.system),
      pending.entrySources,
      prediction?.first.variant,
    );
    return { type: "move", sources: choices.sources! };
  }
  if (pending?.kind === "settle") {
    const choices = settleChoices(g, system(g, pending.system));
    return {
      type: "settleBatch",
      settlements: choices.settlements!,
      replacements: choices.replacements,
    };
  }
  if (pending?.kind === "redistribute") {
    const s = system(g, pending.system),
      queue = g.context?.settlementQueue ?? [],
      settlements: Record<string, number> = {};
    let left = pending.amount;
    for (const planet of ranked(s.planets, (p) => planetValue(g, p))) {
      const reserved = sum(
        queue
          .filter((q) => q.planet === planet.id && !q.replace)
          .map((q) => q.count),
      );
      const n = Math.min(
        left,
        Math.max(0, settlementSpace(g, planet) - reserved),
      );
      if (n) {
        settlements[planet.id] = n;
        left -= n;
      }
    }
    return { type: "redistribute", ships: left, settlements };
  }
  if (pending?.kind === "explore") {
    const rivals = ranked(
      g.players.filter((other) => other.id !== p.id),
      (other) => -scoreGame(g)[other.id].total,
    );
    return { type: "explore", recipient: rivals[0].id };
  }
  if (pending?.kind === "action") {
    const prediction = searchRound(g, planningTools(g), false, undefined, {
      system: pending.system,
      action: pending.action,
      bodyOnly: true,
      source: g.context?.source?.slice(5),
    });
    return {
      type: "act",
      bank: true,
      ...actionChoices(
        g,
        system(g, pending.system),
        pending.action,
        undefined,
        prediction?.first.variant,
      ),
    };
  }
  if (g.phase === "homes") {
    const options = g.systems.filter(
      (s) =>
        s.planets.some((planet) => planet.home) &&
        !g.players.some((p) => p.home === s.id),
    );
    const best = ranked(options, (s) =>
      hard(g) && g.roundLimit > 5
        ? openingHomeValue(g, s)
        : expansion(g, s) +
          sum(
            g.systems
              .filter((to) => canMove(g, p.id, s, to))
              .map((to) => expansion(g, to)),
          ),
    )[0];
    return { type: "home", system: best.id };
  }
  if (g.phase === "plan") {
    if (
      hasTech(g, p.id, "strategic-stall") &&
      p.stalledRound !== g.round &&
      g.players.some(
        (other) =>
          other.id !== p.id && !other.forfeited && other.unplaced >= p.unplaced,
      )
    )
      return { type: "planPass" };
    const plan = searchRound(g, planningTools(g), true);
    if (plan) return { type: "plan", system: plan.placement };
    const options = g.systems.filter((s) => canPlan(g, s));
    const best = ranked(options, (s) => {
      const present = s.tokens.filter((id) => id === p.id).length;
      const values = ranked(ACTION_ORDER, (action) =>
        opportunityValue(g, s, action),
      ).map((action) => opportunityValue(g, s, action));
      // A future MOVE can make a later SETTLE in this system valuable.
      if (
        values[0] > 1 &&
        !s.ships[p.id] &&
        (!s.revealed || expansion(g, s) > 1)
      )
        values[1] = Math.max(values[1], 2.8);
      return (values[present] ?? -2) - present * 0.25 - s.tokens.length * 0.03;
    })[0];
    return { type: "plan", system: best.id };
  }
  if (g.phase === "actions") {
    const reserved = sim?.stage === "resolve" ? sim.choices[p.id] : null;
    const prediction = searchRound(
      g,
      planningTools(g),
      false,
      eligibleTokens(g).map((s) => s.id),
      reserved
        ? { system: reserved.system, action: reserved.action }
        : undefined,
    );
    const best = reserved
      ? {
          s: system(g, reserved.system),
          action: reserved.action,
          value: actionValue(g, system(g, reserved.system), reserved.action),
        }
      : prediction
        ? {
            s: system(g, prediction.first.system),
            action: prediction.first.action,
            value: 1,
          }
        : bestAction(g, eligibleTokens(g));
    const choices = actionChoices(
      g,
      best.s,
      best.action,
      undefined,
      prediction?.first.variant,
    );
    const invest =
      choices.invest ||
      (prediction
        ? prediction.first.invest
        : best.value <
          positionValue(
            forecastAction(
              g,
              { system: best.s.id, action: best.action, invest: true },
              planningTools(g),
            ),
          ) -
            positionValue(g));
    return {
      type: "resolve",
      system: best.s.id,
      action: best.action,
      ...(reserved ? { slot: reserved.slot } : {}),
      bank: true,
      ...choices,
      ...(invest ? { invest: true } : {}),
    };
  }
  if (g.phase === "investments" || g.phase === "reinforce")
    return {
      type: "allocate",
      ...allocation(
        g,
        g.phase === "investments" ? p.invested : reinforceCount(g),
        g.phase === "investments",
      ),
    };
  if (g.phase === "tech") {
    const options: { command: Command; value: number }[] = [];
    for (const id of g.market) {
      if (id === "tech.sabotage") {
        for (const target of sabotageTargets(g)) {
          const value = Number(CARD_MAP[target.tech].cost);
          if (!purchaseReason(g, id, p.id, false, value, target))
            options.push({
              command: { type: "buy", tech: id, value, target },
              value: hard(g)
                ? sabotageValue(
                    g,
                    target,
                    techValue({ ...g, turn: target.player }, target.tech),
                  )
                : 4 + techValue(g, target.tech) * 0.35 - value * 0.5,
            });
        }
      } else if (!purchaseReason(g, id))
        options.push({
          command: { type: "buy", tech: id },
          value: techValue(g, id) - purchaseCost(g, id) * 0.32,
        });
    }
    const best = ranked(options, (o) => o.value)[0];
    if (
      !isFinalRound(g) &&
      best &&
      (!hard(g) || (g.roundLimit - g.round >= 2 && p.reserve > 0))
    ) {
      const saving = g.market.filter(
        (id) =>
          id !== "tech.sabotage" &&
          !p.techs.includes(id) &&
          purchaseCost(g, id) > p.credits &&
          purchaseCost(g, id) <=
            p.credits +
              (hard(g)
                ? Math.min(
                    p.reserve,
                    Math.max(3, sum(g.systems.map((s) => production(g, s)))),
                  )
                : Math.max(3, sum(g.systems.map((s) => production(g, s))))) &&
          !g.players.some(
            (other) =>
              other.id !== p.id &&
              hasTech(g, other.id, "patents") &&
              other.techs.includes(id),
          ),
      );
      if (
        saving.some(
          (id) =>
            techValue(hard(g) ? { ...g, round: g.round + 1 } : g, id) -
              purchaseCost(g, id) * 0.32 >
            best.value + (hard(g) ? 4 : 3),
        )
      )
        return { type: "buy", tech: null };
    }
    return best?.command ?? { type: "buy", tech: null };
  }
  if (g.phase === "event") return { type: "continueEvent" };
  if (g.phase === "pass") return { type: "nextRound" };
  throw Error(`No computer decision for ${g.phase}.`);
}

export function computerMove(g: Game, owner = computerDecisionOwner(g)) {
  if (owner === null) return null;
  return {
    owner,
    command: chooseComputerCommand(computerObservation(g, owner)),
  };
}
