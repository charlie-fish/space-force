import type { Action, Game, System } from "./types.js";
import { GAME_CONTENT, EXPANSION_CONTENT, ELEVENTH_EXPANSION_CONTENT } from "./version.js";

/** Earlier game records keep their original Event choices and exact replay. */
export const revisedEventChoices = (g: Game) =>
  g.content === GAME_CONTENT || g.content === EXPANSION_CONTENT || g.content === ELEVENTH_EXPANSION_CONTENT;

export const extendedElephantEvents = (g: Game) => g.content === EXPANSION_CONTENT;
export function elephantEventAllowed(g: Game, event: string) {
  return !["event.ragnarok", "event.prophecy", "event.technological-singularity"].includes(event) &&
    (extendedElephantEvents(g) || !["event.cyber-attack", "event.galactic-summit"].includes(event));
}
export function cyberAttackFor(g: Game, owner = g.turn) {
  return extendedElephantEvents(g) ? eventApplies(g, "cyber-attack", owner) : eventIs(g, "cyber-attack");
}
export function canResolveTopToken(g: Game, owner: number, top: number) {
  return top === owner || (cyberAttackFor(g, owner) &&
    (!extendedElephantEvents(g) || !g.activeEvent?.ignore?.includes(top)));
}

export function multiculturalTargets(g: Game, owner = g.turn) {
  const opponents = revisedEventChoices(g)
    ? g.players.filter((p) => p.id !== owner)
    : [g.players[(owner + 1) % g.players.length]];
  return opponents.flatMap((p) => {
    const home = g.systems.find((s) => s.id === p.home);
    return home ? home.planets.filter((q) => q.home).map((q) => ({ system: home.id, planet: q.id })) : [];
  });
}

export function elephantEventModes(g: Game, owner = g.turn): ("normal" | "apply" | "ignore")[] {
  return revisedEventChoices(g) && g.activeEvent?.owner === owner
    ? ["normal", "ignore"]
    : ["normal", "apply", "ignore"];
}

// Fixed, disjoint pools. Deck order still uses the game's seeded shuffle.
export const EVENT_BATCHES = {
  "batch-1": {
    label: "Batch 1 · Economy & rules",
    cards: [
      "communist-decree",
      "economic-boom",
      "luddite-decree",
      "vorsprung",
      "turtling",
      "recession",
      "capital-injection",
      "technological-singularity",
      "el-mayarah",
      "earth-first",
    ],
  },
  "batch-2": {
    label: "Batch 2 · Actions & conflict",
    cards: [
      "cyber-attack",
      "ceasefire",
      "ammo-shortage",
      "black-cloud",
      "alliance",
      "flexibility",
      "all-your-base",
      "consolidation",
      "spacetime-rip",
      "hive-mind",
    ],
  },
  "batch-3": {
    label: "Batch 3 · Board & planning",
    cards: [
      "ragnarok",
      "stealth-invasion",
      "scrambler",
      "multicultural-tension",
      "politics",
      "gravitational-lensing",
      "migration",
      "famine",
      "galactic-summit",
      "prophecy",
    ],
  },
} as const;

export const ONE_OFF_EVENTS = [
  "all-your-base",
  "capital-injection",
  "communist-decree",
  "consolidation",
  "famine",
  "galactic-summit",
  "hive-mind",
  "migration",
  "multicultural-tension",
  "politics",
  "prophecy",
  "ragnarok",
  "stealth-invasion",
  "technological-singularity",
  "turtling",
  "vorsprung",
].map((id) => `event.${id}`);

export const eventIs = (g: Game, event: string, owner?: number): boolean =>
  g.config.events === "full" &&
  g.activeEvent?.id === `event.${event}` &&
  (owner === undefined ||
    ((g.activeEvent.owner === owner ||
      g.activeEvent.apply?.includes(owner) === true) &&
      !g.activeEvent.ignore?.includes(owner)));
export const eventApplies = (g: Game, event: string, player: number) =>
  eventIs(g, event) && !g.activeEvent?.ignore?.includes(player);

export function forcedInvestment(g: Game, action: Action) {
  return (
    (action === "attack" && eventApplies(g, "ceasefire", g.turn)) ||
    (action === "produce" && eventApplies(g, "recession", g.turn))
  );
}
export const investmentAmount = (g: Game) =>
  eventApplies(g, "economic-boom", g.turn) ? 2 : 1;
export const shipDamage = (g: Game, deathSun = false) =>
  (eventApplies(g, "ammo-shortage", g.turn) ? 1 : 2) + (deathSun ? 1 : 0);
export function earthFirstOverridesDisruptor(
  g: Game,
  owner: number,
  systemId: string,
) {
  return (
    eventIs(g, "earth-first") &&
    g.players.some(
      (p) =>
        p.id !== owner &&
        p.home === systemId &&
        eventApplies(g, "earth-first", p.id),
    )
  );
}
export function attackTargetAllowed(
  g: Game,
  attacker: number,
  target: number,
  kind: "ships" | "settlements",
) {
  return (
    attacker !== target &&
    !(kind === "ships" && eventApplies(g, "black-cloud", attacker)) &&
    !(
      eventIs(g, "alliance") &&
      !g.activeEvent!.ignore?.includes(target) &&
      !g.activeEvent!.ignore?.includes(attacker) &&
      (g.activeEvent!.allies?.[target] === attacker ||
        (g.activeEvent!.ally === attacker && g.activeEvent!.owner === target))
    )
  );
}
export function planReason(g: Game, s: System, id = g.turn): string | null {
  if (
    eventApplies(g, "earth-first", id) &&
    !g.systems.some((s) => s.tokens.includes(id))
  ) {
    // Earth First requires this home placement and overrides an opposing Disruptor.
    if (s.id !== g.players[id].home)
      return "Earth First: your first action token this PLAN phase must go in your home system.";
    return null;
  }
  if (
    g.disruptions.some(
      (d) =>
        !eventApplies(g, "luddite-decree", d.owner) &&
        d.round === g.round &&
        d.system === s.id &&
        d.owner !== id &&
        !earthFirstOverridesDisruptor(g, d.owner, s.id),
    )
  )
    return "Disruptor blocks your placement here this round.";
  return null;
}
