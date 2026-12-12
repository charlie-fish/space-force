import {
  canMove,
  blackHoles,
  eventIs,
  forcedInvestment,
  hasTech,
  production,
  scoreGame,
  settlementSpace,
} from "./engine.js";
import type { Game, System } from "./types.js";

/** Frozen before validation; experiment variants are generated outside the app. */
export const TERRITORY_WEIGHTS = {
  belts: 0.35,
  contest: 2.5,
  beliefs: 1,
};

const mobilityCache = new WeakMap<Game, number[]>();

/** Worst-case edges: only a public movement bypass can guarantee an unknown exit. */
export function guaranteedExit(g: Game, from: System, to: System): boolean {
  return canMove(
    g,
    g.turn,
    {
      ...from,
      revealed: true,
      template: "system.asimov",
      rotation: 0,
      extraWarp: false,
      extraEdges: [0, 1, 2, 3, 4, 5],
    },
    to,
  );
}

/** Ships for a visible, reachable follow-up SETTLE, plus both patrols. */
export function relayFleetDemand(g: Game, target: System): number | null {
  const own = g.turn,
    p = g.players[own];
  if (
    !TERRITORY_WEIGHTS.beliefs ||
    !hasTech(g, own, "government-incentives") ||
    p.used.includes("settle") ||
    eventIs(g, "cyber-attack")
  )
    return null;
  const colonies = (s: System) =>
    s.planets.filter(
      (planet) => !planet.owners[own] && settlementSpace(g, planet, own) > 0,
    ).length;
  const current = target.revealed ? colonies(target) : 4;
  const demands = g.systems
    .filter(
      (s) =>
        s.id !== target.id &&
        s.revealed &&
        s.tokens.at(-1) === own &&
        colonies(s) > current &&
        (target.revealed
          ? canMove(g, own, target, s)
          : guaranteedExit(g, target, s)),
    )
    .map((s) => colonies(s) + 2 + blackHoles(s));
  if (!demands.length) return null;
  return Math.max(
    0,
    Math.max(...demands) +
      Number(hasTech(g, own, "rapid-advance")) +
      (target.revealed ? blackHoles(target) : 0) -
      target.ships[own],
  );
}

function mobility(g: Game): number[] {
  const cached = mobilityCache.get(g);
  if (cached) return cached;
  const n = g.systems.length;
  const graphs = new Map<string, number[][]>();
  const left = Math.max(0, g.roundLimit - g.round);
  const values = g.players.map((p) => {
    if (p.forfeited) return 0;
    const acting = g.phase === "actions" || g.phase === "plan";
    const currentMove =
      acting &&
      (!p.used.includes("move") ||
        (hasTech(g, p.id, "government-incentives") &&
          !p.used.includes("settle")) ||
        (g.turn === p.id &&
          (g.pending?.kind === "orient" || g.pending?.kind === "move")));
    if (!left && !currentMove) return 0;
    const profile = `${Number(hasTech(g, p.id, "agility"))}:${Number(eventIs(g, "spacetime-rip", p.id))}`;
    let graph = graphs.get(profile);
    if (!graph) {
      graph = g.systems.map((from) =>
        g.systems.flatMap((to, index) =>
          canMove(g, p.id, from, to) ? [index] : [],
        ),
      );
      graphs.set(profile, graph);
    }
    const goals = g.systems.map((s) => {
      if (!s.revealed) return 1.7;
      const space = s.planets.filter(
        (planet) =>
          !planet.owners[p.id] && settlementSpace(g, planet, p.id) > 0,
      ).length;
      const rivals = s.planets.filter(
        (planet) => !planet.owners[p.id] && planet.owners.some((q) => q > 0),
      ).length;
      return (
        Math.min(4, space) * 0.45 +
        Number(!s.ships[p.id]) * 0.4 +
        Math.min(2, rivals) * 0.15
      );
    });
    let value = 0;
    for (let origin = 0; origin < n; origin++) {
      const from = g.systems[origin];
      if (!from.revealed) continue;
      const supply =
        left && p.reserve > 0
          ? Math.min(2, production(g, from, p.id)) * 0.25
          : 0;
      const force = Math.min(
        3,
        from.ships[p.id] * 0.5 +
          Math.max(0, from.ships[p.id] - 1) * 0.3 +
          supply,
      );
      if (!force) continue;
      const distance = Array(n).fill(-1) as number[];
      distance[origin] = 0;
      const queue = [origin];
      for (let at = 0; at < queue.length; at++) {
        const here = queue[at];
        if (distance[here] >= 3) continue;
        for (const to of graph[here])
          if (distance[to] < 0) {
            distance[to] = distance[here] + 1;
            queue.push(to);
          }
      }
      const options = goals
        .map((goal, index) =>
          distance[index] > 0
            ? goal /
              (distance[index] === 1 ? 1 : distance[index] === 2 ? 2.5 : 5)
            : 0,
        )
        .sort((a, b) => b - a);
      value +=
        force *
        ((options[0] ?? 0) +
          (options[1] ?? 0) * 0.5 +
          (options[2] ?? 0) * 0.25);
    }
    return value * (currentMove ? 1 : 0.55) * (left ? 1 : 0.6);
  });
  mobilityCache.set(g, values);
  return values;
}

/** Actual legal routes account for belts, warps, Agility and public Events. */
export function mobilityChange(before: Game, after: Game): number {
  const a = mobility(before),
    b = mobility(after),
    own = before.turn;
  const scores = scoreGame(before);
  const leader = Math.max(
    0,
    ...scores
      .filter((s) => s.player !== own && !before.players[s.player].forfeited)
      .map((s) => s.total),
  );
  let value = (b[own] - a[own]) * 1.15;
  for (const p of before.players)
    if (p.id !== own && !p.forfeited) {
      const weight =
        before.players.length === 2
          ? 1
          : 0.15 + 0.85 * Math.exp((scores[p.id].total - leader) / 3);
      value += (a[p.id] - b[p.id]) * weight * 0.65;
    }
  return Math.max(-8, Math.min(8, value));
}

export function beltValue(
  g: Game,
  option: { system: string; edge?: number },
): number {
  const next = {
    ...g,
    systems: g.systems.map((s) =>
      s.id === option.system
        ? { ...s, extraEdges: [...s.extraEdges, option.edge!] }
        : s,
    ),
  };
  let value = mobilityChange(g, next);
  if (
    g.round < g.roundLimit &&
    (eventIs(g, "gravitational-lensing") ||
      eventIs(g, "spacetime-rip", g.activeEvent?.owner))
  ) {
    // Expiry is public. Do not look at the next Event or assume its effect.
    value +=
      mobilityChange(
        { ...g, activeEvent: null },
        { ...next, activeEvent: null },
      ) * 0.35;
  }
  return value * TERRITORY_WEIGHTS.belts;
}

export function territoryFeatureValue(
  g: Game,
  tech: string,
  option: { system: string; edge?: number },
): number | null {
  return TERRITORY_WEIGHTS.belts && tech === "tech.kessler-syndrome"
    ? beltValue(g, option)
    : null;
}

export function orientationValue(
  g: Game,
  target: System,
  rotation: number,
): number {
  if (!TERRITORY_WEIGHTS.contest) return 0;
  const next = {
    ...g,
    systems: g.systems.map((s) =>
      s.id === target.id ? { ...s, rotation } : s,
    ),
  };
  return (
    (entryPressure(g, target.id) - entryPressure(next, target.id)) *
    (TERRITORY_WEIGHTS.contest ?? 0)
  );
}

/** Do not trade away the previous choice's own entry/exit routes to deny a rival. */
export function orientationPreservesRoutes(
  g: Game,
  target: System,
  rotation: number,
  reference: number,
): boolean {
  const before = { ...target, rotation: reference },
    after = { ...target, rotation };
  const views = [g];
  if (
    g.round < g.roundLimit &&
    (eventIs(g, "gravitational-lensing") ||
      eventIs(g, "spacetime-rip", g.activeEvent?.owner))
  )
    views.push({ ...g, activeEvent: null });
  return views.every((view) =>
    view.systems.every(
      (s) =>
        (!canMove(view, g.turn, before, s) ||
          canMove(view, g.turn, after, s)) &&
        (!canMove(view, g.turn, s, before) || canMove(view, g.turn, s, after)),
    ),
  );
}

/** Only public tokens, unused actions, fleets and revealed geometry inform the race. */
function entryPressure(g: Game, targetId: string): number {
  const target = g.systems.find((s) => s.id === targetId)!;
  const scores = scoreGame(g),
    own = g.turn;
  const leader = Math.max(
    0,
    ...scores
      .filter((s) => s.player !== own && !g.players[s.player].forfeited)
      .map((s) => s.total),
  );
  let pressure = 0;
  for (const p of g.players) {
    if (
      p.id === own ||
      p.forfeited ||
      forcedInvestment({ ...g, turn: p.id }, "move")
    )
      continue;
    const move =
      !p.used.includes("move") ||
      (hasTech(g, p.id, "government-incentives") &&
        (!p.used.includes("settle") ||
          (hasTech(g, p.id, "population-explosion") &&
            !p.used.includes("produce"))));
    if (!move) continue;
    const token = eventIs(g, "cyber-attack")
      ? target.tokens.length > 0
      : target.tokens.includes(p.id);
    if (!token) continue;
    const incoming = Math.max(
      0,
      g.systems.reduce(
        (n, from) =>
          n +
          (canMove(g, p.id, from, target)
            ? Math.max(0, from.ships[p.id] - 1)
            : 0),
        0,
      ) - blackHoles(target),
    );
    if (!incoming) continue;
    const space = target.planets.filter(
      (planet) => !planet.owners[p.id] && settlementSpace(g, planet, p.id) > 0,
    ).length;
    const converts =
      !p.used.includes("settle") ||
      (hasTech(g, p.id, "population-explosion") && !p.used.includes("produce"));
    const claims = converts
      ? Math.min(space, Math.max(0, incoming - 1)) * 0.55
      : Number(hasTech(g, p.id, "rapid-advance") && space > 0) * 0.7;
    const weight =
      g.players.length === 2
        ? 1
        : 0.15 + 0.85 * Math.exp((scores[p.id].total - leader) / 3);
    pressure +=
      (Number(!target.ships[p.id]) + claims) *
      weight *
      (target.tokens.at(-1) === p.id ? 1 : 0.65);
  }
  return Math.min(8, pressure);
}
