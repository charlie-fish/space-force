import { traceRockets } from "./rocket-trace.js";
import { cardTitle } from "./card-labels.js";
import { chooseSparkly, reconcileSparkly, rocketZones } from "./sparkly.js";
import {
  EVENT_BATCHES,
  eventApplies,
  earthFirstOverridesDisruptor,
  eventIs,
  planReason,
  forcedInvestment,
  investmentAmount,
  shipDamage,
  attackTargetAllowed,
  multiculturalTargets,
  revisedEventChoices,
  extendedElephantEvents,
  canResolveTopToken,
} from "./events.js";
export {
  eventIs,
  planReason,
  forcedInvestment,
  investmentAmount,
  shipDamage,
  attackTargetAllowed,
} from "./events.js";
import {
  ART,
  CARD_MAP,
  DIRECTIONS,
  LAYOUTS,
  CARDS,
  IMPLEMENTED_TECHS,
  TECH_PRESETS,
  CHAIN_TECHS,
} from "./content.js";
import type {
  Action,
  AttackPayload,
  Command,
  Game,
  Planet,
  Player,
  Score,
  System,
  Explore,
  Continuation,
  SettlementResume,
  ActionChoices,
  GameConfig,
  Replacements,
  SettlementPlacement,
  MovePayload,
  ReserveEffect,
  EventChoices,
} from "./types.js";
import {
  findOpenSpace,
  blackHolePositions,
  warpPosition,
  WARP_WIDTH,
  WARP_HEIGHT,
} from "./geometry.js";
import {
  ENGINE_VERSION,
  LEGACY_BASE_ENGINE,
  LEGACY_BASE_CONTENT,
  ELEVENTH_EXPANSION_ENGINE,
  ELEVENTH_EXPANSION_CONTENT,
  TENTH_EXPANSION_ENGINE,
  TENTH_EXPANSION_CONTENT,
  GAME_SCHEMA,
  GAME_CONTENT,
  EXPANSION_ENGINE_VERSION,
  EXPANSION_SCHEMA,
  EXPANSION_CONTENT,
  LEGACY_EXPANSION_ENGINE,
  LEGACY_EXPANSION_CONTENT,
  PREVIOUS_EXPANSION_ENGINE,
  PREVIOUS_EXPANSION_CONTENT,
  THIRD_EXPANSION_ENGINE,
  THIRD_EXPANSION_CONTENT,
  FOURTH_EXPANSION_ENGINE,
  FOURTH_EXPANSION_CONTENT,
  FIFTH_EXPANSION_ENGINE,
  FIFTH_EXPANSION_CONTENT,
  SIXTH_EXPANSION_ENGINE,
  SIXTH_EXPANSION_CONTENT,
  SEVENTH_EXPANSION_ENGINE,
  SEVENTH_EXPANSION_CONTENT,
  EIGHTH_EXPANSION_ENGINE,
  EIGHTH_EXPANSION_CONTENT,
  NINTH_EXPANSION_ENGINE,
  NINTH_EXPANSION_CONTENT,
} from "./version.js";
import {
  expanded,
  hasAnimal,
  revisedTribes,
  rocketSupply,
  objectiveProgress,
  ordinaryShips,
  sparklyAt,
  OBJECTIVE_IDS,
  ANIMAL_IDS,
  elephantMigrationCopies,
  migrationOptOutAllowed,
} from "./tribes.js";
import {
  initializeTribes,
  nextTribeIntro,
  beginTribeSetup,
  nextTribeSetup,
  handleAnimalCommand,
  legalHomeSystems,
  reinforcementSystems,
  ensureSizeThree,
  adjustAnimalAction,
  beginAnimalReward,
  startElephantDecisions,
  nextScrambler,
} from "./expansion-engine.js";
import { historicalMigration, migrationPlan } from "./migration.js";
import {
  ACTION_ORDER,
  actionView,
  advanceSimultaneous,
  assertSimultaneous,
  canDeclareDependency,
  finishSimultaneousAction,
  forfeitSimultaneous,
  handleSimultaneousCommand,
  nextSimultaneousInsurance,
  simultaneousMode,
  simultaneousOwners,
  simultaneousFrameOwner,
  startSimultaneousWave,
  upgradeSimultaneous,
} from "./simultaneous.js";

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));
function requireRule(test: unknown, message: string): asserts test {
  if (!test) throw new Error(message);
}
const rocketLimit = (g: Game) => (expanded(g) ? 50 : 40);
function integer(value: number, max = 1000) {
  requireRule(
    Number.isInteger(value) && value >= 0 && value <= max,
    "Choose a valid whole-number quantity.",
  );
  return value;
}
export const player = (g: Game, id = g.turn): Player => {
  const p = g.players[id];
  requireRule(p, "Unknown player.");
  return p;
};
export const activePlayerIds = (g: Game): number[] =>
  g.players.filter((p) => !p.forfeited).map((p) => p.id);
function nextActive(g: Game, after: number): number {
  for (let offset = 1; offset <= g.players.length; offset++) {
    const id = (after + offset) % g.players.length;
    if (!player(g, id).forfeited) return id;
  }
  throw Error("No active players remain.");
}
function wrapsPhase(g: Game, after: number, next: number): boolean {
  const anchor =
    g.forfeitCycle?.round === g.round && g.forfeitCycle.phase === g.phase
      ? g.forfeitCycle.first
      : g.first;
  for (let offset = 1; offset <= g.players.length; offset++) {
    const id = (after + offset) % g.players.length;
    if (id === anchor) return true;
    if (id === next) return false;
  }
  return true;
}
export const system = (g: Game, id: string): System => {
  const s = g.systems.find((s) => s.id === id);
  requireRule(s, "Unknown system.");
  return s;
};
export const hasTech = (g: Game, id: number, tech: string) =>
  !eventApplies(g, "luddite-decree", id) &&
  player(g, id).techs.includes(`tech.${tech}`);
const sum = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0);
export const log = (g: Game, text: string, id: number | null = g.turn) => {
  g.log.push({ revision: g.revision + 1, round: g.round, player: id, text });
};
export const nameOf = (s: System) =>
  s.revealed ? (s.name ?? ART.systems[s.template].name) : "Unexplored system";

export function random(g: Game) {
  g.rng = (g.rng + 0x6d2b79f5) >>> 0;
  let t = g.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export function shuffle<T>(g: Game, values: T[]): T[] {
  const result = values.slice();
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random(g) * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
export function seedFrom(value: string): number {
  let n = 2166136261;
  for (const c of value) n = Math.imul(n ^ c.charCodeAt(0), 16777619);
  return n >>> 0;
}

export function createGame(
  count: number,
  seed = 12345,
  names: string[] = [],
  config: GameConfig = { techPreset: "family", scenario: "standard" },
): Game {
  return initializeGame(count, seed, names, { ...config, techNames: "compensation" });
}
function initializeGame(
  count: number,
  seed: number,
  names: string[],
  config: GameConfig,
  historicalEventCount?: 8 | 10,
  preserveDolphinArtwork = false,
  preserveDolphinPlacement = false,
  historicalExpansion?: Game["content"],
): Game {
  const eventCount = historicalEventCount ?? (count <= 3 ? 10 : 8);
  requireRule(
    eventCount === (count <= 3 ? 10 : 8) ||
      (count >= 4 &&
        eventCount === 10 &&
        config.eventBatch &&
        config.eventBatch !== "standard"),
    "Invalid historical Event deck size.",
  );
  requireRule(
    Number.isInteger(count) && count >= 2 && count <= 7,
    "Space Force supports two to seven players.",
  );
  requireRule(
    Object.prototype.hasOwnProperty.call(TECH_PRESETS, config.techPreset) &&
      ["standard", "five-tech-chain"].includes(config.scenario) &&
      (config.edition === undefined ||
        ["base", "expansion"].includes(config.edition)) &&
      (config.actionMode === undefined ||
        ["normal", "simultaneous"].includes(config.actionMode)) &&
      (config.ultronLionRotation === undefined ||
        [0, 1, 2].includes(config.ultronLionRotation)) &&
      (config.homeSystems === undefined ||
        ["normal", "symmetrical"].includes(config.homeSystems)) &&
      (config.events === undefined ||
        ["simpler", "foresight-test", "full"].includes(config.events)),
    "Choose a supported test setup.",
  );
  const expansionIdentity: Pick<Game, "engine" | "content"> =
    historicalExpansion === ELEVENTH_EXPANSION_CONTENT
      ? { engine: ELEVENTH_EXPANSION_ENGINE, content: ELEVENTH_EXPANSION_CONTENT }
      : historicalExpansion === TENTH_EXPANSION_CONTENT
      ? { engine: TENTH_EXPANSION_ENGINE, content: TENTH_EXPANSION_CONTENT }
      : historicalExpansion === LEGACY_EXPANSION_CONTENT
      ? { engine: LEGACY_EXPANSION_ENGINE, content: LEGACY_EXPANSION_CONTENT }
      : historicalExpansion === PREVIOUS_EXPANSION_CONTENT
        ? {
            engine: PREVIOUS_EXPANSION_ENGINE,
            content: PREVIOUS_EXPANSION_CONTENT,
          }
        : historicalExpansion === THIRD_EXPANSION_CONTENT
          ? { engine: THIRD_EXPANSION_ENGINE, content: THIRD_EXPANSION_CONTENT }
          : historicalExpansion === FOURTH_EXPANSION_CONTENT
            ? { engine: FOURTH_EXPANSION_ENGINE, content: FOURTH_EXPANSION_CONTENT }
            : historicalExpansion === FIFTH_EXPANSION_CONTENT
              ? { engine: FIFTH_EXPANSION_ENGINE, content: FIFTH_EXPANSION_CONTENT }
              : historicalExpansion === SIXTH_EXPANSION_CONTENT
                ? { engine: SIXTH_EXPANSION_ENGINE, content: SIXTH_EXPANSION_CONTENT }
                : historicalExpansion === SEVENTH_EXPANSION_CONTENT
                  ? { engine: SEVENTH_EXPANSION_ENGINE, content: SEVENTH_EXPANSION_CONTENT }
                  : historicalExpansion === EIGHTH_EXPANSION_CONTENT
                    ? { engine: EIGHTH_EXPANSION_ENGINE, content: EIGHTH_EXPANSION_CONTENT }
                    : historicalExpansion === NINTH_EXPANSION_CONTENT
                      ? { engine: NINTH_EXPANSION_ENGINE, content: NINTH_EXPANSION_CONTENT }
                      : { engine: EXPANSION_ENGINE_VERSION, content: EXPANSION_CONTENT };
  const g: Game = {
    schema: config.edition === "expansion" ? EXPANSION_SCHEMA : GAME_SCHEMA,
    engine:
      config.edition === "expansion"
        ? expansionIdentity.engine
        : historicalExpansion && historicalExpansion !== GAME_CONTENT ? LEGACY_BASE_ENGINE : ENGINE_VERSION,
    content:
      config.edition === "expansion" ? expansionIdentity.content : historicalExpansion && historicalExpansion !== GAME_CONTENT ? LEGACY_BASE_CONTENT : GAME_CONTENT,
    config: {
      ...clone(config),
      events: config.events ?? "simpler",
      ...(config.edition === "expansion" && !preserveDolphinArtwork
        ? { dolphinArtwork: "three-planets" as const }
        : {}),
      ...(config.edition === "expansion" && !preserveDolphinPlacement
        ? { dolphinPlacement: "random" as const }
        : {}),
    },
    seed: seed >>> 0,
    rng: seed >>> 0,
    revision: 0,
    round: 1,
    phase: "homes",
    turn: 0,
    first: 0,
    players: [],
    systems: [],
    exploreBag: [],
    events: [],
    revealedEvents: [],
    eventHistory: [],
    initialEventCards: eventCount,
    roundLimit: eventCount / 2 + 1,
    activeEvent: null,
    auction: null,
    eventSelections: [],
    eventFlow: null,
    market: TECH_PRESETS[config.techPreset].techs.slice(),
    finalEconomy: false,
    pending: null,
    context: null,
    features: { blackHole: false, warp: false, asteroid: false, planet: false },
    disruptions: [],
    log: [],
    commands: [],
    decisions: [{ player: 0, revision: 0 }],
    scores: [],
    winners: [],
    endgameQueue: [],
    legacyRulesUntil: 0,
    reserveRecoveryFrom: 0,
    confirmedTechRulesFrom: 0,
    activeReserveChecksFrom: 0,
    ...(config.actionMode === "simultaneous"
      ? { simultaneousAttackOrderFrom: 0 }
      : {}),
  };
  g.players = Array.from({ length: count }, (_, id) => ({
    id,
    name:
      names[id]
        ?.trim()
        .replace(/[\u0000-\u001f]/g, "")
        .slice(0, 24) || `Player ${id + 1}`,
    style: id,
    reserve: 40,
    credits: 0,
    invested: 0,
    techs: [],
    used: [],
    investedActions: [],
    home: null,
    unplaced: 4,
    stalledRound: 0,
    freeInvestments: [],
  }));
  if (config.scenario === "five-tech-chain")
    for (const p of g.players) {
      p.techs = CHAIN_TECHS.slice();
      p.reserve -= CHAIN_TECHS.length;
    }
  const homes = shuffle(
    g,
    Object.values(ART.systems)
      .filter(
        (t) =>
          t.homePlanetIndex !== null &&
          t.id !== "system.adams" &&
          t.id !== "system.mirror",
      )
      .map((t) => t.id),
  );
  const hidden = shuffle(
    g,
    Object.values(ART.systems)
      .filter(
        (t) =>
          t.homePlanetIndex === null &&
          t.id !== "system.asimov" &&
          !t.id.startsWith("system.dolphin"),
      )
      .map((t) => t.id),
  );
  const layout = LAYOUTS.find((l) => l.players === count)!;
  let h = 0,
    u = 0,
    mirror = 0;
  for (const cell of layout.cells) {
    const template =
      cell.role === "centre"
        ? count === 6
          ? "system.asimov"
          : "system.adams"
        : cell.role === "home"
          ? config.homeSystems === "symmetrical"
            ? "system.mirror"
            : homes[h++]
          : hidden[u++];
    const art = ART.systems[template];
    const id = `s${cell.q}_${cell.r}`;
    g.systems.push({
      id,
      template,
      ...(template === "system.mirror" ? { name: `Mirror ${++mirror}` } : {}),
      q: cell.q,
      r: cell.r,
      role: cell.role,
      revealed: cell.role !== "hidden",
      rotation: 0,
      planets: art.planets.map((p, i) => ({
        id: `${id}.p${i}`,
        capacity: p.capacity,
        home: p.home,
        x: p.x,
        y: p.y,
        owners: Array(count).fill(0),
        explore: null,
        blocked: false,
      })),
      ships: Array(count).fill(0),
      tokens: [],
      extraHoles: 0,
      extraWarp: false,
      extraEdges: [],
    });
  }
  if (layout.setupAsteroid) {
    const edge = layout.setupAsteroid;
    g.systems
      .find((s) => s.q === edge.q && s.r === edge.r)!
      .extraEdges.push(edge.edge);
    g.features.asteroid = true;
  }
  g.exploreBag = shuffle(g, [
    "credit1",
    "credit1",
    "credit2",
    "credit2",
    "credit2",
    "credit2",
    "credit3",
    "otherShips",
    "otherShips",
    "otherShips",
    "otherSettlement",
    "otherSettlement",
    "otherSettlement",
    "otherSettlement",
    "blackHole",
    "blackHole",
  ] as Explore[]);
  const batch =
    config.eventBatch &&
    config.eventBatch !== "standard" &&
    Object.prototype.hasOwnProperty.call(EVENT_BATCHES, config.eventBatch)
      ? EVENT_BATCHES[config.eventBatch as keyof typeof EVENT_BATCHES]
      : null;
  requireRule(
    config.eventBatch === undefined ||
      config.eventBatch === "standard" ||
      batch,
    "Choose a valid Event batch.",
  );
  requireRule(
    !batch || config.events === "full",
    "Event test batches require full Events.",
  );
  const legalEvents = CARDS.filter(
    (c) =>
      c.type === "event" &&
      (config.actionMode !== "simultaneous" || c.id !== "event.cyber-attack"),
  ).map((c) => c.id);
  let eventPool = batch
    ? batch.cards
        .map((id) => `event.${id}`)
        .filter((id) => legalEvents.includes(id))
    : legalEvents;
  if (eventPool.length < eventCount)
    eventPool = [
      ...eventPool,
      ...legalEvents.filter((id) => !eventPool.includes(id)),
    ];
  g.events = shuffle(g, eventPool).slice(0, eventCount);
  const excludedTech = (id: string) =>
    (id === "tech.foresight" && g.config.events === "simpler") ||
    (id === "tech.gravity-drive" && config.actionMode === "simultaneous");
  if (config.techPreset === "random")
    g.market = shuffle(
      g,
      IMPLEMENTED_TECHS.filter((id) => !excludedTech(id)),
    ).slice(0, 10);
  for (const excluded of g.market.filter(excludedTech)) {
    const legal = IMPLEMENTED_TECHS.filter(
      (id) =>
        !g.market.includes(id) &&
        !excludedTech(id) &&
        [2, 3].includes(Number(CARD_MAP[id].cost)),
    );
    const replacement = shuffle(g, legal)[0];
    g.market[g.market.indexOf(excluded)] = replacement;
    log(
      g,
      `${excluded === "tech.foresight" ? "Simpler Events excludes Foresight" : "Simultaneous actions excludes Gravity Drive"}; replaced it with ${cardTitle(g,replacement)} under R08.`,
      null,
    );
  }
  log(
    g,
    `Local ${TECH_PRESETS[config.techPreset].label} game created. ${g.config.events === "full" ? "Full Events and sealed bidding enabled." : g.config.events !== "simpler" ? "Nonstandard Foresight Tech test: Events count rounds and permit owner peeks; effects and auctions are disabled." : "Simpler Events count rounds; their effects and auction are disabled."}${config.scenario === "five-tech-chain" ? " Designer test scenario: each player starts with the five R01 Techs; their ownership markers come from Reserve." : ""}`,
    null,
  );
  if (expanded(g)) initializeTribes(g);
  else if (config.homeSystems === "symmetrical") {
    const assignments = shuffle(
      g,
      g.systems.filter((s) => s.planets.some((p) => p.home)),
    );
    for (const p of g.players) {
      const home = assignments[p.id];
      placeStartingPieces(g, p, home);
      log(g, `Assigned ${nameOf(home)} as home.`, p.id);
    }
    g.phase = "plan";
  }
  assertInvariants(g);
  return g;
}

export function placeStartingPieces(g: Game, p: Player, s: System) {
  p.home = s.id;
  const settlements = hasAnimal(g, p.id, "ants") ? 1 : 3;
  const ships =
    hasAnimal(g, p.id, "storks") && !revisedTribes(g)
      ? 0
      : hasAnimal(g, p.id, "rats")
        ? 4
        : 3;
  s.planets.find((planet) => planet.home)!.owners[p.id] = settlements;
  s.ships[p.id] = ships;
  p.reserve -= settlements + ships;
}

export function edges(s: System): number[] {
  return s.revealed
    ? [
        ...ART.systems[s.template].blockedEdges.map(
          (e) => (e + s.rotation) % 6,
        ),
        ...s.extraEdges,
      ]
    : s.extraEdges.slice();
}
export const warp = (s: System) =>
  s.revealed && (ART.systems[s.template].fixedWarps.length > 0 || s.extraWarp);
export const blackHoles = (s: System) =>
  s.revealed
    ? ART.systems[s.template].fixedBlackHoles.length + s.extraHoles
    : 0;
export function edgeBetween(a: System, b: System): number {
  return DIRECTIONS.findIndex(([q, r]) => a.q + q === b.q && a.r + r === b.r);
}
export function canMove(
  g: Game,
  id: number,
  from: System,
  to: System,
): boolean {
  if (from.id === to.id || !from.revealed) return false;
  if (!eventApplies(g, "gravitational-lensing", id) && warp(from) && warp(to))
    return true;
  const e = edgeBetween(from, to);
  if (e < 0) {
    if (eventIs(g, "spacetime-rip", id)) return true;
    if (!hasAnimal(g, id, "hares")) return false;
    const open = (a: System, b: System) => {
      const edge = edgeBetween(a, b);
      return (
        edge >= 0 &&
        (eventApplies(g, "gravitational-lensing", id) ||
          hasTech(g, id, "agility") ||
          (!edges(a).includes(edge) && !edges(b).includes((edge + 3) % 6)))
      );
    };
    return g.systems.some(
      (mid) =>
        mid.revealed &&
        mid.id !== from.id &&
        mid.id !== to.id &&
        open(from, mid) &&
        open(mid, to),
    );
  }
  return (
    eventApplies(g, "gravitational-lensing", id) ||
    hasTech(g, id, "agility") ||
    (!edges(from).includes(e) && !edges(to).includes((e + 3) % 6))
  );
}
export function boardConnected(g: Game): boolean {
  const positions = g.systems.map((s) => ({
    system: s,
    warp: warp(s),
    edges: edges(s),
  }));
  const seen = new Set([positions[0].system.id]);
  const todo = [positions[0]];
  while (todo.length) {
    const a = todo.pop()!;
    for (const b of positions) {
      if (seen.has(b.system.id)) continue;
      const e = edgeBetween(a.system, b.system);
      if (
        (a.warp && b.warp) ||
        (e >= 0 && !a.edges.includes(e) && !b.edges.includes((e + 3) % 6))
      ) {
        seen.add(b.system.id);
        todo.push(b);
      }
    }
  }
  return seen.size === g.systems.length;
}

/** Read-only rule queries need an isolated board edit, not a copy of game history. */
function boardWithSystem(g: Game, target: System): Game {
  return {
    ...g,
    systems: g.systems.map((s) => (s.id === target.id ? target : s)),
  };
}
export function legalOrientations(
  g: Game,
  targetId: string,
  sources: Record<string, number>,
): number[] {
  const result: number[] = [];
  const target = { ...system(g, targetId), revealed: true };
  const copy = boardWithSystem(g, target);
  const incoming = Object.entries(sources);
  for (let r = 0; r < 6; r++) {
    target.rotation = r;
    if (
      boardConnected(copy) &&
      incoming.every(
        ([id, n]) =>
          n === 0 || canMove(copy, copy.turn, system(copy, id), target),
      )
    )
      result.push(r);
  }
  return result;
}
export function availableSystems(g: Game, id = g.turn): System[] {
  const p = player(g, id);
  return g.systems.filter(
    (s) => s.id === p.home || s.planets.some((planet) => planet.owners[id] > 0),
  );
}
export function freeSpace(p: Planet): number {
  return p.blocked ? 0 : Math.max(0, p.capacity - sum(p.owners));
}
export function production(g: Game, s: System, id = g.turn): number {
  return sum(
    s.planets.map((p) =>
      !p.blocked && p.owners[id] > 0
        ? (sum(p.owners) >= p.capacity ? 2 : 1) *
          (eventIs(g, "el-mayarah", id) &&
          p.owners.some((n, other) => other !== id && n > 0)
            ? 2
            : 1)
        : 0,
    ),
  );
}
export function eligibleTokens(g: Game, id = g.turn): System[] {
  return player(g, id).used.length >= 4
    ? []
    : g.systems.filter(
        (s) =>
          s.tokens.length > 0 &&
          canResolveTopToken(g, id, s.tokens[s.tokens.length - 1]),
      );
}
export function canPlan(g: Game, s: System, id = g.turn): boolean {
  return !planReason(g, s, id);
}
export function purchaseReason(
  g: Game,
  tech: string,
  id = g.turn,
  fullPrice = false,
  value?: number,
  target?: { player: number; tech: string },
  free = false,
): string | null {
  const p = player(g, id);
  if (
    g.players.some((other) => other.id !== id && other.tribe?.lionTech === tech)
  )
    return "This Tech is exclusive to the Lions.";
  if (!g.market.includes(tech) || !IMPLEMENTED_TECHS.includes(tech))
    return "This Tech is outside the prototype preset.";
  if (p.techs.includes(tech)) return "You already own this Tech.";
  if (
    g.players.some(
      (other) =>
        other.id !== id &&
        hasTech(g, other.id, "patents") &&
        other.techs.includes(tech),
    )
  )
    return "Another player’s Patents prevents this purchase.";
  if (tech === "tech.foresight" && g.config.events === "simpler")
    return "Foresight is excluded with simpler Events.";
  if (tech === "tech.sabotage") {
    if (isFinalRound(g)) return "Sabotage cannot be bought in the last round.";
    if (!Number.isInteger(value) || value! < 0 || value! > 81)
      return "Choose Sabotage's undiscounted value.";
    if (
      !sabotageTargets(g, id).some(
        (t) => Number(CARD_MAP[t.tech].cost) <= value!,
      )
    )
      return "No opponent Tech can be removed at this value.";
  }
  const minimum =
    tech === "tech.sabotage"
      ? target
        ? Number(CARD_MAP[target.tech]?.cost)
        : Math.min(
            ...sabotageTargets(g, id)
              .filter((t) => Number(CARD_MAP[t.tech].cost) <= value!)
              .map((t) => Number(CARD_MAP[t.tech].cost)),
          )
      : 0;
  const cost = free ? 0 : purchaseCost(g, tech, id, fullPrice, value, minimum);
  if (p.credits < cost) return `You need ${cost} Credits.`;
  if (p.reserve + cost < 1)
    return "A Reserve rocket is needed to mark ownership.";
  return null;
}
export function purchaseCost(
  g: Game,
  tech: string,
  id = g.turn,
  fullPrice = false,
  sabotageValue = 0,
  minimum?: number,
) {
  const value =
    tech === "tech.sabotage"
      ? integer(sabotageValue, 81)
      : CARD_MAP[tech]?.cost;
  requireRule(typeof value === "number", "Unknown Tech value.");
  if (tech === "tech.sabotage" && !historicalTechRules(g)) return value;
  const cost =
    hasTech(g, id, "research-lab") && !fullPrice
      ? Math.floor(value / 2)
      : value;
  if (tech !== "tech.sabotage" || legacyRules(g)) return cost;
  const floor =
    minimum ??
    (tech === "tech.sabotage"
      ? Math.min(
          value,
          ...sabotageTargets(g, id)
            .map((t) => Number(CARD_MAP[t.tech].cost))
            .filter((n) => n <= value),
        )
      : 0);
  return Math.max(cost, floor);
}
export function sabotageTargets(g: Game, id = g.turn) {
  return g.players.flatMap((p) =>
    p.id === id
      ? []
      : p.techs
          .filter((t) => t !== "tech.sabotage" && t !== p.tribe?.lionTech)
          .map((tech) => ({ player: p.id, tech })),
  );
}
export function peekEvents(g: Game, id: number): string[] {
  requireRule(
    hasTech(g, id, "foresight") && g.config.events !== "simpler",
    "Only a Foresight owner may inspect the upcoming Events.",
  );
  return g.events.slice(0, 2);
}
export function canSoylent(
  g: Game,
  s: System,
  id = g.turn,
  additions: Record<string, number> = {},
) {
  const planets = s.planets.filter((p) => !p.blocked);
  return (
    s.revealed &&
    hasTech(g, id, "soylent-green") &&
    planets.length > 0 &&
    planets.every((p) => sum(p.owners) + (additions[p.id] ?? 0) >= p.capacity)
  );
}
export function attackCost(
  g: Game,
  ships: number,
  settlements: number,
  id = g.turn,
) {
  return hasTech(g, id, "death-sun")
    ? legacyRules(g)
      ? Math.max(
          Math.ceil((ships + settlements) / 3),
          Math.ceil((ships + 2 * settlements) / 4),
        )
      : Math.ceil(ships / shipDamage(g, true)) + Math.ceil(settlements / 2)
    : Math.ceil(ships / shipDamage(g)) + settlements;
}
export function afterActionHooks(
  g: Game,
  action: Action,
  source?: string,
): string[] {
  return (
    action === "produce"
      ? ["population-explosion", ...(source === "tech.spice" ? [] : ["spice"])]
      : action === "move"
        ? historicalTechRules(g)
          ? ["rapid-advance", "mercenaries"]
          : ["mercenaries", "rapid-advance"]
        : []
  ).filter((id) => hasTech(g, g.turn, id));
}
export function settlementSpace(g: Game, p: Planet, id = g.turn): number {
  return p.blocked
    ? 0
    : Math.max(
        0,
        p.capacity + (hasTech(g, id, "arcologies") ? 1 : 0) - sum(p.owners),
      );
}

function finishPlanning(g: Game) {
  const owners = Array.from(
    { length: g.players.length },
    (_, i) => (g.first + i) % g.players.length,
  ).filter((id) => !player(g, id).forfeited && hasTech(g, id, "filibuster"));
  if (owners.length) {
    g.turn = owners[0];
    g.pending = { kind: "filibuster", remaining: owners.slice(1) };
  } else finishPlanEffects(g);
}
function finishPlanEffects(g: Game) {
  if (expanded(g) && eventIs(g, "scrambler")) {
    g.expansion!.scramblers = g.players
      .map((_, i) => (g.first + i) % g.players.length)
      .filter((id) => !player(g, id).forfeited && eventIs(g, "scrambler", id));
    nextScrambler(g);
  } else if (eventIs(g, "scrambler")) {
    g.turn = g.activeEvent!.owner;
    g.pending = { kind: "scrambler" };
  } else startActions(g);
}
export function startActions(g: Game) {
  g.phase = "actions";
  advanceActions(g, (g.first + g.players.length - 1) % g.players.length);
}
function beginEconomy(g: Game) {
  g.phase = "investments";
  g.turn = g.first;
  skipEmptyAllocation(g);
}
const simultaneousHooks = { hasTech, log, economy: beginEconomy };
export function applyCurrentSimultaneousRules(g: Game) {
  upgradeSimultaneous(g, simultaneousHooks);
}
function advanceActions(g: Game, after: number, remaining = g.players.length) {
  g.pending = null;
  g.context = null;
  if (simultaneousMode(g)) {
    if (g.simultaneous?.stage === "resolve") finishSimultaneousAction(g, after);
    else if (g.simultaneous?.stage === "insurance")
      nextSimultaneousInsurance(g, simultaneousHooks);
    else startSimultaneousWave(g, simultaneousHooks);
    return;
  }
  if (g.systems.every((s) => s.tokens.length === 0)) {
    beginEconomy(g);
    return;
  }
  for (let step = 1; step <= remaining; step++) {
    const id = (after + step) % g.players.length;
    if (player(g, id).forfeited) continue;
    if (eligibleTokens(g, id).length) {
      g.turn = id;
      return;
    }
    if (
      (player(g, id).used.length < 4 || historicalTechRules(g)) &&
      hasTech(g, id, "insurance") &&
      (historicalTechRules(g) || g.systems.some((s) => s.tokens.includes(id)))
    ) {
      g.turn = id;
      g.pending = { kind: "insurance", after: id, remaining: remaining - step };
      log(
        g,
        `${cardTitle(g,"tech.insurance")}: your ACTIONS turn was skipped because none of your tokens was on top. Choose a Credit or a Ship.`,
      );
      return;
    }
  }
  throw Error("A token stack has no valid owner.");
}
const legacyRules = (g: Game) => g.revision < g.legacyRulesUntil;
const historicalTechRules = (g: Game) => g.revision < g.confirmedTechRulesFrom;
const reserveChecksApply = (g: Game, owner: number) =>
  owner === g.turn || g.revision < g.activeReserveChecksFrom;
export function pauseReserve(
  g: Game,
  owner: number,
  label: string,
  total: number,
  remaining: number,
  effect: ReserveEffect,
  after: Continuation,
  messages: string[] = [],
): boolean {
  if (
    !remaining ||
    g.revision < g.reserveRecoveryFrom ||
    !reserveChecksApply(g, owner) ||
    !hasTech(g, owner, "flexible-economy")
  )
    return false;
  const warning = reserveWarning(label, total, total - remaining);
  log(g, `Reserve limit: ${warning}`, owner);
  g.pending = {
    kind: "reserve",
    owner,
    label,
    total,
    remaining,
    effect,
    after,
    messages: [...messages, warning],
  };
  return true;
}
function useRecoveredReserve(
  g: Game,
  command: Extract<Command, { type: "useReserve" | "completeReserve" }>,
) {
  requireRule(g.pending?.kind === "reserve", "No Reserve recovery is pending.");
  const pending = g.pending,
    p = player(g, pending.owner),
    effect = pending.effect;
  let amount = Math.min(pending.remaining, p.reserve);
  let placements: Record<string, number> = {};
  if (effect.kind === "reinforce") {
    placements = command.ships ?? { [p.home!]: amount };
    const legal = new Set(reinforcementSystems(g, p.id).map((s) => s.id));
    let selected = 0;
    for (const [id, n] of Object.entries(placements)) {
      integer(n, rocketLimit(g));
      requireRule(
        !n || legal.has(id),
        "Place Ships at home or where you have a Settlement.",
      );
      selected += n;
    }
    requireRule(
      selected <= amount,
      "Reinforcements cannot exceed the unfinished allowance or available Reserve.",
    );
    amount = selected;
  }
  if (effect.kind === "settlement") {
    const target = system(g, effect.system).planets.find(
      (planet) => planet.id === effect.planet,
    );
    requireRule(target, "The target planet no longer exists.");
    amount = Math.min(amount, settlementSpace(g, target, p.id));
  }
  requireRule(
    amount > 0,
    "Return a Credit to Reserve, or continue with the current result.",
  );
  if (effect.kind === "settlement") {
    const s = system(g, effect.system),
      planet = s.planets.find((p) => p.id === effect.planet)!;
    if (g.phase === "event" && planet.explore) {
      // An Event may have paused before placing a Settlement on a Prophecy token.
      // Resume the placement machinery so its reward precedes the Settlement.
      g.pending = null;
      settlePlanet(g, s, planet, amount, "reserve", "event");
      return;
    }
  }
  if (effect.kind === "production") {
    const credits = integer(command.credits ?? effect.credits, rocketLimit(g));
    requireRule(
      credits <= pending.remaining,
      "Allocate only the unfinished production.",
    );
    const earned = Math.min(amount, credits);
    effect.credits = credits - earned;
    p.credits += earned;
    system(g, effect.system).ships[p.id] += amount - earned;
  } else if (effect.kind === "credits") {
    p.credits += amount;
    if (pending.after.kind === "exploreReward" && amount > 0)
      pending.after.gained = true;
  } else if (effect.kind === "ships")
    system(g, effect.system).ships[p.id] += amount;
  else if (effect.kind === "settlement")
    system(g, effect.system).planets.find(
      (planet) => planet.id === effect.planet,
    )!.owners[p.id] += amount;
  else if (effect.kind === "investment") {
    p.invested += amount;
    if (effect.banking) {
      if (effect.free) p.freeInvestments.push(effect.action);
      else p.investedActions.push(effect.action);
    }
  } else
    for (const [id, n] of Object.entries(placements))
      system(g, id).ships[p.id] += n;
  p.reserve -= amount;
  pending.remaining -= amount;
  log(
    g,
    `${pending.label}: completed ${amount} more with returned Reserve (${pending.total - pending.remaining}/${pending.total} total).`,
    p.id,
  );
  if (!pending.remaining) {
    g.pending = null;
    resumeContinuation(g, pending.after);
  }
}

function finishReserve(g: Game) {
  requireRule(g.pending?.kind === "reserve", "No Reserve recovery is pending.");
  const pending = g.pending;
  g.pending = null;
  log(
    g,
    `${pending.label}: continued with ${pending.total - pending.remaining}/${pending.total}; ${pending.remaining} left uncompleted.`,
    pending.owner,
  );
  resumeContinuation(g, pending.after);
}

/** Apply new rulings to unresolved choices without changing completed historical commands. */
export function applyConfirmedTechRules(g: Game) {
  if (!g.confirmedTechRulesFrom || g.revision !== g.confirmedTechRulesFrom)
    return;
  const logStart = g.log.length;
  if (
    g.pending?.kind === "rapid" &&
    g.context?.kind === "move" &&
    g.context.afterHooks?.includes("mercenaries")
  ) {
    g.context.afterHooks = ["mercenaries", "rapid-advance"];
    runAfterHooks(g);
  }
  if (g.pending?.kind === "afterOrder") {
    g.context!.afterHooks = ["mercenaries", "rapid-advance"].filter((id) =>
      g.context!.afterHooks!.includes(id),
    );
    g.context!.afterOrderChosen = true;
    runAfterHooks(g);
  }
  if (
    g.pending?.kind === "insurance" &&
    !g.systems.some((s) => s.tokens.includes(g.turn))
  ) {
    const { after, remaining } = g.pending;
    advanceActions(g, after, remaining);
  }
  for (let i = logStart; i < g.log.length; i++) g.log[i].revision = g.revision;
}

/** Dismiss obsolete rival-gift interruptions, keeping already-applied rewards. */
export function applyActiveReserveRules(g: Game) {
  if (!g.activeReserveChecksFrom || g.revision !== g.activeReserveChecksFrom)
    return;
  const logStart = g.log.length;
  if (g.pending?.kind === "reserve" && g.pending.owner !== g.turn)
    finishReserve(g);
  else if (
    g.pending?.kind === "ack" &&
    ["Reserve limit", "Reserve empty"].includes(g.pending.title) &&
    g.pending.after.kind === "place"
  ) {
    const after = g.pending.after;
    g.pending = null;
    resumeContinuation(g, after);
  }
  for (let i = logStart; i < g.log.length; i++) g.log[i].revision = g.revision;
}

function reserveWarning(label: string, wanted: number, available: number) {
  return `${label} needed ${wanted} rocket${wanted === 1 ? "" : "s"}, but only ${available} ${available === 1 ? "was" : "were"} available in Reserve. The effect could not be completed in full.`;
}
export function notice(
  g: Game,
  title: string,
  messages: string[],
  after: Continuation,
) {
  for (const message of messages)
    if (
      !g.log.some(
        (l) => l.revision === g.revision + 1 && l.text.includes(message),
      )
    )
      log(g, `${title}: ${message}`);
  g.pending = { kind: "ack", title, messages, after };
}
export function beforeActionHooks(g: Game, action: Action): string[] {
  return (
    action === "settle"
      ? ["frontier-pioneer", "government-incentives"]
      : action === "attack"
        ? ["cloaking"]
        : []
  ).filter((id) => hasTech(g, g.turn, id));
}
function actionBody(g: Game) {
  const c = g.context!;
  c.stage = "body";
  g.pending = {
    kind: "action",
    system: c.system,
    action: c.kind,
    source: c.source
      ? CARD_MAP[c.source].title
      : `Your ${c.kind.toUpperCase()} action`,
    free: Boolean(c.source),
  };
}
export function startAction(
  g: Game,
  kind: Action,
  active: string,
  source?: string,
  choices?: ActionChoices,
  bypassAnimal = false,
) {
  if (
    !bypassAnimal &&
    expanded(g) &&
    adjustAnimalAction(g, kind, active, source, choices)
  )
    return;
  // Keep interrupted actions as plain data so nested choices survive autosave.
  const parent = source ? (g.context ?? undefined) : undefined;
  const slot = !source ? g.context?.slot : undefined;
  g.context = {
    actor: g.turn,
    system: active,
    kind,
    ...(slot ? { slot } : {}),
    bank: Boolean(choices?.bank),
    ...(source ? { source } : {}),
    ...(parent ? { parent } : {}),
    stage: "before",
    beforeHooks: beforeActionHooks(g, kind),
    afterHooks: [],
  };
  if (forcedInvestment(g, kind)) {
    g.context.beforeHooks = [];
    actionBody(g);
    return;
  }
  if (source)
    log(
      g,
      `${CARD_MAP[source].title}: begin a free ${kind.toUpperCase()} action in ${nameOf(system(g, active))}.`,
    );
  if (g.context.beforeHooks!.length) runBeforeHooks(g);
  else if (choices) resolveActionBody(g, choices);
  else actionBody(g);
}
function runBeforeHooks(g: Game) {
  const c = g.context!;
  g.pending = null;
  const hook = c.beforeHooks?.shift();
  if (!hook) {
    actionBody(g);
    return;
  }
  if (hook === "government-incentives") {
    startAction(g, "move", c.system, "tech.government-incentives");
    return;
  }
  const p = player(g),
    s = system(g, c.system),
    amount = Math.min(1, p.reserve);
  p.reserve -= amount;
  s.ships[p.id] += amount;
  log(
    g,
    `${CARD_MAP[`tech.${hook}`].title}: added ${amount} Ship from Reserve in ${nameOf(s)}.`,
  );
  if (
    !amount &&
    pauseReserve(
      g,
      p.id,
      CARD_MAP[`tech.${hook}`].title,
      1,
      1,
      { kind: "ships", system: s.id },
      { kind: "beforeHooks" },
    )
  )
    return;
  if (!amount)
    notice(
      g,
      "Reserve empty",
      [reserveWarning(CARD_MAP[`tech.${hook}`].title, 1, 0)],
      { kind: "beforeHooks" },
    );
  else runBeforeHooks(g);
}
export function runAfterHooks(g: Game) {
  g.pending = null;
  const c = g.context!;
  if (
    c.kind === "move" &&
    historicalTechRules(g) &&
    (c.afterHooks?.length ?? 0) > 1 &&
    !c.afterOrderChosen
  ) {
    g.pending = { kind: "afterOrder", system: c.system };
    return;
  }
  const hook = c.afterHooks?.shift();
  if (hook === "population-explosion") {
    startAction(g, "settle", c.system, "tech.population-explosion");
    return;
  }
  if (hook === "spice") {
    startAction(g, "produce", c.system, "tech.spice");
    return;
  }
  if (hook === "mercenaries") {
    g.pending = { kind: "mercenaries", system: c.system };
    return;
  }
  if (hook === "rapid-advance") {
    const s = system(g, c.system);
    if (
      s.revealed &&
      s.ships[g.turn] > 0 &&
      s.planets.some((p) => settlementSpace(g, p) > 0)
    )
      g.pending = { kind: "rapid", system: s.id };
    else {
      log(g, "Rapid Advance: no legal Ship conversion is available.");
      runAfterHooks(g);
    }
    return;
  }
  const pangolin =
    !c.pangolinsDone && c.kind === "attack"
      ? c.attacked?.find(
          (id) => hasAnimal(g, id, "pangolins") && !player(g, id).forfeited,
        )
      : undefined;
  if (pangolin !== undefined) {
    c.pangolinsDone = true;
    beginAnimalReward(g, {
      kind: "animalReward",
      animal: "pangolins",
      owner: pangolin,
      system: c.system,
      after: { kind: "afterHooks" },
    });
    return;
  }
  if (c.parent) {
    g.context = c.parent;
    if (g.context.stage === "before") runBeforeHooks(g);
    else runAfterHooks(g);
  } else if (g.phase === "event") finishEvent(g);
  else if (g.phase === "endgame") nextEndgame(g);
  else advanceActions(g, c.actor);
}
export function finishAction(g: Game, messages: string[] = []) {
  const c = g.context;
  requireRule(c, "No action is being resolved.");
  c.stage = "after";
  // Finish Population Explosion's entire chain before starting Spice's bonus.
  c.afterHooks = afterActionHooks(g, c.kind, c.source);
  if (
    g.phase === "actions" &&
    c.bank &&
    !c.bankDone &&
    hasTech(g, c.actor, "banking")
  ) {
    c.bankDone = true;
    if (
      investRocket(
        g,
        c.slot ?? c.kind,
        true,
        Boolean(c.source),
        { kind: "afterHooks" },
        messages,
      )
    )
      return;
  }
  if (messages.length)
    notice(g, "Reserve limit", messages, { kind: "afterHooks" });
  else runAfterHooks(g);
}
function resolveActionBody(g: Game, choices: ActionChoices) {
  const c = g.context!;
  c.stage = "body";
  g.pending = null;
  if (forcedInvestment(g, c.kind)) {
    requireRule(
      choices.invest,
      "The active Event requires this action to be Invested.",
    );
    c.afterHooks = [];
    c.stage = "after";
    if (
      !investRocket(g, c.slot ?? c.kind, false, Boolean(c.source), {
        kind: "afterHooks",
      })
    )
      runAfterHooks(g);
    return;
  }
  const p = player(g),
    s = system(g, c.system);
  if (c.kind === "move")
    beginMove(
      g,
      s,
      choices.sources ?? {},
      Boolean(choices.reveal),
      choices.carried,
      choices.passengerLosses,
    );
  else if (c.kind === "produce") {
    const available = p.reserve,
      wanted = production(g, s),
      total = Math.min(available, wanted),
      credits = integer(choices.credits ?? 0, rocketLimit(g));
    requireRule(credits <= total, "Production allocation exceeds output.");
    p.reserve -= total;
    p.credits += credits;
    s.ships[p.id] += total - credits;
    log(
      g,
      `Produced ${credits} Credits and ${total - credits} Ships in ${nameOf(s)}.`,
    );
    if (
      total < wanted &&
      pauseReserve(
        g,
        p.id,
        "Production",
        wanted,
        wanted - total,
        { kind: "production", system: s.id, credits: 0 },
        { kind: "productionDone" },
      )
    )
      return;
    finishAction(
      g,
      total < wanted ? [reserveWarning("Production", wanted, available)] : [],
    );
  } else if (c.kind === "attack")
    attack(
      g,
      s,
      choices.attack ?? { sacrifice: 0, ships: {}, settlements: {} },
    );
  else if (choices.settlements || choices.replacements)
    beginSettlementBatch(g, s, choices.settlements ?? {}, choices.replacements);
  else if (
    s.revealed &&
    s.ships[g.turn] > 0 &&
    (s.planets.some((p) => settlementSpace(g, p) > 0) || canSoylent(g, s))
  )
    g.pending = { kind: "settle", system: s.id };
  else {
    log(g, "Completed an empty SETTLE action.");
    finishAction(g);
  }
}
/** Invest at commitment time, so Economic Boom also covers Banking and expires after cash-in. */
function investRocket(
  g: Game,
  action: Action,
  banking: boolean,
  free: boolean,
  after: Continuation,
  messages: string[] = [],
) {
  const p = player(g),
    wanted = investmentAmount(g),
    amount = Math.min(wanted, p.reserve);
  const markers = free ? p.freeInvestments : p.investedActions;
  if (free || !markers.includes(action)) markers.push(action);
  p.reserve -= amount;
  p.invested += amount;
  log(
    g,
    `${banking ? "Banking: invested" : "Invested"} ${amount} Reserve rocket${amount === 1 ? "" : "s"} for ${action.toUpperCase()}${wanted === 2 ? " · Economic Boom" : ""}.`,
  );
  if (amount < wanted) {
    if (
      pauseReserve(
        g,
        p.id,
        banking ? "Banking" : "Investment",
        wanted,
        wanted - amount,
        { kind: "investment", action, banking: false, free },
        after,
        messages,
      )
    )
      return true;
    notice(
      g,
      amount ? "Reserve limit" : "Reserve empty",
      [
        ...messages,
        reserveWarning(banking ? "Banking" : "Investment", wanted, amount),
      ],
      after,
    );
    return true;
  }
  return false;
}

export function finishEvent(g: Game) {
  g.pending = null;
  g.context = null;
  if (expanded(g) && g.eventFlow?.queue.length) {
    nextEventPlayer(g);
    return;
  }
  g.eventFlow = null;
  g.phase = "tech";
  g.turn = g.first;
}
export function nextEventPlayer(g: Game) {
  if (g.eventFlow?.queue.length) {
    g.turn = g.eventFlow.queue.shift()!;
    g.pending = { kind: "eventChoice", event: g.eventFlow.event };
  } else finishEvent(g);
}
function grantEventRewards(g: Game) {
  g.pending = null;
  const flow = g.eventFlow!;
  while (flow.rewards.length) {
    const reward = flow.rewards.shift()!,
      p = player(g, reward.owner),
      amount = Math.min(p.reserve, reward.amount);
    p.reserve -= amount;
    if (reward.kind === "credits") p.credits += amount;
    else system(g, reward.system!).ships[p.id] += amount;
    const label = CARD_MAP[flow.event].title;
    log(
      g,
      `${label}: gained ${amount} ${reward.kind === "credits" ? "Credits" : `Ships in ${nameOf(system(g, reward.system!))}`}.`,
      p.id,
    );
    if (amount < reward.amount && reserveChecksApply(g, p.id)) {
      const after: Continuation = { kind: "eventRewards" };
      if (
        pauseReserve(
          g,
          p.id,
          label,
          reward.amount,
          reward.amount - amount,
          reward.kind === "credits"
            ? { kind: "credits" }
            : { kind: "ships", system: reward.system! },
          after,
        )
      )
        return;
      notice(
        g,
        "Reserve limit",
        [reserveWarning(label, reward.amount, amount)],
        after,
      );
      return;
    }
  }
  nextEventPlayer(g);
}
export function eventTechOptions(g: Game) {
  return g.market.filter(
    (id) =>
      id !== "tech.sabotage" &&
      Number(CARD_MAP[id].cost) <= 6 &&
      !purchaseReason(g, id, g.turn, false, undefined, undefined, true),
  );
}
export function prophecyOptions(g: Game) {
  return g.systems
    .filter((s) => s.revealed)
    .flatMap((s) =>
      s.planets
        .filter((p) => !p.blocked && !p.explore && sum(p.owners) === 0)
        .map((p) => ({ system: s.id, planet: p.id })),
    );
}
function selectEvent(g: Game, event: string) {
  requireRule(
    g.pending?.kind === "eventSelect" &&
      g.auction?.winner === g.turn &&
      g.revealedEvents.includes(event),
    "The auction winner must choose one of the two revealed Events.",
  );
  g.activeEvent = { id: event, owner: g.turn, round: g.round };
  g.eventSelections.push({
    round: g.round,
    candidates: g.revealedEvents.slice(),
    selected: event,
    owner: g.turn,
    bids: g.auction.bids as number[],
  });
  g.eventFlow = { event, queue: [], rewards: [] };
  g.pending = null;
  log(
    g,
    `Selected ${CARD_MAP[event].title}. Discarded ${CARD_MAP[g.revealedEvents.find((id) => id !== event)!].title}.`,
  );
  if (startElephantDecisions(g, event)) return;
  resolveSelectedEvent(g, event);
}
export function resolveSelectedEvent(g: Game, event: string) {
  const key = event.slice(6),
    order = g.players
      .map((_, i) => (g.first + i) % g.players.length)
      .filter(
        (id) => !g.activeEvent?.ignore?.includes(id) ||
          (elephantMigrationCopies(g) && migrationOptOutAllowed(g)) ||
          (extendedElephantEvents(g) && key === "galactic-summit"),
      );
  g.pending = null;
  if (key === "ragnarok" && g.events.length) {
    g.roundLimit--;
    log(
      g,
      "Ragnarök: repeat the Event step now. The game is one round shorter.",
      null,
    );
    revealEvents(g);
    return;
  }
  if (key === "communist-decree" || key === "turtling") {
    for (const p of g.players.filter((p) => order.includes(p.id))) {
      p.reserve += p.credits;
      p.credits = 0;
    }
    log(g, `${CARD_MAP[event].title}: all Credits returned to Reserve.`, null);
    if (key === "communist-decree") {
      g.eventFlow!.rewards = order.map((owner) => ({
        owner,
        kind: "credits",
        amount: 3,
      }));
      grantEventRewards(g);
      return;
    }
  }
  if (["politics", "turtling", "famine"].includes(key)) {
    g.eventFlow!.queue = order;
    nextEventPlayer(g);
    return;
  }
  if (key === "technological-singularity") {
    const extra = shuffle(
      g,
      IMPLEMENTED_TECHS.filter(
        (id) =>
          !g.market.includes(id) &&
          !g.players.some((p) => p.tribe?.lionTech === id),
      ),
    ).slice(0, 4);
    g.market.push(...extra);
    notice(
      g,
      CARD_MAP[event].title,
      [
        extra.length
          ? `Added ${extra.map((id) => cardTitle(g,id)).join(", ")} to the Tech display.`
          : "All Techs are already in the display.",
      ],
      { kind: "eventRewards" },
    );
    return;
  }
  if (
    [
      "stealth-invasion",
      "all-your-base",
      "consolidation",
      "multicultural-tension",
      "vorsprung",
      "migration",
      "hive-mind",
      "capital-injection",
      "galactic-summit",
      "prophecy",
      "alliance",
    ].includes(key)
  ) {
    if (expanded(g)) {
      g.eventFlow!.queue = elephantMigrationCopies(g)
        ? order.flatMap((id) => [
            ...(id === g.activeEvent!.owner ? [id] : []),
            ...(g.activeEvent!.apply?.includes(id) ? [id] : []),
          ])
        : order.filter(
            (id) =>
              id === g.activeEvent!.owner || g.activeEvent!.apply?.includes(id),
          );
      nextEventPlayer(g);
    } else g.pending = { kind: "eventChoice", event };
    return;
  }
  notice(
    g,
    CARD_MAP[event].title,
    [
      key === "ragnarok"
        ? "The Event deck is empty; Ragnarök has no effect."
        : CARD_MAP[event].text,
    ],
    { kind: "eventRewards" },
  );
}
function chooseEventEffect(g: Game, choice: EventChoices) {
  requireRule(
    g.phase === "event" && g.pending?.kind === "eventChoice" && g.eventFlow,
    "No Event choice is pending.",
  );
  const event = g.pending.event,
    key = event.slice(6),
    p = player(g),
    flow = g.eventFlow;
  const label = CARD_MAP[event].title;
  if (choice.skip && !["politics", "famine", "prophecy"].includes(key)) {
    log(g, `${label}: declined the optional effect.`);
    nextEventPlayer(g);
    return;
  }
  if (key === "politics") {
    requireRule(
      ["move", "settle", "produce", "attack"].includes(choice.action!),
      "Choose the action slot to block.",
    );
    p.blockedAction = choice.action;
    log(
      g,
      `Politics: blocked ${choice.action!.toUpperCase()} for the upcoming round.`,
    );
    nextEventPlayer(g);
    return;
  }
  if (key === "famine") {
    const home = system(g, p.home!),
      total = sum(home.planets.map((planet) => planet.owners[p.id])),
      needed = Math.ceil(total / 2),
      selected = choice.ships ?? {};
    let count = 0;
    for (const [id, n] of Object.entries(selected)) {
      const planet = home.planets.find((planet) => planet.id === id);
      requireRule(
        planet && integer(n, rocketLimit(g)) <= planet.owners[p.id],
        "Select your own Settlements in your home system.",
      );
      planet.owners[p.id] -= n;
      count += n;
    }
    requireRule(
      count === needed,
      `Return exactly ${needed} Settlements to Reserve.`,
    );
    p.reserve += count;
    log(g, `Famine: returned ${count} home-system Settlements to Reserve.`);
    nextEventPlayer(g);
    return;
  }
  if (key === "stealth-invasion" || key === "turtling") {
    const selected = choice.ships ?? {},
      total = sum(Object.values(selected));
    integer(total, 3);
    for (const [id, n] of Object.entries(selected)) {
      const s = system(g, id);
      integer(n, 3);
      requireRule(
        !n || (s.revealed && (key !== "turtling" || id === p.home)),
        "Choose legal face-up systems for these Ships.",
      );
      if (n)
        flow.rewards.push({
          owner: p.id,
          kind: "ships",
          amount: n,
          system: id,
        });
    }
  } else if (key === "capital-injection") {
    flow.rewards.push({
      owner: p.id,
      kind: "credits",
      amount: integer(choice.amount ?? 10, 10),
    });
  } else if (key === "hive-mind") {
    for (const s of g.systems.filter((s) => s.revealed)) {
      const amount = s.planets.filter(
        (planet) =>
          !planet.blocked &&
          planet.owners[p.id] > 0 &&
          planet.owners.some((n, id) => id !== p.id && n > 0),
      ).length;
      if (amount)
        flow.rewards.push({ owner: p.id, kind: "ships", amount, system: s.id });
    }
  } else if (key === "all-your-base" || key === "consolidation") {
    const s = system(g, choice.system!);
    g.pending = null;
    startAction(g, key === "consolidation" ? "settle" : "move", s.id, event);
    return;
  } else if (key === "vorsprung") {
    requireRule(
      choice.tech && eventTechOptions(g).includes(choice.tech),
      "Choose an available Tech with Credit value up to 6; Sabotage cannot be claimed.",
    );
    g.pending = null;
    buy(g, choice.tech, false, undefined, undefined, true);
    return;
  } else if (key === "multicultural-tension") {
    const options = multiculturalTargets(g),
      target = revisedEventChoices(g)
        ? options.find((o) => o.system === choice.system)
        : options[0];
    requireRule(target, "Choose an opponent's home system for Multicultural Tension.");
    const s = system(g, target!.system),
      planet = s.planets.find((planet) => planet.home)!;
    if (settlementSpace(g, planet) > 0) {
      if (p.reserve) {
        g.pending = null;
        settlePlanet(g, s, planet, 1, "reserve", "event");
        return;
      }
      if (
        pauseReserve(
          g,
          p.id,
          label,
          1,
          1,
          { kind: "settlement", system: s.id, planet: planet.id },
          { kind: "eventRewards" },
        )
      )
        return;
      notice(g, "Reserve limit", [reserveWarning(label, 1, 0)], {
        kind: "eventRewards",
      });
      return;
    }
    log(g, revisedEventChoices(g)
      ? `${label}: no capacity remains on the selected opponent home planet.`
      : `${label}: no capacity remains on the home planet to your left.`);
  } else if (key === "galactic-summit") {
    const target = system(g, choice.system!);
    requireRule(
      !target.planets.some((planet) => planet.home),
      "Choose a non-home system.",
    );
    for (const other of g.players) {
      if (extendedElephantEvents(g) && g.activeEvent?.ignore?.includes(other.id)) continue;
      const total = sum(g.systems.map((s) => s.ships[other.id]));
      for (const s of g.systems) s.ships[other.id] = 0;
      target.ships[other.id] = total;
    }
    log(
      g,
      extendedElephantEvents(g) && g.activeEvent?.ignore?.length
        ? `${label}: relocated all unprotected Ships to ${nameOf(target)}. Elephant Ships stayed in place. This is not a MOVE INTO action.`
        : `${label}: relocated every Ship to ${nameOf(target)}. This is not a MOVE INTO action.`,
    );
  } else if (key === "migration") {
    const legacy = historicalMigration(g);
    const plan = migrationPlan(
      g,
      legacy ? [choice.system!] : (choice.systems ?? []),
      choice.settlements,
    );
    for (const target of plan.systems)
      for (const planet of target.planets)
        planet.owners = plan.placements[planet.id];
    log(
      g,
      legacy
        ? `${label}: redistributed Settlements within ${nameOf(plan.systems[0])}; ownership totals are unchanged.`
        : `${label}: redistributed Settlements across ${plan.systems.map(nameOf).join(" and ")}; ownership totals are unchanged.`,
    );
  } else if (key === "prophecy") {
    const selected = choice.planets ?? [];
    requireRule(
      selected.length <= Math.min(3, g.exploreBag.length) &&
        new Set(selected).size === selected.length,
      "Choose up to three available Explore tokens.",
    );
    const options = prophecyOptions(g),
      systems = new Set<string>();
    for (const id of selected) {
      const option = options.find((o) => o.planet === id);
      requireRule(
        option && !systems.has(option.system),
        "Choose empty planets, each in a different face-up system.",
      );
      systems.add(option.system);
      system(g, option.system).planets.find(
        (planet) => planet.id === id,
      )!.explore = g.exploreBag.pop()!;
    }
    for (const s of g.systems)
      for (const planet of s.planets)
        if (planet.explore) planet.exploreFaceUp = true;
    log(
      g,
      `${label}: added ${selected.length} Explore tokens and turned all board Explore tokens face-up. Apply a token only when its planet is settled.`,
    );
  } else if (key === "alliance") {
    const other = integer(choice.player ?? -1, g.players.length - 1);
    requireRule(other !== p.id, "Choose another player.");
    if (expanded(g)) (g.activeEvent!.allies ??= {})[p.id] = other;
    if (!expanded(g) || p.id === g.activeEvent!.owner)
      g.activeEvent!.ally = other;
    log(
      g,
      `${label}: ${player(g, other).name} cannot attack ${p.name} until this Event is discarded.`,
    );
  } else throw Error("Unknown Event choice.");
  grantEventRewards(g);
}

function revealEvents(g: Game) {
  if (g.activeEvent)
    log(
      g,
      `Discarded previous Event: ${CARD_MAP[g.activeEvent.id].title}.`,
      null,
    );
  g.activeEvent = null;
  g.eventFlow = null;
  for (const p of g.players) delete p.blockedAction;
  g.finalEconomy = g.events.length === 0;
  g.revealedEvents = g.finalEconomy ? [] : g.events.splice(0, 2);
  g.phase = "event";
  g.turn = g.first;
  g.auction = null;
  g.pending = null;
  if (g.revealedEvents.length) {
    g.eventHistory.push(g.revealedEvents.slice());
    if (g.config.events === "full") {
      g.auction = { bids: g.players.map(() => null), winner: null, paid: 0 };
      g.pending = { kind: "bid" };
      log(
        g,
        "Two Events revealed. Enter sealed bids in player order; only the winner pays. Zero bids are allowed.",
        null,
      );
    } else
      log(
        g,
        `Round tracker: ${g.events.length} Event cards remain. Effects and bids are disabled.`,
        null,
      );
  } else
    log(
      g,
      "The Event deck cannot draw another pair. Finish Tech purchases, then score.",
      null,
    );
}
function passFirst(g: Game) {
  const next = nextActive(g, g.first);
  log(g, `Passed first player to ${player(g, next).name}.`, null);
  nextRound(g);
}
export function reinforceAllowance(g: Game, id = g.turn) {
  return hasTech(g, id, "assembly-line") ? 4 : 3;
}
export function isFinalRound(g: Game) {
  return g.finalEconomy || g.round >= g.roundLimit;
}
export function reinforceCount(g: Game, id = g.turn) {
  return Math.min(player(g, id).reserve, reinforceAllowance(g, id));
}
function advanceAllocation(g: Game) {
  const next = nextActive(g, g.turn);
  if (wrapsPhase(g, g.turn, next)) {
    if (g.phase === "investments") revealEvents(g);
    else passFirst(g);
  } else {
    g.turn = next;
    skipEmptyAllocation(g);
  }
}
function skipEmptyAllocation(g: Game) {
  if (g.phase === "reinforce") {
    if (
      reinforceCount(g) === 0 &&
      pauseReserve(
        g,
        g.turn,
        "Reinforcements",
        reinforceAllowance(g),
        reinforceAllowance(g),
        { kind: "reinforce" },
        { kind: "allocationDone" },
      )
    )
      return;
    if (reinforceCount(g) === 0)
      notice(
        g,
        "Reserve empty",
        [reserveWarning("Reinforcements", reinforceAllowance(g), 0)],
        { kind: "allocationDone" },
      );
    return;
  }
  for (let i = 0; i < g.players.length; i++) {
    if (player(g).invested > 0) return;
    const next = nextActive(g, g.turn);
    if (wrapsPhase(g, g.turn, next)) {
      revealEvents(g);
      return;
    }
    g.turn = next;
  }
}
export function finishTechTurn(g: Game) {
  g.pending = null;
  if (g.phase === "homes" && g.expansion?.setupTech) {
    delete g.expansion.setupTech;
    nextTribeSetup(g);
    return;
  }
  if (g.phase === "event") {
    finishEvent(g);
    return;
  }
  const next = nextActive(g, g.turn);
  if (!wrapsPhase(g, g.turn, next)) {
    g.turn = next;
    return;
  }
  if (g.finalEconomy) {
    startEndgame(g);
    return;
  }
  g.phase = "reinforce";
  g.turn = g.first;
  skipEmptyAllocation(g);
}
function nextRound(g: Game) {
  g.round++;
  g.first = nextActive(g, g.first);
  delete g.forfeitCycle;
  g.turn = g.first;
  g.phase = "plan";
  for (const p of g.players) {
    if (p.forfeited) {
      p.unplaced = 0;
      continue;
    }
    p.used = p.blockedAction ? [p.blockedAction] : [];
    p.slotOwners = p.blockedAction ? { [p.blockedAction]: p.id } : {};
    p.investedActions = [];
    p.freeInvestments = [];
    p.unplaced = p.blockedAction ? 3 : 4;
  }
  g.disruptions = g.disruptions.filter((d) => d.round >= g.round);
  log(
    g,
    `Round ${g.round}: plan ${g.players.every((p) => p.blockedAction) ? "three" : "four"} action tokens each.`,
    null,
  );
}
export function resumeContinuation(g: Game, after: Continuation) {
  if (after.kind === "tribeIntro") nextTribeIntro(g);
  else if (after.kind === "tribeSetup") nextTribeSetup(g);
  else if (after.kind === "animalReward") beginAnimalReward(g, after);
  else if (after.kind === "animalReturn") {
    g.turn = after.turn;
    g.context = after.context;
    resumeContinuation(g, after.after);
  } else if (after.kind === "exploreReward") {
    const mink = g.players.find(
      (p) =>
        p.id !== after.owner && hasAnimal(g, p.id, "minks") && !p.forfeited,
    );
    if (after.gained && mink)
      beginAnimalReward(g, {
        kind: "animalReward",
        animal: "minks",
        owner: mink.id,
        after: after.after,
      });
    else resumeContinuation(g, after.after);
  } else if (after.kind === "eventRewards") grantEventRewards(g);
  else if (after.kind === "productionDone") finishAction(g);
  else if (after.kind === "insuranceNext")
    advanceActions(g, after.after, after.remaining);
  else if (after.kind === "beforeHooks") runBeforeHooks(g);
  else if (after.kind === "afterHooks") runAfterHooks(g);
  else if (after.kind === "actionDone") advanceActions(g, after.actor);
  else if (after.kind === "techDone") finishTechTurn(g);
  else if (after.kind === "allocationDone") advanceAllocation(g);
  else if (after.kind === "settlementNext")
    continueSettlement(g, system(g, after.system), after.resume);
  else {
    const s = system(g, after.system);
    place(
      g,
      s,
      s.planets.find((p) => p.id === after.planet)!,
      after.count,
      after.from,
      after.resume,
    );
  }
}

export function scoreGame(g: Game): Score[] {
  return g.players.map((p) => {
    const planets = sum(
      g.systems.map(
        (s) => s.planets.filter((planet) => planet.owners[p.id] > 0).length,
      ),
    );
    const systems = g.systems.filter((s) => s.ships[p.id] > 0).length;
    const objective =
      expanded(g) && g.phase === "finished" && objectiveProgress(g, p.id).met
        ? 3
        : 0;
    return {
      player: p.id,
      planets,
      systems,
      techs: p.techs.length,
      credits: p.credits,
      total: planets + systems + p.techs.length + objective,
      ...(expanded(g) ? { objective } : {}),
    };
  });
}
function startEndgame(g: Game) {
  g.endgameQueue = Array.from(
    { length: g.players.length },
    (_, i) => (g.first + i) % g.players.length,
  ).filter(
    (id) => !player(g, id).forfeited && hasTech(g, id, "eminent-domain"),
  );
  nextEndgame(g);
}
function nextEndgame(g: Game) {
  g.pending = null;
  g.context = null;
  const id = g.endgameQueue.shift();
  if (id === undefined) {
    finishGame(g);
    return;
  }
  g.phase = "endgame";
  g.turn = id;
  g.pending = { kind: "eminent" };
  log(
    g,
    "Eminent Domain: choose whether to perform a free SETTLE at home before scoring.",
  );
}
function finishGame(g: Game) {
  g.phase = "finished";
  g.pending = null;
  g.context = null;
  g.scores = scoreGame(g);
  const eligible = g.scores.filter((s) => !player(g, s.player).forfeited);
  const top = Math.max(...eligible.map((s) => s.total));
  const tied = eligible.filter((s) => s.total === top);
  const credits = Math.max(...tied.map((s) => s.credits));
  g.winners = tied.filter((s) => s.credits === credits).map((s) => s.player);
  log(
    g,
    `${g.winners.map((id) => player(g, id).name).join(" and ")} ${g.winners.length > 1 ? "share the victory" : "wins"}!`,
    null,
  );
}

function checkCarried(
  g: Game,
  sources: Record<string, number>,
  carried: MovePayload["carried"] = {},
) {
  for (const [origin, owners] of Object.entries(carried)) {
    const from = system(g, origin);
    let passengers = 0;
    for (const [raw, amount] of Object.entries(owners)) {
      const id = integer(Number(raw), g.players.length - 1);
      integer(amount, rocketLimit(g));
      requireRule(
        !amount || id !== g.turn,
        "Gravity Drive carries opponents, not your own Ships.",
      );
      requireRule(
        amount <= from.ships[id],
        "Not enough passenger Ships at their origin.",
      );
      passengers += amount;
    }
    requireRule(
      passengers <= (sources[origin] ?? 0),
      "Each incoming carrier can carry only one opponent Ship from the same origin.",
    );
    requireRule(
      !passengers || hasTech(g, g.turn, "gravity-drive"),
      "Gravity Drive is required to carry opponent Ships.",
    );
  }
}
export function movementLosses(
  g: Game,
  target: System,
  sources: Record<string, number>,
  carried: MovePayload["carried"] = {},
  requested?: MovePayload["passengerLosses"],
) {
  const incoming = sum(Object.values(sources)),
    passengers = Array(g.players.length).fill(0) as number[];
  for (const owners of Object.values(carried))
    for (const [raw, amount] of Object.entries(owners)) {
      const id = integer(Number(raw), g.players.length - 1);
      passengers[id] += integer(amount, rocketLimit(g));
    }
  const total = Math.min(incoming + sum(passengers), blackHoles(target));
  const lost = Array(g.players.length).fill(0) as number[];
  if (requested) {
    for (const [raw, amount] of Object.entries(requested)) {
      const id = integer(Number(raw), g.players.length - 1);
      lost[id] = integer(amount, rocketLimit(g));
      requireRule(
        lost[id] <= passengers[id],
        "You cannot lose more passenger Ships than are being carried.",
      );
    }
  } else {
    let left = total;
    for (let id = 0; id < passengers.length; id++) {
      lost[id] = Math.min(left, passengers[id]);
      left -= lost[id];
    }
  }
  const own = total - sum(lost);
  requireRule(
    own >= 0 && own <= incoming,
    "Choose black-hole casualties from the incoming carrier and passenger Ships.",
  );
  return { total, own, passengers: lost, carried: passengers, incoming };
}
function moveShips(
  g: Game,
  target: System,
  sources: Record<string, number>,
  requireEntry?: string[],
  carried: MovePayload["carried"] = {},
  passengerLosses?: MovePayload["passengerLosses"],
) {
  let incoming = 0;
  for (const [id, raw] of Object.entries(sources)) {
    const n = integer(raw, rocketLimit(g)),
      from = system(g, id);
    requireRule(
      n <= from.ships[g.turn],
      "Not enough Ships in an origin system.",
    );
    if (n)
      requireRule(
        canMove(g, g.turn, from, target),
        "An origin is not connected by a legal movement route.",
      );
    incoming += n;
  }
  if (requireEntry)
    requireRule(
      requireEntry.some((id) => (sources[id] ?? 0) > 0),
      "At least one Ship must finish entering through the exploration route.",
    );
  checkCarried(g, sources, carried);
  const losses = movementLosses(g, target, sources, carried, passengerLosses);
  for (const [id, n] of Object.entries(sources))
    system(g, id).ships[g.turn] -= n;
  for (const [id, owners] of Object.entries(carried))
    for (const [owner, n] of Object.entries(owners))
      system(g, id).ships[Number(owner)] -= n;
  target.ships[g.turn] += incoming - losses.own;
  player(g).credits += losses.own;
  for (let id = 0; id < g.players.length; id++) {
    target.ships[id] += losses.carried[id] - losses.passengers[id];
    player(g, id).credits += losses.passengers[id];
  }
  log(
    g,
    `Moved ${incoming} Ship${incoming === 1 ? "" : "s"} into ${nameOf(target)}${losses.total ? `; ${losses.total} lost to black holes and returned as Credits` : ""}.`,
  );
  if (sum(losses.carried))
    log(
      g,
      `Gravity Drive: carried ${sum(losses.carried)} opponent Ships; ${losses.own} own and ${sum(losses.passengers)} passenger Ships lost on entry.`,
    );
  finishAction(g);
}
function beginMove(
  g: Game,
  target: System,
  sources: Record<string, number>,
  reveal = false,
  carried: MovePayload["carried"] = {},
  passengerLosses?: MovePayload["passengerLosses"],
) {
  let incoming = 0;
  for (const [id, raw] of Object.entries(sources)) {
    const n = integer(raw, rocketLimit(g));
    const from = system(g, id);
    requireRule(
      n <= from.ships[g.turn] && (!n || canMove(g, g.turn, from, target)),
      "Select Ships with a legal entry route.",
    );
    incoming += n;
  }
  checkCarried(g, sources, carried);
  if (target.revealed || (!incoming && !reveal)) {
    moveShips(g, target, sources, undefined, carried, passengerLosses);
    return;
  }
  ensureSizeThree(g, target);
  const candidates = g.systems.filter(
    (s) => s.ships[g.turn] > 0 && canMove(g, g.turn, s, target),
  );
  const rotations = reveal
    ? [
        ...new Set(
          candidates.flatMap((s) =>
            legalOrientations(g, target.id, { [s.id]: 1 }),
          ),
        ),
      ].sort((a, b) => a - b)
    : legalOrientations(g, target.id, sources);
  requireRule(
    rotations.length,
    "No legal orientation preserves the entry route and board connectivity.",
  );
  target.revealed = true;
  for (const p of target.planets)
    if (p.capacity === 2) p.explore = g.exploreBag.pop() ?? null;
  g.pending = {
    kind: "orient",
    system: target.id,
    sources,
    rotations,
    ...(Object.keys(carried).length ? { carried } : {}),
    entrySources: reveal
      ? candidates.map((s) => s.id)
      : Object.keys(sources).filter((id) => sources[id] > 0),
  };
  log(
    g,
    `Explored ${nameOf(target)}. Choose its orientation; this reveal cannot be undone.`,
  );
}

function continueSettlement(g: Game, s: System, resume: SettlementResume) {
  if (resume === "animal") {
    resumeContinuation(g, g.expansion!.returns.pop()!);
    return;
  }
  if (resume === "rapid") {
    runAfterHooks(g);
    return;
  }
  if (resume === "event") {
    finishEvent(g);
    return;
  } else if (resume === "genesis") {
    finishTechTurn(g);
    return;
  }
  if (g.context?.settlementQueue) {
    resolveSettlementQueue(g, s);
    return;
  }
  if (
    s.revealed &&
    s.ships[g.turn] > 0 &&
    (s.planets.some((p) => settlementSpace(g, p) > 0) || canSoylent(g, s))
  )
    g.pending = { kind: "settle", system: s.id };
  else finishAction(g);
}
function replacementPlacements(
  g: Game,
  s: System,
  replacements: Replacements = {},
  reserved: SettlementPlacement[] = [],
  additions: Record<string, number> = {},
): SettlementPlacement[] {
  return Object.entries(replacements)
    .map(([id, targets]) => {
      const planet = s.planets.find((p) => p.id === id);
      requireRule(planet, "Choose a planet in the active system.");
      let count = 0;
      for (const [raw, amount] of Object.entries(targets)) {
        const owner = integer(Number(raw), g.players.length - 1);
        integer(amount, rocketLimit(g));
        const fixed = sum(
          reserved
            .filter((p) => p.planet === id)
            .map((p) => p.replace?.[raw] ?? 0),
        );
        requireRule(
          !amount || owner !== g.turn,
          "Soylent Green replaces opponents' Settlements, not yours.",
        );
        requireRule(
          amount <= planet.owners[owner] - fixed,
          "Other committed replacements must remain allocated.",
        );
        count += amount;
      }
      requireRule(
        !count || canSoylent(g, s, g.turn, additions),
        "Soylent Green requires every unblocked planet in this system to be full.",
      );
      return { planet: id, count, replace: targets };
    })
    .filter((p) => p.count > 0);
}
function replaceSettlements(
  g: Game,
  s: System,
  planet: Planet,
  targets: Record<string, number>,
) {
  const count = sum(Object.values(targets));
  replacementPlacements(g, s, { [planet.id]: targets });
  requireRule(
    count <= s.ships[g.turn],
    "Not enough Ships for these replacements.",
  );
  for (const [raw, n] of Object.entries(targets)) {
    const owner = Number(raw);
    planet.owners[owner] -= n;
    player(g, owner).credits += n;
  }
  s.ships[g.turn] -= count;
  planet.owners[g.turn] += count;
  log(
    g,
    `Soylent Green: replaced ${count} opposing Settlements in ${nameOf(s)}; removed rockets returned as their owners' Credits.`,
  );
}
function resolveSettlementQueue(g: Game, s: System) {
  const next = g.context?.settlementQueue?.shift();
  if (!next) {
    finishAction(g);
    return;
  }
  const planet = s.planets.find((p) => p.id === next.planet)!;
  if (next.replace) {
    g.context!.replacement = next.replace;
    settlePlanet(g, s, planet, next.count, "ships", "settle");
  } else if (next.count > settlementSpace(g, planet))
    place(g, s, planet, next.count, "ships", "settle");
  else settlePlanet(g, s, planet, next.count, "ships", "settle");
}
function beginSettlementBatch(
  g: Game,
  s: System,
  placements: Record<string, number>,
  replacements: Replacements = {},
) {
  let total = 0;
  const queue = Object.entries(placements)
    .map(([id, raw]) => {
      const count = integer(raw, rocketLimit(g)),
        planet = s.planets.find((p) => p.id === id);
      requireRule(
        planet && count <= settlementSpace(g, planet),
        "Choose Settlements that fit a planet in this system.",
      );
      total += count;
      return { planet: id, count };
    })
    .filter((p) => p.count > 0);
  const replace = replacementPlacements(
    g,
    s,
    replacements,
    [],
    Object.fromEntries(queue.map((p) => [p.planet, p.count])),
  );
  total += sum(replace.map((p) => p.count));
  requireRule(
    total <= s.ships[g.turn],
    "Not enough Ships for these Settlements.",
  );
  requireRule(
    s.revealed || total === 0,
    "Explore this system before settling hidden planets.",
  );
  requireRule(g.context?.kind === "settle", "No SETTLE is active.");
  g.context.settlementQueue = [...queue, ...replace];
  resolveSettlementQueue(g, s);
}
function place(
  g: Game,
  s: System,
  planet: Planet,
  count: number,
  from: "ships" | "reserve",
  resume: SettlementResume,
) {
  if (from === "ships" && resume === "settle" && g.context?.replacement) {
    replaceSettlements(g, s, planet, g.context.replacement);
    delete g.context.replacement;
    continueSettlement(g, s, resume);
    return;
  }
  const available = from === "ships" ? s.ships[g.turn] : player(g).reserve,
    room = settlementSpace(g, planet),
    actual = Math.min(count, room, available);
  if (from === "ships") s.ships[g.turn] -= actual;
  else player(g).reserve -= actual;
  planet.owners[g.turn] += actual;
  log(
    g,
    `Placed ${actual} Settlement${actual === 1 ? "" : "s"} on a planet in ${nameOf(s)}.`,
  );
  if (from === "ships" && resume === "settle" && actual < count) {
    g.pending = {
      kind: "redistribute",
      system: s.id,
      amount: count - actual,
      resume,
    };
    log(
      g,
      `${count - actual} committed Settlement${count - actual === 1 ? "" : "s"} no longer fit. Choose another planet or keep those rockets as Ships; other committed placements stay fixed.`,
    );
    return;
  }
  if (from === "reserve" && actual < Math.min(count, room)) {
    const label =
      resume === "event"
        ? `${CARD_MAP[g.eventFlow!.event].title} Settlement`
        : "Genesis Settlement";
    if (
      pauseReserve(
        g,
        g.turn,
        label,
        Math.min(count, room),
        Math.min(count, room) - actual,
        { kind: "settlement", system: s.id, planet: planet.id },
        { kind: "settlementNext", system: s.id, resume },
      )
    )
      return;
    notice(
      g,
      "Reserve limit",
      [reserveWarning(label, Math.min(count, room), available)],
      { kind: "settlementNext", system: s.id, resume },
    );
    return;
  }
  continueSettlement(g, s, resume);
}
export function settlePlanet(
  g: Game,
  s: System,
  planet: Planet,
  count: number,
  from: "ships" | "reserve",
  resume: SettlementResume,
) {
  integer(count, rocketLimit(g));
  requireRule(
    count > 0 &&
      (count <= settlementSpace(g, planet) ||
        (resume === "settle" && Boolean(g.context?.replacement))),
    "Choose a number that fits this planet.",
  );
  requireRule(
    count <= (from === "ships" ? s.ships[g.turn] : player(g).reserve),
    "Not enough rockets to settle.",
  );
  const effect = planet.explore;
  planet.explore = null;
  if (effect) {
    if (effect === "otherShips" || effect === "otherSettlement") {
      log(
        g,
        `Explore token revealed: choose another player to receive ${effect === "otherShips" ? "up to 2 Ships here" : "1 Settlement on this planet"}.`,
      );
      g.pending = {
        kind: "explore",
        system: s.id,
        planet: planet.id,
        effect,
        resume,
        count,
        from,
      };
      return;
    }
    const messages: string[] = [];
    let gainedCredits = false;
    if (effect === "blackHole") {
      s.extraHoles++;
      messages.push(
        "A black hole is added to this system. Existing Ships are unharmed.",
      );
    } else {
      const wanted = Number(effect.slice(-1)),
        available = player(g).reserve,
        amount = Math.min(available, wanted);
      gainedCredits = amount > 0;
      player(g).reserve -= amount;
      player(g).credits += amount;
      messages.push(
        `+${wanted} Credits: gained ${amount} Credit${amount === 1 ? "" : "s"} from Reserve.`,
      );
      if (
        amount < wanted &&
        pauseReserve(
          g,
          g.turn,
          "Explore Credits",
          wanted,
          wanted - amount,
          { kind: "credits" },
          expanded(g)
            ? {
                kind: "exploreReward",
                owner: g.turn,
                gained: amount > 0,
                after: {
                  kind: "place",
                  system: s.id,
                  planet: planet.id,
                  count,
                  from,
                  resume,
                },
              }
            : {
                kind: "place",
                system: s.id,
                planet: planet.id,
                count,
                from,
                resume,
              },
          messages,
        )
      ) {
        messages.forEach((message) =>
          log(g, `Explore token revealed: ${message}`),
        );
        return;
      }
      if (amount < wanted)
        messages.push(reserveWarning("Explore Credits", wanted, available));
    }
    messages.forEach((m) => log(g, `Explore token revealed: ${m}`));
    const after: Continuation = {
      kind: "place",
      system: s.id,
      planet: planet.id,
      count,
      from,
      resume,
    };
    notice(
      g,
      "Explore result",
      messages,
      expanded(g) && effect !== "blackHole"
        ? { kind: "exploreReward", owner: g.turn, gained: gainedCredits, after }
        : after,
    );
    return;
  }
  place(g, s, planet, count, from, resume);
}

function attack(g: Game, s: System, payload: AttackPayload) {
  const n = integer(payload.sacrifice, rocketLimit(g));
  requireRule(
    n <= ordinaryShips(g, g.turn, s.id),
    "Sparkly Ships cannot attack; choose ordinary Ships to sacrifice.",
  );
  let ships = 0,
    settlements = 0;
  for (const [id, raw] of Object.entries(payload.ships)) {
    const target = integer(Number(id), g.players.length - 1);
    const amount = integer(raw, rocketLimit(g));
    requireRule(
      !amount || attackTargetAllowed(g, g.turn, target, "ships"),
      "You cannot attack your own Ships.",
    );
    requireRule(
      amount <= ordinaryShips(g, target, s.id),
      "Sparkly Ships are protected from ATTACK.",
    );
    ships += amount;
  }
  for (const [pid, targets] of Object.entries(payload.settlements)) {
    const planet = s.planets.find((p) => p.id === pid);
    requireRule(planet, "Unknown target planet.");
    for (const [id, raw] of Object.entries(targets)) {
      const target = integer(Number(id), g.players.length - 1);
      const amount = integer(raw, rocketLimit(g));
      requireRule(
        !amount ||
          (attackTargetAllowed(g, g.turn, target, "settlements") &&
            planet.owners[g.turn] === 0),
        "You cannot attack Settlements on a planet you share.",
      );
      requireRule(
        amount <=
          planet.owners[target] -
            sparklyAt(player(g, target), `settlements:${planet.id}`),
        "Sparkly Settlements are protected from ATTACK.",
      );
      requireRule(
        !amount ||
          !patrolBlocks(g, s, target, payload.ships[String(target)] ?? 0),
        "Patrol protects these Settlements until all that player's Ships are eliminated, including Ships targeted in this attack.",
      );
      settlements += amount;
    }
  }
  requireRule(
    attackCost(g, ships, settlements) <= n,
    hasTech(g, g.turn, "death-sun")
      ? "These targets exceed the destruction allowed by Death Sun and the sacrificed Ships."
      : "Each sacrificed Ship destroys two Ships OR one Settlement.",
  );
  if (expanded(g) && g.context)
    g.context.attacked = g.players
      .filter(
        (p) =>
          p.id !== g.turn &&
          ((payload.ships[String(p.id)] ?? 0) > 0 ||
            Object.values(payload.settlements).some(
              (targets) => (targets[String(p.id)] ?? 0) > 0,
            )),
      )
      .map((p) => p.id);
  s.ships[g.turn] -= n;
  player(g).credits += n;
  for (const [id, amount] of Object.entries(payload.ships)) {
    s.ships[Number(id)] -= amount;
    player(g, Number(id)).credits += amount;
  }
  for (const [pid, targets] of Object.entries(payload.settlements)) {
    const planet = s.planets.find((p) => p.id === pid)!;
    for (const [id, amount] of Object.entries(targets)) {
      planet.owners[Number(id)] -= amount;
      player(g, Number(id)).credits += amount;
    }
  }
  log(
    g,
    `Sacrificed ${n} Ships; destroyed ${ships} opposing Ships and ${settlements} Settlements. All casualties become Credits.`,
  );
  finishAction(g);
}
export function patrolBlocks(
  g: Game,
  s: System,
  target: number,
  shipsTargeted = 0,
) {
  return hasTech(g, target, "patrol") && s.ships[target] > shipsTargeted;
}

export function featureOptions(
  g: Game,
  tech: string,
): { system: string; planet?: string; edge?: number }[] {
  const options: { system: string; planet?: string; edge?: number }[] = [];
  if (tech === "tech.rapid-advance") {
    if (g.pending?.kind === "rapid") {
      const s = system(g, g.pending.system);
      if (s.revealed && s.ships[g.turn] > 0)
        for (const p of s.planets)
          if (settlementSpace(g, p) > 0)
            options.push({ system: s.id, planet: p.id });
    }
    return options;
  }
  if (tech === "tech.disruptor" && isFinalRound(g)) return options;
  for (const s of g.systems) {
    if (tech === "tech.disruptor") {
      if (
        !g.disruptions.some(
          (d) =>
            d.round === (g.phase === "homes" ? g.round : g.round + 1) &&
            d.system === s.id,
        )
      )
        options.push({ system: s.id });
      continue;
    }
    if (!s.revealed) continue;
    if (tech === "tech.genesis" && player(g).reserve > 0)
      for (const p of s.planets) {
        if (!p.blocked && sum(p.owners) === 0)
          options.push({ system: s.id, planet: p.id });
      }
    if (tech === "tech.planet-killer" && !g.features.blackHole)
      for (const p of s.planets) {
        if (!p.home && !p.blocked) options.push({ system: s.id, planet: p.id });
      }
    if (tech === "tech.artificial-warp" && !g.features.warp)
      options.push({ system: s.id });
    if (tech === "tech.planet-nine" && !g.features.planet)
      options.push({ system: s.id });
    if (tech === "tech.kessler-syndrome" && !g.features.asteroid)
      for (let edge = 0; edge < 6; edge++) {
        if (edges(s).includes(edge)) continue;
        const copy = boardWithSystem(g, {
          ...s,
          extraEdges: [...s.extraEdges, edge],
        });
        if (boardConnected(copy)) options.push({ system: s.id, edge });
      }
  }
  return options;
}
function buy(
  g: Game,
  tech: string | null,
  fullPrice = false,
  value?: number,
  sabotageTarget?: { player: number; tech: string },
  free = false,
) {
  if (!tech) {
    log(g, "Passed the Tech purchase.");
    finishTechTurn(g);
    return;
  }
  const reason = purchaseReason(
    g,
    tech,
    g.turn,
    fullPrice,
    value,
    sabotageTarget,
    free,
  );
  requireRule(!reason, reason ?? "Cannot buy Tech.");
  const p = player(g);
  if (tech === "tech.sabotage")
    requireRule(
      sabotageTarget &&
        sabotageTargets(g).some(
          (t) =>
            t.player === sabotageTarget.player &&
            t.tech === sabotageTarget.tech &&
            Number(CARD_MAP[t.tech].cost) <= value!,
        ),
      "Choose a legal opposing Tech within the undiscounted Sabotage value.",
    );
  const cost = free
    ? 0
    : purchaseCost(
        g,
        tech,
        g.turn,
        fullPrice,
        value,
        tech === "tech.sabotage"
          ? Number(CARD_MAP[sabotageTarget!.tech].cost)
          : 0,
      );
  p.credits -= cost;
  p.reserve += cost - 1;
  p.techs.push(tech);
  log(g, `Bought ${cardTitle(g,tech)} for ${cost} Credits.`);
  if (tech === "tech.sabotage") {
    const target = player(g, sabotageTarget!.player);
    target.techs.splice(target.techs.indexOf(sabotageTarget!.tech), 1);
    target.reserve++;
    log(
      g,
      `Sabotage: undiscounted value ${value}; removed ${cardTitle(g,sabotageTarget!.tech)} from ${target.name}. Its ownership rocket returned to their Reserve.`,
    );
  }
  if (tech === "tech.disruptor" && isFinalRound(g))
    log(
      g,
      "Disruptor has no effect in the last round; its ownership still scores 1 point.",
    );
  acquireTechEffect(g, tech);
}
export function acquireTechEffect(g: Game, tech: string) {
  const options = !hasTech(g, g.turn, tech.slice(5))
    ? []
    : featureOptions(g, tech);
  if (tech === "tech.genesis" && options.length)
    g.pending = { kind: "genesis" };
  else if (
    [
      "tech.artificial-warp",
      "tech.kessler-syndrome",
      "tech.planet-killer",
      "tech.planet-nine",
      "tech.disruptor",
    ].includes(tech) &&
    options.length
  )
    g.pending = { kind: "feature", tech, optional: tech !== "tech.disruptor" };
  else finishTechTurn(g);
}
function chooseFeature(
  g: Game,
  command: Extract<Command, { type: "feature" }>,
) {
  const pending = g.pending;
  requireRule(
    pending?.kind === "feature" || pending?.kind === "genesis",
    "There is no feature to place.",
  );
  if (command.skip) {
    requireRule(
      pending.kind === "feature" && pending.optional,
      "This choice is required.",
    );
    finishTechTurn(g);
    return;
  }
  const tech = pending.kind === "genesis" ? "tech.genesis" : pending.tech;
  const valid = featureOptions(g, tech).some(
    (o) =>
      o.system === command.system &&
      o.planet === command.planet &&
      o.edge === command.edge,
  );
  requireRule(
    valid && command.system,
    "Choose one of the legal feature locations.",
  );
  const s = system(g, command.system);
  if (tech === "tech.genesis") {
    settlePlanet(
      g,
      s,
      s.planets.find((p) => p.id === command.planet)!,
      1,
      "reserve",
      "genesis",
    );
    return;
  }
  if (tech === "tech.disruptor")
    g.disruptions.push({
      owner: g.turn,
      system: s.id,
      round: g.phase === "homes" ? g.round : g.round + 1,
    });
  if (tech === "tech.artificial-warp") {
    s.extraWarp = true;
    g.features.warp = true;
  }
  if (tech === "tech.kessler-syndrome") {
    s.extraEdges.push(command.edge!);
    g.features.asteroid = true;
  }
  if (tech === "tech.planet-killer") {
    const planet = s.planets.find((p) => p.id === command.planet)!;
    for (const p of g.players) {
      p.credits += planet.owners[p.id];
      planet.owners[p.id] = 0;
    }
    planet.blocked = true;
    s.extraHoles++;
    g.features.blackHole = true;
  }
  if (tech === "tech.planet-nine") {
    const warp = warpPosition(s);
    const { x, y } = findOpenSpace(s, 0.18, 0.156, [
      ...blackHolePositions(s).map((p) => ({
        ...p,
        radiusX: p.radius / Math.sqrt(3) / 100,
        radiusY: p.radius / 200,
      })),
      ...(warp
        ? [
            {
              ...warp,
              radiusX: WARP_WIDTH / 2 / Math.sqrt(3) / 100,
              radiusY: WARP_HEIGHT / 400,
            },
          ]
        : []),
    ]);
    s.planets.push({
      id: `${s.id}.extra`,
      capacity: 1,
      home: false,
      owners: Array(g.players.length).fill(0),
      x,
      y,
      blocked: false,
      explore: null,
    });
    g.features.planet = true;
  }
  log(
    g,
    tech === "tech.disruptor" && earthFirstOverridesDisruptor(g, g.turn, s.id)
      ? `Earth First overrides Disruptor in ${nameOf(s)}. This opponent home system will not be blocked.`
      : `${CARD_MAP[tech].title}: placed its effect in ${nameOf(s)}.`,
  );
  finishTechTurn(g);
}

function settleBids(g: Game, after: number) {
  const auction = g.auction!;
  const order = g.players
    .map((_, i) => (g.first + i) % g.players.length)
    .filter((id) => !player(g, id).forfeited);
  if (order.every((id) => auction.bids[id] !== null)) {
    const highest = Math.max(...order.map((id) => auction.bids[id]!));
    const winner = order.find((id) => auction.bids[id] === highest)!;
    auction.winner = winner;
    auction.paid = highest;
    player(g, winner).credits -= highest;
    player(g, winner).reserve += highest;
    log(
      g,
      `Bids revealed: ${order.map((id) => `${player(g, id).name} ${auction.bids[id]}`).join(" · ")}. ${player(g, winner).name} wins and returns ${highest} Credits to Reserve.`,
      null,
    );
    g.turn = winner;
    g.pending = { kind: "eventSelect" };
  } else {
    for (let step = 1; step <= g.players.length; step++) {
      const id = (after + step) % g.players.length;
      if (!player(g, id).forfeited && auction.bids[id] === null) {
        g.turn = id;
        return;
      }
    }
  }
}

function forfeitPlayer(g: Game, id: number) {
  integer(id, g.players.length - 1);
  const removed = player(g, id);
  requireRule(!removed.forfeited, "This player has already been removed.");
  if (g.first === id) {
    if (
      !g.forfeitCycle ||
      g.forfeitCycle.round !== g.round ||
      g.forfeitCycle.phase !== g.phase
    )
      g.forfeitCycle = { round: g.round, phase: g.phase, first: g.first };
    removed.forfeited = true;
    g.first = nextActive(g, id);
  } else removed.forfeited = true;
  removed.unplaced = 0;
  for (const s of g.systems)
    s.tokens = s.tokens.filter((owner) => owner !== id);
  g.endgameQueue = g.endgameQueue.filter((owner) => owner !== id);
  if (g.pending?.kind === "filibuster")
    g.pending.remaining = g.pending.remaining.filter((owner) => owner !== id);
  log(
    g,
    `${removed.name} forfeited. Their unresolved action tokens were removed; their other pieces and resources remain.`,
    null,
  );
  const active = activePlayerIds(g);
  if (active.length === 1) {
    delete g.simultaneous;
    g.phase = "finished";
    g.turn = active[0];
    g.pending = null;
    g.context = null;
    g.eventFlow = null;
    g.endgameQueue = [];
    g.scores = scoreGame(g);
    g.winners = active;
    g.endReason = "last_player_remaining";
    log(
      g,
      `${player(g, active[0]).name} wins as the last player remaining. Position scores are a snapshot, not the basis of this victory.`,
      null,
    );
    return;
  }
  if (g.pending?.kind === "bid") {
    g.auction!.bids[id] = null;
    settleBids(g, (g.first + g.players.length - 1) % g.players.length);
    return;
  }
  if (g.simultaneous && g.phase === "actions") {
    forfeitSimultaneous(g, id);
    if (g.turn === id && g.pending?.kind === "insurance")
      nextSimultaneousInsurance(g, simultaneousHooks);
    return;
  }
  if (g.turn !== id) return;
  if (g.pending?.kind === "insurance") {
    const { after, remaining } = g.pending;
    advanceActions(g, after, remaining);
    return;
  }
  if (g.pending) return; // A necessary choice keeps its owner; the server delegates it.
  if (g.phase === "homes") {
    return; // Home assignment is mandatory and is delegated on their behalf.
  } else if (g.phase === "plan") {
    if (g.players.every((p) => p.unplaced === 0)) finishPlanning(g);
    else
      do {
        g.turn = nextActive(g, g.turn);
      } while (!player(g).unplaced);
  } else if (g.phase === "actions") advanceActions(g, id);
  else if (g.phase === "investments" || g.phase === "reinforce")
    advanceAllocation(g);
  else if (g.phase === "tech") finishTechTurn(g);
}

export function applyCommand(
  state: Game,
  actor: number,
  command: Command,
  expectedRevision = state.revision,
): Game {
  requireRule(
    expectedRevision === state.revision,
    "The game changed. Refresh your choices.",
  );
  requireRule(
    ((actor === state.turn &&
      (!state.simultaneous || command.type === "forfeit")) ||
      simultaneousOwners(state).includes(actor) ||
      (command.type === "simDependency" &&
        canDeclareDependency(state, actor)) ||
      (command.type === "simPower" &&
        state.simultaneous?.stage === "resolve" &&
        Boolean(state.simultaneous.frames[actor]) &&
        !state.simultaneous.frames[actor].started &&
        !state.simultaneous.frames[actor].done) ||
      command.type === "returnCredits" ||
      (command.type === "bid" &&
        state.pending?.kind === "bid" &&
        !player(state, actor).forfeited)) &&
      state.phase !== "finished",
    "It is not this player’s turn.",
  );
  command = clone(command);
  const rawGame = clone(state);
  const inventory = expanded(rawGame) ? traceRockets(rawGame, command) : null;
  const g = inventory?.game ?? rawGame;
  const focused =
    command.type !== "forfeit" &&
    state.pending?.kind !== "sparkly" &&
    state.simultaneous?.stage === "resolve" &&
    simultaneousOwners(state).includes(actor)
      ? simultaneousFrameOwner(state, actor)
      : null;
  const wave = state.simultaneous?.wave;
  if (focused !== null) {
    const view = actionView(g, actor);
    g.turn = view.turn;
    g.pending = view.pending;
    g.context = view.context;
  }
  const p = player(g, actor);
  if (g.pending?.kind === "sparkly" && command.type === "forfeit")
    chooseSparkly(g, { ...g.players[g.pending.owner].sparkly });
  requireRule(
    state.pending?.kind !== "sparkly" ||
      command.type === "sparkly" ||
      command.type === "forfeit",
    "Choose your sparkly rockets first.",
  );
  if (command.type === "sparkly") chooseSparkly(g, command.placements);
  else if (handleSimultaneousCommand(g, actor, command, simultaneousHooks)) {
    /* Shared reveal/selection protocol. */
  } else if (command.type === "forfeit") forfeitPlayer(g, command.player);
  else if (command.type === "bid") {
    requireRule(
      g.phase === "event" &&
        g.pending?.kind === "bid" &&
        g.auction &&
        g.auction.bids[actor] === null,
      "No sealed bid is due from this player.",
    );
    const amount = integer(command.amount, rocketLimit(g));
    requireRule(amount <= p.credits, "A bid cannot exceed your Credits.");
    g.auction.bids[actor] = amount;
    log(g, "Sealed bid committed.", actor);
    settleBids(g, actor);
  } else if (command.type === "selectEvent") selectEvent(g, command.event);
  else if (command.type === "eventChoice") chooseEventEffect(g, command);
  else if (command.type === "animal") {
    handleAnimalCommand(g, command);
  } else if (command.type === "scramble") {
    requireRule(
      g.pending?.kind === "scrambler" && eventIs(g, "scrambler", actor),
      "No Scrambler decision is pending.",
    );
    if (!command.skip) {
      const target = system(g, command.system!);
      requireRule(target.tokens.length > 0, "Choose a nonempty stack.");
      target.tokens.reverse();
      log(g, `Scrambler: flipped the stack in ${nameOf(target)}.`);
    } else log(g, "Scrambler: declined to flip a stack.");
    g.pending = null;
    if (expanded(g)) nextScrambler(g);
    else startActions(g);
  } else if (command.type === "completeReserve") {
    requireRule(
      g.pending?.kind === "reserve",
      "No Reserve recovery is pending.",
    );
    const pending = g.pending;
    const amount = Math.min(
      player(g, pending.owner).reserve,
      pending.remaining,
    );
    if (pending.effect.kind === "reinforce")
      for (const n of Object.values(command.ships ?? {}))
        integer(n, rocketLimit(g));
    if (pending.effect.kind === "production")
      integer(command.credits ?? pending.effect.credits, pending.remaining);
    const selected =
      pending.effect.kind === "reinforce"
        ? sum(
            Object.values(
              command.ships ?? { [player(g, pending.owner).home!]: amount },
            ),
          )
        : amount;
    if (selected > 0) useRecoveredReserve(g, command);
    if (g.pending === pending) finishReserve(g);
  } else if (command.type === "useReserve") useRecoveredReserve(g, command);
  else if (command.type === "finishReserve") finishReserve(g);
  else if (command.type === "returnCredits") {
    requireRule(
      hasTech(g, actor, "flexible-economy"),
      "Flexible Economy is required to return Credits.",
    );
    const n = integer(command.count, rocketLimit(g));
    requireRule(
      n > 0 &&
        n <=
          p.credits -
            (g.pending?.kind === "bid" ? (g.auction?.bids[actor] ?? 0) : 0),
      "Choose available Credits to return to Reserve.",
    );
    p.credits -= n;
    p.reserve += n;
    log(g, `Flexible Economy: returned ${n} Credits to Reserve.`, actor);
  } else if (command.type === "home") {
    requireRule(
      g.phase === "homes" && !g.pending,
      "Choose homes during setup.",
    );
    const s = system(g, command.system);
    const home = s.planets.find((p) => p.home);
    requireRule(
      !(
        hasAnimal(g, actor, "dolphins") &&
        g.players.length === 7 &&
        s.q === 0 &&
        s.r === 0
      ),
      "Dolphins must choose a home system on the edge of the board. The central Adams system has no space for the Dolphin System to border only your home.",
    );
    requireRule(
      s.revealed &&
        home &&
        !g.players.some((p) => p.home === s.id) &&
        (!expanded(g) || legalHomeSystems(g, actor).some((t) => t.id === s.id)),
      "Choose an unclaimed home system.",
    );
    placeStartingPieces(g, p, s);
    log(g, `Chose ${nameOf(s)} as home.`);
    if (g.players.every((p) => p.home)) {
      if (expanded(g)) beginTribeSetup(g);
      else {
        g.phase = "plan";
        g.turn = g.first;
      }
    } else {
      do {
        g.turn = (g.turn + 1) % g.players.length;
      } while (player(g).home);
    }
  } else if (command.type === "plan") {
    requireRule(
      g.phase === "plan" && !g.pending && p.unplaced > 0,
      "Place one token during PLAN.",
    );
    const s = system(g, command.system);
    requireRule(canPlan(g, s), planReason(g, s) ?? "Placement is blocked.");
    s.tokens.push(p.id);
    p.unplaced--;
    log(g, `Placed an action chip in ${nameOf(s)}.`);
    if (g.players.every((p) => p.unplaced === 0)) finishPlanning(g);
    else {
      do {
        g.turn = (g.turn + 1) % g.players.length;
      } while (player(g).forfeited || player(g).unplaced === 0);
    }
  } else if (command.type === "planPass") {
    requireRule(
      g.phase === "plan" &&
        !g.pending &&
        p.unplaced > 0 &&
        hasTech(g, actor, "strategic-stall") &&
        p.stalledRound !== g.round,
      "Strategic Stall permits one PLAN pass per round.",
    );
    p.stalledRound = g.round;
    log(g, "Strategic Stall: passed without placing an action token.");
    do {
      g.turn = (g.turn + 1) % g.players.length;
    } while (player(g).forfeited || player(g).unplaced === 0);
  } else if (command.type === "filibuster") {
    requireRule(
      g.pending?.kind === "filibuster",
      "No Filibuster decision is pending.",
    );
    const remaining = g.pending.remaining.filter(
      (id) => !player(g, id).forfeited,
    );
    if (!command.skip) {
      const s = system(g, command.system!);
      const index = integer(command.index ?? -1, s.tokens.length - 1);
      requireRule(
        s.tokens[index] === actor,
        "Choose one of your own action tokens.",
      );
      s.tokens.splice(index, 1);
      s.tokens.push(actor);
      log(g, `Filibuster: moved your token to the top of ${nameOf(s)}.`);
    } else log(g, "Filibuster: declined to move a token.");
    if (remaining.length) {
      g.turn = remaining[0];
      g.pending = { kind: "filibuster", remaining: remaining.slice(1) };
    } else finishPlanEffects(g);
  } else if (command.type === "insurance") {
    requireRule(
      g.pending?.kind === "insurance",
      "No Compensation reward is pending.",
    );
    const after = g.pending.after,
      remaining = g.pending.remaining;
    requireRule(
      historicalTechRules(g) || g.systems.some((s) => s.tokens.includes(actor)),
      "Compensation applies only while you still have action tokens on the board.",
    );
    if (command.system)
      requireRule(
        (!historicalTechRules(g) && command.system === p.home) ||
          system(g, command.system).planets.some((p) => p.owners[actor] > 0),
        "Compensation Ships need your home system or a system with one of your Settlements.",
      );
    if (p.reserve > 0) {
      p.reserve--;
      if (command.system) system(g, command.system).ships[actor]++;
      else p.credits++;
      log(
        g,
        `${cardTitle(g,"tech.insurance")}: gained 1 ${command.system ? `Ship in ${nameOf(system(g, command.system))}` : "Credit"} from Reserve.`,
      );
      advanceActions(g, after, remaining);
    } else if (
      pauseReserve(
        g,
        actor,
        cardTitle(g,"tech.insurance"),
        1,
        1,
        command.system
          ? { kind: "ships", system: command.system }
          : { kind: "credits" },
        { kind: "insuranceNext", after, remaining },
      )
    ) {
      // The skipped-turn reward resumes only after recovery is completed or declined.
    } else
      notice(g, "Reserve empty", [reserveWarning(cardTitle(g,"tech.insurance"), 1, 0)], {
        kind: "insuranceNext",
        after,
        remaining,
      });
  } else if (command.type === "eminent") {
    requireRule(
      g.phase === "endgame" && g.pending?.kind === "eminent",
      "No Eminent Domain decision is pending.",
    );
    g.pending = null;
    if (command.use) startAction(g, "settle", p.home!, "tech.eminent-domain");
    else {
      log(g, "Eminent Domain: declined the free home SETTLE.");
      nextEndgame(g);
    }
  } else if (command.type === "orderAfter") {
    requireRule(
      g.pending?.kind === "afterOrder" && g.context?.kind === "move",
      "No after-MOVE ordering choice is pending.",
    );
    const index = g.context.afterHooks!.indexOf(command.tech);
    requireRule(index >= 0, "Choose a pending after-MOVE effect.");
    g.context.afterHooks!.splice(index, 1);
    g.context.afterHooks!.unshift(command.tech);
    g.context.afterOrderChosen = true;
    runAfterHooks(g);
  } else if (command.type === "mercenaries") {
    requireRule(
      g.pending?.kind === "mercenaries",
      "No Mercenaries effect is pending.",
    );
    const n = integer(command.count, 3),
      s = system(g, g.pending.system);
    requireRule(n <= p.credits, "Mercenaries converts existing Credits only.");
    p.credits -= n;
    s.ships[actor] += n;
    log(g, `Mercenaries: converted ${n} Credits into Ships in ${nameOf(s)}.`);
    runAfterHooks(g);
  } else if (command.type === "resolve") {
    requireRule(
      g.phase === "actions" && !g.pending,
      "Resolve an available action token.",
    );
    const s = system(g, command.system);
    const simultaneous = g.simultaneous;
    const reserved =
      simultaneous?.stage === "resolve" ? simultaneous.choices[actor] : null;
    requireRule(
      !simultaneous?.frames[actor]?.choosePower,
      "Choose whether to use your Chameleon power first.",
    );
    requireRule(
      !simultaneous?.frames[actor]?.chooseAction,
      "Choose the performed action for Flexibility first.",
    );
    requireRule(
      reserved
        ? reserved.system === s.id && !simultaneous!.frames[actor].started
        : !simultaneous && eligibleTokens(g, actor).some((o) => o.id === s.id),
      "Resolve your revealed action, or lock a secret choice before resolving it.",
    );
    const slot = command.slot ?? command.action;
    requireRule(
      command.action === slot ||
        eventIs(g, "flexibility", actor) ||
        Boolean(reserved?.power) ||
        Boolean(
          hasAnimal(g, actor, "chameleons") &&
            command.power?.action === command.action,
        ),
      "Only the Flexibility selector may use a different action from the chosen slot.",
    );
    requireRule(
      command.invest || !forcedInvestment(g, command.action),
      "The active Event requires this action to be Invested.",
    );
    requireRule(
      ACTION_ORDER.includes(command.action) &&
        ACTION_ORDER.includes(slot) &&
        (reserved
          ? reserved.slot === slot && reserved.action === command.action
          : !p.used.includes(slot)),
      "Choose an unused action slot.",
    );
    if (reserved) simultaneous!.frames[actor].started = true;
    else {
      const tokenOwner = s.tokens.pop()!;
      p.used.push(slot);
      (p.slotOwners ??= {})[slot] = tokenOwner;
    }
    g.context = {
      actor,
      system: s.id,
      kind: command.action,
      slot,
      bank: Boolean(command.bank),
    };
    if (command.invest) {
      if (!investRocket(g, slot, false, false, { kind: "actionDone", actor }))
        advanceActions(g, actor);
    } else
      startAction(
        g,
        command.action,
        s.id,
        undefined,
        reserved?.power ? { ...command, power: reserved.power } : command,
      );
  } else if (command.type === "act") {
    requireRule(
      g.pending?.kind === "action" && g.context,
      "No action effect is waiting for choices.",
    );
    g.context.bank = Boolean(command.bank);
    resolveActionBody(g, command);
  } else if (command.type === "rapid") {
    requireRule(
      g.pending?.kind === "rapid" && g.context,
      "No Rapid Advance choice is pending.",
    );
    const active = system(g, g.pending.system);
    g.pending = null;
    if (command.skip) {
      log(g, "Rapid Advance: declined the direct conversion.");
      runAfterHooks(g);
    } else {
      const planet = active.planets.find((p) => p.id === command.planet);
      requireRule(
        planet && active.ships[g.turn] > 0 && settlementSpace(g, planet) > 0,
        "Choose a legal planet for the direct conversion.",
      );
      log(
        g,
        "Rapid Advance: convert one Ship directly; this is not a SETTLE action.",
      );
      settlePlanet(g, active, planet, 1, "ships", "rapid");
    }
  } else if (command.type === "orient") {
    requireRule(
      g.pending?.kind === "orient" &&
        g.pending.rotations.includes(command.rotation),
      "Choose a legal orientation.",
    );
    const pending = g.pending;
    const s = system(g, pending.system);
    s.rotation = command.rotation;
    g.pending = {
      kind: "move",
      system: s.id,
      sources: pending.sources,
      ...(pending.carried ? { carried: pending.carried } : {}),
      entrySources: (
        pending.entrySources ??
        Object.keys(pending.sources).filter((id) => pending.sources[id] > 0)
      ).filter((id) => canMove(g, g.turn, system(g, id), s)),
    };
    log(g, `Oriented ${nameOf(s)} to ${command.rotation * 60} degrees.`);
  } else if (command.type === "move") {
    requireRule(g.pending?.kind === "move", "No explored movement is pending.");
    moveShips(
      g,
      system(g, g.pending.system),
      command.sources,
      g.pending.entrySources,
      command.carried,
      command.passengerLosses,
    );
  } else if (command.type === "settle") {
    requireRule(g.pending?.kind === "settle", "No SETTLE is pending.");
    const s = system(g, g.pending.system);
    const planet = s.planets.find((p) => p.id === command.planet);
    requireRule(planet, "Choose a planet in the active system.");
    settlePlanet(g, s, planet, command.count, "ships", "settle");
  } else if (command.type === "finishSettle") {
    requireRule(g.pending?.kind === "settle", "No SETTLE is pending.");
    finishAction(g);
  } else if (command.type === "settleBatch") {
    requireRule(g.pending?.kind === "settle", "No SETTLE is pending.");
    beginSettlementBatch(
      g,
      system(g, g.pending.system),
      command.settlements,
      command.replacements,
    );
  } else if (command.type === "continueEvent") {
    requireRule(
      g.phase === "event" && !g.pending && (!g.activeEvent || g.finalEconomy),
      "No Event step is awaiting acknowledgement.",
    );
    g.phase = "tech";
    g.turn = g.first;
  } else if (command.type === "acknowledge") {
    requireRule(
      g.pending?.kind === "ack",
      "There is no outcome awaiting acknowledgement.",
    );
    const after = g.pending.after;
    g.pending = null;
    resumeContinuation(g, after);
  } else if (command.type === "redistribute") {
    requireRule(
      g.pending?.kind === "redistribute",
      "No displaced Settlements need allocation.",
    );
    const pending = g.pending,
      s = system(g, pending.system),
      queue = g.context?.settlementQueue ?? [];
    const kept = integer(command.ships, rocketLimit(g));
    let allocated = 0;
    const extra = Object.entries(command.settlements)
      .map(([id, raw]) => {
        const count = integer(raw, rocketLimit(g)),
          p = s.planets.find((p) => p.id === id),
          reserved = sum(
            queue
              .filter((p) => p.planet === id && !p.replace)
              .map((p) => p.count),
          );
        requireRule(
          p && count <= Math.max(0, settlementSpace(g, p) - reserved),
          "Other committed Settlements must remain allocated.",
        );
        allocated += count;
        return { planet: id, count };
      })
      .filter((p) => p.count > 0);
    const additions: Record<string, number> = {};
    for (const p of [...queue, ...extra].filter((p) => !("replace" in p)))
      additions[p.planet] = (additions[p.planet] ?? 0) + p.count;
    const replacements = replacementPlacements(
      g,
      s,
      command.replacements,
      queue,
      additions,
    );
    allocated += sum(replacements.map((p) => p.count));
    requireRule(
      kept + allocated === pending.amount,
      "Allocate every displaced rocket as a Settlement or keep it as a Ship.",
    );
    requireRule(
      allocated + sum(queue.map((p) => p.count)) <= s.ships[g.turn],
      "Other committed Settlements must remain allocated.",
    );
    requireRule(g.context, "No settlement action is active.");
    g.context.settlementQueue = [
      ...queue.filter((p) => !p.replace),
      ...extra,
      ...queue.filter((p) => p.replace),
      ...replacements,
    ];
    log(
      g,
      `Reallocated ${allocated} displaced Settlement${allocated === 1 ? "" : "s"}; kept ${kept} as Ships. Other committed placements remain fixed.`,
    );
    continueSettlement(g, s, pending.resume);
  } else if (command.type === "nextRound") {
    requireRule(
      g.phase === "pass" && !g.pending,
      "Finish Economy before passing first player.",
    );
    nextRound(g);
  } else if (command.type === "explore") {
    requireRule(g.pending?.kind === "explore", "No Explore choice is pending.");
    const pending = g.pending as Extract<
      NonNullable<Game["pending"]>,
      { kind: "explore" }
    >;
    integer(command.recipient, g.players.length - 1);
    requireRule(command.recipient !== actor, "Choose another player.");
    const other = player(g, command.recipient);
    const checkReserve = reserveChecksApply(g, other.id);
    const s = system(g, pending.system);
    const planet = s.planets.find((p) => p.id === pending.planet)!;
    if (pending.effect === "otherShips") {
      const amount = Math.min(2, other.reserve);
      other.reserve -= amount;
      s.ships[other.id] += amount;
      log(
        g,
        !amount && !checkReserve
          ? `Explore result: the gift for ${other.name} failed because their Reserve was empty.`
          : `Explore result: ${other.name} received ${amount} Ship${amount === 1 ? "" : "s"} in ${nameOf(s)}.`,
      );
      if (
        amount < 2 &&
        checkReserve &&
        pauseReserve(
          g,
          other.id,
          `${other.name}'s Explore Ships`,
          2,
          2 - amount,
          { kind: "ships", system: s.id },
          {
            kind: "place",
            system: s.id,
            planet: planet.id,
            count: pending.count,
            from: pending.from,
            resume: pending.resume,
          },
        )
      ) {
        // Keep the active player's committed Settlement waiting for the recipient's reward.
      } else if (amount < 2 && checkReserve) {
        notice(
          g,
          "Reserve limit",
          [reserveWarning(`${other.name}'s Explore Ships`, 2, amount)],
          {
            kind: "place",
            system: s.id,
            planet: planet.id,
            count: pending.count,
            from: pending.from,
            resume: pending.resume,
          },
        );
      } else place(g, s, planet, pending.count, pending.from, pending.resume);
    } else {
      const amount = Math.min(
        1,
        other.reserve,
        settlementSpace(g, planet, other.id),
      );
      other.reserve -= amount;
      planet.owners[other.id] += amount;
      log(
        g,
        !amount && !other.reserve && !checkReserve
          ? `Explore result: the gift for ${other.name} failed because their Reserve was empty.`
          : `Explore result: ${other.name} received ${amount} Settlement${amount === 1 ? "" : "s"} on this planet.`,
      );
      if (
        amount < 1 &&
        checkReserve &&
        other.reserve === 0 &&
        settlementSpace(g, planet, other.id) > 0 &&
        pauseReserve(
          g,
          other.id,
          `${other.name}'s Explore Settlement`,
          1,
          1,
          { kind: "settlement", system: s.id, planet: planet.id },
          {
            kind: "place",
            system: s.id,
            planet: planet.id,
            count: pending.count,
            from: pending.from,
            resume: pending.resume,
          },
        )
      ) {
        // The reward still occupies its space before the original Settlement resumes.
      } else if (
        amount < 1 &&
        checkReserve &&
        other.reserve === 0 &&
        (legacyRules(g) || settlementSpace(g, planet, other.id) > 0)
      ) {
        notice(
          g,
          "Reserve empty",
          [reserveWarning(`${other.name}'s Explore Settlement`, 1, 0)],
          {
            kind: "place",
            system: s.id,
            planet: planet.id,
            count: pending.count,
            from: pending.from,
            resume: pending.resume,
          },
        );
      } else place(g, s, planet, pending.count, pending.from, pending.resume);
    }
  } else if (command.type === "allocate") {
    requireRule(
      !g.pending && (g.phase === "investments" || g.phase === "reinforce"),
      "No supply allocation is pending.",
    );
    const available = p.reserve;
    const amount = g.phase === "investments" ? p.invested : reinforceCount(g);
    const credits = integer(command.credits, rocketLimit(g));
    requireRule(
      g.phase === "investments" || credits === 0,
      "Reinforcements must be Ships.",
    );
    const legal = new Set(
      (g.phase === "reinforce"
        ? reinforcementSystems(g)
        : availableSystems(g)
      ).map((s) => s.id),
    );
    let shipTotal = 0;
    for (const [id, raw] of Object.entries(command.ships)) {
      const n = integer(raw, rocketLimit(g));
      requireRule(
        !n || legal.has(id),
        "Place Ships at home or where you have a Settlement.",
      );
      shipTotal += n;
    }
    requireRule(
      g.phase === "investments"
        ? credits + shipTotal === amount
        : shipTotal <= amount,
      "Allocate the invested rockets, or up to the reinforcement allowance.",
    );
    if (g.phase === "investments") p.invested = 0;
    else p.reserve -= shipTotal;
    p.credits += credits;
    for (const [id, n] of Object.entries(command.ships))
      if (n) system(g, id).ships[p.id] += n;
    log(g, `Allocated ${credits} Credits and ${shipTotal} Ships.`);
    if (
      g.phase === "reinforce" &&
      available < reinforceAllowance(g) &&
      pauseReserve(
        g,
        p.id,
        "Reinforcements",
        reinforceAllowance(g),
        reinforceAllowance(g) - shipTotal,
        { kind: "reinforce" },
        { kind: "allocationDone" },
      )
    ) {
      // Already allocated Ships remain fixed; top-ups use only the remaining allowance.
    } else if (g.phase === "reinforce" && available < reinforceAllowance(g))
      notice(
        g,
        "Reserve limit",
        [reserveWarning("Reinforcements", reinforceAllowance(g), available)],
        { kind: "allocationDone" },
      );
    else advanceAllocation(g);
  } else if (command.type === "buy") {
    requireRule(g.phase === "tech" && !g.pending, "Buy during the Tech step.");
    buy(
      g,
      command.tech,
      Boolean(command.fullPrice),
      command.value,
      command.target,
    );
  } else if (command.type === "feature") chooseFeature(g, command);
  else throw new Error("Unknown game command.");
  if (
    focused !== null &&
    g.simultaneous &&
    g.simultaneous.wave === wave &&
    g.simultaneous.stage === "resolve"
  ) {
    const frame = g.simultaneous.frames[focused];
    frame.pending = g.pending;
    frame.context = g.context;
    frame.version++;
  }
  advanceSimultaneous(g, simultaneousHooks);
  inventory?.finish?.();
  if (expanded(g)) reconcileSparkly(state, rawGame, command, inventory?.flow);
  g.commands.push({ actor, command: clone(command) });
  g.revision++;
  applyCurrentSimultaneousRules(g);
  applyConfirmedTechRules(g);
  applyActiveReserveRules(g);
  if (g.phase !== "finished")
    g.decisions.push({
      player:
        state.simultaneous || g.simultaneous || command.type === "returnCredits"
          ? actor
          : g.turn,
      revision: g.revision,
    });
  assertInvariants(g);
  return rawGame;
}

export function sinceLastDecision(g: Game, viewer = g.turn) {
  const visits = g.decisions.filter((d) => d.player === viewer);
  const start = visits.length > 1 ? visits[visits.length - 2].revision : 0;
  return g.log.filter((l) => l.revision > start && l.revision <= g.revision);
}

/** Replay saved commands with the recorded historical-rule boundary. */
export function replayGame(
  record: Pick<
    Game,
    | "players"
    | "seed"
    | "config"
    | "commands"
    | "legacyRulesUntil"
    | "reserveRecoveryFrom"
    | "confirmedTechRulesFrom"
    | "activeReserveChecksFrom"
    | "simultaneousAttackOrderFrom"
    | "migrationRulesFrom"
    | "simultaneousFlowFrom"
  > &
    Partial<Pick<Game, "initialEventCards" | "content">>,
): Game {
  let game = initializeGame(
    record.players.length,
    record.seed,
    record.players.map((p) => p.name),
    record.config,
    record.initialEventCards,
    record.config.edition === "expansion" &&
      record.config.dolphinArtwork !== "three-planets",
    record.config.edition === "expansion" &&
      record.config.dolphinPlacement !== "random",
    record.config.edition === "expansion"
      ? (record.content ??
          (record.config.dolphinArtwork === "three-planets"
            ? FOURTH_EXPANSION_CONTENT
            : record.config.dolphinArtwork === "two-planets"
              ? THIRD_EXPANSION_CONTENT
              : LEGACY_EXPANSION_CONTENT))
      : record.content ?? LEGACY_BASE_CONTENT,
  );
  game.legacyRulesUntil = integer(
    record.legacyRulesUntil,
    record.commands.length,
  );
  game.reserveRecoveryFrom = integer(
    record.reserveRecoveryFrom,
    record.commands.length,
  );
  game.confirmedTechRulesFrom = integer(
    record.confirmedTechRulesFrom,
    record.commands.length,
  );
  game.activeReserveChecksFrom = integer(
    record.activeReserveChecksFrom,
    record.commands.length,
  );
  if (record.simultaneousAttackOrderFrom === undefined)
    delete game.simultaneousAttackOrderFrom;
  else
    game.simultaneousAttackOrderFrom = integer(
      record.simultaneousAttackOrderFrom,
      record.commands.length,
    );
  if (record.migrationRulesFrom !== undefined)
    game.migrationRulesFrom = integer(
      record.migrationRulesFrom,
      record.commands.length,
    );
  if (record.simultaneousFlowFrom !== undefined)
    game.simultaneousFlowFrom = integer(
      record.simultaneousFlowFrom,
      record.commands.length,
    );
  for (const { actor, command } of record.commands)
    game = applyCommand(game, actor, command);
  return game;
}

export function assertInvariants(g: Game) {
  assertSimultaneous(g);
  requireRule(
    expanded(g)
      ? g.schema === EXPANSION_SCHEMA &&
          ((g.engine === EXPANSION_ENGINE_VERSION &&
            g.content === EXPANSION_CONTENT) ||
            (g.engine === ELEVENTH_EXPANSION_ENGINE && g.content === ELEVENTH_EXPANSION_CONTENT) ||
            (g.engine === TENTH_EXPANSION_ENGINE && g.content === TENTH_EXPANSION_CONTENT) ||
            (g.engine === NINTH_EXPANSION_ENGINE &&
              g.content === NINTH_EXPANSION_CONTENT) ||
            (g.engine === EIGHTH_EXPANSION_ENGINE &&
              g.content === EIGHTH_EXPANSION_CONTENT) ||
            (g.engine === SEVENTH_EXPANSION_ENGINE &&
              g.content === SEVENTH_EXPANSION_CONTENT) ||
            (g.engine === SIXTH_EXPANSION_ENGINE &&
              g.content === SIXTH_EXPANSION_CONTENT) ||
            (g.engine === FIFTH_EXPANSION_ENGINE &&
              g.content === FIFTH_EXPANSION_CONTENT) ||
            (g.engine === FOURTH_EXPANSION_ENGINE &&
              g.content === FOURTH_EXPANSION_CONTENT) ||
            (g.engine === THIRD_EXPANSION_ENGINE &&
              g.content === THIRD_EXPANSION_CONTENT) ||
            (g.engine === PREVIOUS_EXPANSION_ENGINE &&
              g.content === PREVIOUS_EXPANSION_CONTENT) ||
            (g.engine === LEGACY_EXPANSION_ENGINE &&
              g.content === LEGACY_EXPANSION_CONTENT))
      : g.schema === GAME_SCHEMA &&
          ((g.engine === ENGINE_VERSION && g.content === GAME_CONTENT) ||
           (g.engine === LEGACY_BASE_ENGINE && g.content === LEGACY_BASE_CONTENT)),
    "Unsupported saved-game version.",
  );
  requireRule(
    g.players.length >= 2 &&
      g.players.length <= 7 &&
      Number.isInteger(g.turn) &&
      g.turn >= 0 &&
      g.turn < g.players.length,
    "Invalid player count or turn.",
  );
  requireRule(
    [
      "homes",
      "plan",
      "actions",
      "investments",
      "event",
      "tech",
      "reinforce",
      "pass",
      "finished",
      "endgame",
    ].includes(g.phase),
    "Invalid game phase.",
  );
  requireRule(
    g.config &&
      Object.prototype.hasOwnProperty.call(TECH_PRESETS, g.config.techPreset) &&
      ["standard", "five-tech-chain"].includes(g.config.scenario) &&
      (g.config.edition === undefined ||
        ["base", "expansion"].includes(g.config.edition)) &&
      (g.config.actionMode === undefined ||
        ["normal", "simultaneous"].includes(g.config.actionMode)) &&
      (g.config.homeSystems === undefined ||
        ["normal", "symmetrical"].includes(g.config.homeSystems)) &&
      ["simpler", "foresight-test", "full"].includes(g.config.events ?? "") &&
      (g.config.eventBatch === undefined ||
        g.config.eventBatch === "standard" ||
        (g.config.events === "full" &&
          Object.prototype.hasOwnProperty.call(
            EVENT_BATCHES,
            g.config.eventBatch,
          ))),
    "Invalid game setup variables.",
  );
  if (g.config.computerPlayers !== undefined)
    requireRule(
      Array.isArray(g.config.computerPlayers) &&
        new Set(g.config.computerPlayers).size ===
          g.config.computerPlayers.length &&
        g.config.computerPlayers.every(
          (id) => Number.isInteger(id) && id >= 0 && id < g.players.length,
        ),
      "Choose valid, distinct computer-controlled seats.",
    );
  if (g.config.ultronComputerPlayers !== undefined)
    requireRule(
      Array.isArray(g.config.ultronComputerPlayers) &&
        new Set(g.config.ultronComputerPlayers).size ===
          g.config.ultronComputerPlayers.length &&
        g.config.ultronComputerPlayers.every(
          (id) =>
            g.config.computerPlayers?.includes(id) &&
            !g.config.harderComputerPlayers?.includes(id),
        ),
      "Ultron seats must be distinct computer-controlled seats, separate from Skynet.",
    );
  if (g.config.harderComputerPlayers !== undefined)
    requireRule(
      Array.isArray(g.config.harderComputerPlayers) &&
        new Set(g.config.harderComputerPlayers).size ===
          g.config.harderComputerPlayers.length &&
        g.config.harderComputerPlayers.every((id) =>
          g.config.computerPlayers?.includes(id),
        ),
      "Harder computer seats must be distinct computer-controlled seats.",
    );
  requireRule(
    g.market.length >= 10 &&
      g.market.length <= 30 &&
      new Set(g.market).size === g.market.length &&
      g.market.every((id) => IMPLEMENTED_TECHS.includes(id)),
    "Invalid Tech display.",
  );
  requireRule(
    g.config.events !== "simpler" || !g.market.includes("tech.foresight"),
    "Foresight is excluded with simpler Events.",
  );
  requireRule(
    Array.isArray(g.endgameQueue) &&
      new Set(g.endgameQueue).size === g.endgameQueue.length &&
      g.endgameQueue.every(
        (id) => Number.isInteger(id) && id >= 0 && id < g.players.length,
      ),
    "Invalid endgame queue.",
  );
  if (g.pending?.kind === "filibuster")
    requireRule(
      g.phase === "plan" &&
        g.pending.remaining.every(
          (id) => Number.isInteger(id) && id >= 0 && id < g.players.length,
        ),
      "Invalid Filibuster checkpoint.",
    );
  if (g.pending?.kind === "insurance")
    requireRule(
      g.phase === "actions" &&
        !g.context &&
        g.pending.after === g.turn &&
        Number.isInteger(g.pending.remaining) &&
        g.pending.remaining >= 0 &&
        g.pending.remaining < g.players.length,
      "Invalid Compensation checkpoint.",
    );
  if (g.pending?.kind === "eminent")
    requireRule(
      g.phase === "endgame" && !g.context,
      "Invalid Eminent Domain checkpoint.",
    );
  if (g.pending?.kind === "mercenaries" || g.pending?.kind === "afterOrder")
    requireRule(
      g.context?.kind === "move" && g.context.system === g.pending.system,
      "Invalid after-MOVE checkpoint.",
    );
  if (g.pending?.kind === "action")
    requireRule(
      g.context?.kind === g.pending.action &&
        g.context.system === g.pending.system,
      "Invalid action checkpoint.",
    );
  let context = g.context,
    depth = 0;
  while (context) {
    requireRule(
      ++depth <= (expanded(g) ? 32 : 8) &&
        context.actor === g.turn &&
        ["move", "settle", "produce", "attack"].includes(context.kind) &&
        (context.source === undefined ||
          IMPLEMENTED_TECHS.includes(context.source) ||
          ["event.all-your-base", "event.consolidation"].includes(
            context.source,
          )) &&
        g.systems.some((s) => s.id === context!.system),
      "Invalid action chain.",
    );
    context = context.parent ?? null;
  }
  const eventCard = (id: string) => CARD_MAP[id]?.type === "event";
  requireRule(
    [8, 10].includes(g.initialEventCards) &&
      (g.players.length <= 3
        ? g.initialEventCards === 10
        : g.initialEventCards === 8 ||
          (g.config.eventBatch && g.config.eventBatch !== "standard")),
    "Invalid initial Event count.",
  );
  requireRule(
    Array.isArray(g.events) &&
      g.events.length % 2 === 0 &&
      g.events.length <= g.initialEventCards &&
      g.events.every(eventCard) &&
      new Set(g.events).size === g.events.length,
    "Invalid Event draw pile.",
  );
  requireRule(
    Number.isInteger(g.roundLimit) &&
      g.roundLimit >= 1 &&
      g.roundLimit <= g.initialEventCards / 2 + 1 &&
      Array.isArray(g.eventSelections),
    "Invalid Event history or round limit.",
  );
  if (g.activeEvent)
    requireRule(
      g.config.events === "full" &&
        eventCard(g.activeEvent.id) &&
        Number.isInteger(g.activeEvent.owner) &&
        g.players[g.activeEvent.owner] &&
        (g.activeEvent.ally === undefined ||
          (g.players[g.activeEvent.ally] &&
            g.activeEvent.ally !== g.activeEvent.owner)),
      "Invalid active Event.",
    );
  if (g.auction) {
    const a = g.auction;
    requireRule(
      g.config.events === "full" &&
        a.bids.length === g.players.length &&
        a.bids.every(
          (n) =>
            n === null ||
            (Number.isInteger(n) && n >= 0 && n <= rocketLimit(g)),
        ) &&
        Number.isInteger(a.paid) &&
        a.paid >= 0 &&
        a.paid <= rocketLimit(g),
      "Invalid sealed auction.",
    );
    if (a.winner !== null)
      requireRule(
        a.bids.every((n, id) => n !== null || player(g, id).forfeited) &&
          Number.isInteger(a.winner) &&
          g.players[a.winner] &&
          a.paid === a.bids[a.winner] &&
          a.paid === Math.max(...(a.bids as number[])),
        "Invalid auction winner.",
      );
  }
  if (g.pending?.kind === "bid")
    requireRule(
      g.phase === "event" &&
        g.auction?.winner === null &&
        g.auction.bids[g.turn] === null &&
        g.auction.bids.every(
          (n, id) => n === null || n <= player(g, id).credits,
        ),
      "Invalid private bidding checkpoint.",
    );
  if (g.pending?.kind === "eventSelect")
    requireRule(
      g.phase === "event" &&
        g.auction?.winner === g.turn &&
        g.revealedEvents.length === 2,
      "Invalid Event selection checkpoint.",
    );
  if (g.eventFlow)
    requireRule(
      g.phase === "event" &&
        g.activeEvent?.id === g.eventFlow.event &&
        g.eventFlow.queue.every((id) => Number.isInteger(id) && g.players[id]),
      "Invalid Event effect continuation.",
    );
  if (g.pending?.kind === "eventChoice")
    requireRule(
      g.phase === "event" && g.eventFlow?.event === g.pending.event,
      "Invalid Event decision checkpoint.",
    );
  if (g.pending?.kind === "scrambler")
    requireRule(
      g.phase === "plan" && eventIs(g, "scrambler", g.turn),
      "Invalid Scrambler checkpoint.",
    );
  integer(g.revision, Number.MAX_SAFE_INTEGER);
  integer(g.legacyRulesUntil, Number.MAX_SAFE_INTEGER);
  integer(g.reserveRecoveryFrom, Number.MAX_SAFE_INTEGER);
  integer(g.confirmedTechRulesFrom, Number.MAX_SAFE_INTEGER);
  integer(g.activeReserveChecksFrom, Number.MAX_SAFE_INTEGER);
  if (g.simultaneousFlowFrom !== undefined)
    integer(g.simultaneousFlowFrom, Number.MAX_SAFE_INTEGER);
  if (g.migrationRulesFrom !== undefined)
    integer(g.migrationRulesFrom, Number.MAX_SAFE_INTEGER);
  if (g.simultaneousAttackOrderFrom !== undefined)
    integer(g.simultaneousAttackOrderFrom, Number.MAX_SAFE_INTEGER);
  if (g.pending?.kind === "reserve") {
    const recovery = g.pending;
    requireRule(
      Number.isInteger(recovery.owner) &&
        recovery.owner >= 0 &&
        recovery.owner < g.players.length &&
        reserveChecksApply(g, recovery.owner) &&
        hasTech(g, recovery.owner, "flexible-economy") &&
        Number.isInteger(recovery.total) &&
        recovery.total > 0 &&
        recovery.total <= rocketLimit(g) &&
        Number.isInteger(recovery.remaining) &&
        recovery.remaining > 0 &&
        recovery.remaining <= recovery.total,
      "Invalid Reserve recovery checkpoint.",
    );
    if (recovery.effect.kind === "production")
      integer(recovery.effect.credits, recovery.remaining);
  }
  integer(g.round, 6);
  integer(g.first, g.players.length - 1);
  requireRule(
    Array.isArray(g.decisions) &&
      g.decisions.every(
        (d, i) =>
          Number.isInteger(d.player) &&
          d.player >= 0 &&
          d.player < g.players.length &&
          Number.isInteger(d.revision) &&
          d.revision >= 0 &&
          d.revision <= g.revision &&
          (!i || d.revision >= g.decisions[i - 1].revision),
      ),
    "Invalid decision history.",
  );
  requireRule(
    Array.isArray(g.commands) && g.commands.length === g.revision,
    "Invalid saved command history.",
  );
  requireRule(
    g.systems.length ===
      (g.players.length >= 6 ? 13 : g.players.length * 2) +
        (expanded(g)
          ? g.systems.filter((s) => s.role === "dolphin").length
          : 0),
    "Invalid board size.",
  );
  if (
    g.config.homeSystems === "symmetrical" &&
    g.expansion?.stage !== "intro"
  ) {
    const homes = g.systems.filter((s) => s.role === "home");
    requireRule(
      (g.phase !== "homes" || expanded(g)) &&
        homes.length === Math.min(g.players.length, 6) &&
        homes.every(
          (s, i) =>
            s.template === "system.mirror" && s.name === `Mirror ${i + 1}`,
        ) &&
        new Set(g.players.map((p) => p.home)).size === g.players.length &&
        g.players.every((p) =>
          g.systems.some(
            (s) => s.id === p.home && s.planets.some((planet) => planet.home),
          ),
        ),
      "Symmetrical homes must have distinct automatic assignments.",
    );
  }
  if (expanded(g)) {
    requireRule(
      Boolean(g.expansion) &&
        new Set(g.players.map((p) => p.tribe?.objective)).size ===
          g.players.length &&
        new Set(g.players.map((p) => p.tribe?.animal)).size ===
          g.players.length,
      "Expansion cards must be dealt without replacement.",
    );
  }
  for (const [index, p] of g.players.entries()) {
    requireRule(
      p.id === index && p.style === index && typeof p.name === "string",
      "Invalid player identity.",
    );
    const quantities = [
      p.reserve,
      p.credits,
      p.invested,
      ...g.systems.map((s) => s.ships[p.id]),
      ...g.systems.flatMap((s) =>
        s.planets.map((planet) => planet.owners[p.id]),
      ),
    ];
    requireRule(
      quantities.every((n) => Number.isInteger(n) && n >= 0),
      "A rocket quantity is invalid.",
    );
    requireRule(
      sum(quantities) +
        p.techs.length +
        (p.tribe?.tokens ?? 0) +
        Math.max(0, (p.tribe?.lionMarkers ?? 1) - 1) ===
        rocketSupply(p, g),
      `Rocket supply does not total ${rocketSupply(p, g)} for ${p.name}.`,
    );
    requireRule(
      new Set(p.used).size === p.used.length && p.used.length <= 4,
      "An action slot was used twice.",
    );
    requireRule(
      new Set(p.techs).size === p.techs.length &&
        p.techs.every((t) => IMPLEMENTED_TECHS.includes(t)),
      "Invalid prototype Tech ownership.",
    );
    requireRule(
      g.config.events !== "simpler" || !p.techs.includes("tech.foresight"),
      "Foresight ownership is excluded with simpler Events.",
    );
    requireRule(
      !hasAnimal(g, p.id, "tortoises") || Boolean(p.sparkly),
      "Tortoises must retain five tracked sparkly rockets.",
    );
    if (p.sparkly) {
      const zones = rocketZones(g, p);
      requireRule(
        hasAnimal(g, p.id, "tortoises") &&
          sum(Object.values(p.sparkly)) === 5 &&
          Object.entries(p.sparkly).every(
            ([z, n]) => Number.isInteger(n) && n >= 0 && n <= (zones[z] ?? 0),
          ),
        "Invalid sparkly rocket inventory.",
      );
    }
    if (p.tribe?.lionTech)
      requireRule(
        p.techs.includes(p.tribe.lionTech) &&
          !g.market.includes(p.tribe.lionTech) &&
          g.players.every(
            (other) =>
              other.id === p.id || !other.techs.includes(p.tribe!.lionTech!),
          ),
        "The Lions starting Tech must remain exclusive.",
      );
    if (p.tribe) {
      requireRule(
        expanded(g) &&
          OBJECTIVE_IDS.includes(p.tribe.objective) &&
          ANIMAL_IDS.includes(p.tribe.animal) &&
          Number.isInteger(p.tribe.tokens) &&
          p.tribe.tokens >= 0 &&
          p.tribe.tokens <= 4 &&
          new Set(p.tribe.actions).size === p.tribe.actions.length,
        "Invalid Power Animal card inventory.",
      );
    }
    if (p.tribe) {
      const t = p.tribe,
        slots =
          t.animal === "chameleons"
            ? 4
            : ["newts", "elephants"].includes(t.animal)
              ? 2
              : 0;
      requireRule(
        t.tokens <= slots &&
          (t.animal === "chameleons"
            ? t.tokens === t.actions.length &&
              t.actions.every((a) => ACTION_ORDER.includes(a))
            : t.actions.length === 0),
        "Invalid Power Animal slot use.",
      );
    }
    integer(p.unplaced, 4);
    integer(p.stalledRound, 6);
    requireRule(
      Array.isArray(p.freeInvestments) &&
        p.freeInvestments.every((a) =>
          ["move", "settle", "produce", "attack"].includes(a),
        ),
      "Invalid bonus investments.",
    );
    requireRule(
      Array.isArray(p.investedActions) &&
        p.investedActions.every((a) => p.used.includes(a)),
      "Invalid invested action markers.",
    );
  }
  for (const s of g.systems) {
    requireRule(Boolean(ART.systems[s.template]), "Unknown system template.");
    requireRule(s.ships.length === g.players.length, "Invalid Ship inventory.");
    integer(s.rotation, 5);
    for (const p of s.planets)
      requireRule(
        p.owners.length === g.players.length &&
          Number.isInteger(p.capacity) &&
          p.capacity > 0 &&
          sum(p.owners) <= p.capacity + 1 &&
          (!p.blocked || sum(p.owners) === 0),
        "Invalid planet inventory or capacity.",
      );
    requireRule(
      s.tokens.every(
        (id) => Number.isInteger(id) && id >= 0 && id < g.players.length,
      ),
      "Invalid action chip owner.",
    );
  }
}
