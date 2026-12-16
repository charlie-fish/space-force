import type { SparklyTrace } from "./rocket-trace.js";
import type {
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

export type ObjectiveId =
  | "amicable"
  | "bright"
  | "cautious"
  | "diverse"
  | "economical"
  | "fertile"
  | "invasive"
  | "primitive"
  | "sprawling"
  | "threatening"
  | "ubiquitous"
  | "wealthy";
export type AnimalId =
  | "ants"
  | "chameleons"
  | "dolphins"
  | "elephants"
  | "hares"
  | "lions"
  | "minks"
  | "newts"
  | "pangolins"
  | "rats"
  | "storks"
  | "tortoises";
export interface Tribe {
  objective: ObjectiveId;
  animal: AnimalId;
  tokens: number;
  actions: Action[];
  lionTech?: string;
  lionMarkers?: number;
}

export type Action = "move" | "settle" | "produce" | "attack";
export type ComputerDifficulty = "easier" | "harder" | "ultron";
export type Phase =
  | "homes"
  | "plan"
  | "actions"
  | "investments"
  | "event"
  | "tech"
  | "reinforce"
  | "pass"
  | "endgame"
  | "finished";
export type Explore =
  | "credit1"
  | "credit2"
  | "credit3"
  | "otherShips"
  | "otherSettlement"
  | "blackHole";
export interface Planet {
  id: string;
  capacity: number;
  home: boolean;
  owners: number[];
  x: number;
  y: number;
  explore: Explore | null;
  blocked: boolean;
  exploreFaceUp?: boolean;
}
export interface System {
  id: string;
  template: string;
  /** Instance name for repeated designs such as Mirror 1, Mirror 2. */
  name?: string;
  q: number;
  r: number;
  role: string;
  revealed: boolean;
  rotation: number;
  planets: Planet[];
  ships: number[];
  tokens: number[];
  extraHoles: number;
  extraWarp: boolean;
  extraEdges: number[];
}
export interface Player {
  id: number;
  name: string;
  style: number;
  reserve: number;
  credits: number;
  invested: number;
  techs: string[];
  used: Action[];
  investedActions: Action[];
  home: string | null;
  unplaced: number;
  stalledRound: number;
  freeInvestments: Action[];
  blockedAction?: Action;
  slotOwners?: Partial<Record<Action, number>>;
  forfeited?: boolean;
  tribe?: Tribe;
  /** Five Tortoise rockets, counted within the ordinary aggregate inventories. */
  sparkly?: Record<string, number>;
}
export interface MovePayload {
  sources: Record<string, number>;
  carried?: Record<string, Record<string, number>>;
  passengerLosses?: Record<string, number>;
}
export type Replacements = Record<string, Record<string, number>>;
export interface SettlementPlacement {
  planet: string;
  count: number;
  replace?: Record<string, number>;
}
export interface AttackPayload {
  sacrifice: number;
  ships: Record<string, number>;
  settlements: Record<string, Record<string, number>>;
}
export interface ActionContext {
  actor: number;
  system: string;
  kind: Action;
  slot?: Action;
  bank: boolean;
  settlementQueue?: SettlementPlacement[];
  replacement?: Record<string, number>;
  parent?: ActionContext;
  source?: string;
  stage?: "before" | "body" | "after";
  beforeHooks?: string[];
  afterHooks?: string[];
  bankDone?: boolean;
  afterOrderChosen?: boolean;
  attacked?: number[];
  pangolinsDone?: boolean;
}
export type SettlementResume =
  | "settle"
  | "genesis"
  | "rapid"
  | "event"
  | "animal";
export type ReserveEffect =
  | { kind: "ships"; system: string }
  | { kind: "credits" }
  | { kind: "production"; system: string; credits: number }
  | { kind: "settlement"; system: string; planet: string }
  | { kind: "investment"; action: Action; banking: boolean; free: boolean }
  | { kind: "reinforce" };
export interface ReserveRecovery {
  kind: "reserve";
  owner: number;
  label: string;
  total: number;
  remaining: number;
  effect: ReserveEffect;
  after: Continuation;
  messages: string[];
}
export type Continuation =
  | {
      kind: "exploreReward";
      owner: number;
      gained: boolean;
      after: Continuation;
    }
  | { kind: "tribeIntro" }
  | { kind: "tribeSetup" }
  | {
      kind: "animalReward";
      animal: "minks" | "pangolins";
      owner: number;
      system?: string;
      after: Continuation;
    }
  | {
      kind: "animalReturn";
      turn: number;
      context: ActionContext | null;
      after: Continuation;
    }
  | { kind: "eventRewards" }
  | { kind: "productionDone" }
  | { kind: "actionDone"; actor: number }
  | { kind: "techDone" }
  | { kind: "allocationDone" }
  | { kind: "beforeHooks" }
  | { kind: "afterHooks" }
  | { kind: "insuranceNext"; after: number; remaining: number }
  | {
      kind: "place";
      system: string;
      planet: string;
      count: number;
      from: "ships" | "reserve";
      resume: SettlementResume;
    }
  | { kind: "settlementNext"; system: string; resume: SettlementResume };
export type Pending =
  | {
      kind: "animal";
      animal: AnimalId;
      stage: "setup" | "action" | "event" | "reward";
      owner?: number;
      system?: string;
      action?: Action;
      source?: string;
      choices?: ActionChoices;
      after?: Continuation;
    }
  | {
      kind: "sparkly";
      owner: number;
      bounds: Record<string, { min: number; max: number }>;
      flow?: SparklyTrace;
      restore: {
        phase?: Game["phase"];
        turn: number;
        pending: Pending | null;
        context: ActionContext | null;
      };
    }
  | ReserveRecovery
  | { kind: "bid" }
  | { kind: "eventSelect" }
  | { kind: "eventChoice"; event: string }
  | { kind: "scrambler" }
  | { kind: "filibuster"; remaining: number[] }
  | { kind: "insurance"; after: number; remaining: number }
  | { kind: "eminent" }
  | { kind: "mercenaries"; system: string }
  | { kind: "afterOrder"; system: string }
  | {
      kind: "action";
      system: string;
      action: Action;
      source: string;
      free: boolean;
    }
  | { kind: "rapid"; system: string }
  | { kind: "ack"; title: string; messages: string[]; after: Continuation }
  | {
      kind: "redistribute";
      system: string;
      amount: number;
      resume: SettlementResume;
    }
  | {
      kind: "orient";
      system: string;
      sources: Record<string, number>;
      rotations: number[];
      entrySources?: string[];
      carried?: MovePayload["carried"];
    }
  | {
      kind: "move";
      system: string;
      sources: Record<string, number>;
      entrySources: string[];
      carried?: MovePayload["carried"];
    }
  | { kind: "settle"; system: string }
  | {
      kind: "explore";
      system: string;
      planet: string;
      effect: "otherShips" | "otherSettlement";
      resume: SettlementResume;
      count: number;
      from: "ships" | "reserve";
    }
  | { kind: "feature"; tech: string; optional: boolean }
  | { kind: "genesis" };
export interface Score {
  player: number;
  planets: number;
  systems: number;
  techs: number;
  credits: number;
  total: number;
  objective?: number;
}
export interface Game {
  schema: typeof GAME_SCHEMA | typeof EXPANSION_SCHEMA;
  engine:
    | typeof ENGINE_VERSION
    | typeof LEGACY_BASE_ENGINE
    | typeof ELEVENTH_EXPANSION_ENGINE
    | typeof TENTH_EXPANSION_ENGINE
    | typeof EXPANSION_ENGINE_VERSION
    | typeof PREVIOUS_EXPANSION_ENGINE
    | typeof THIRD_EXPANSION_ENGINE
    | typeof FOURTH_EXPANSION_ENGINE
    | typeof FIFTH_EXPANSION_ENGINE
    | typeof SIXTH_EXPANSION_ENGINE
    | typeof SEVENTH_EXPANSION_ENGINE
    | typeof EIGHTH_EXPANSION_ENGINE
    | typeof NINTH_EXPANSION_ENGINE
    | typeof LEGACY_EXPANSION_ENGINE;
  content:
    | typeof GAME_CONTENT
    | typeof LEGACY_BASE_CONTENT
    | typeof ELEVENTH_EXPANSION_CONTENT
    | typeof TENTH_EXPANSION_CONTENT
    | typeof EXPANSION_CONTENT
    | typeof PREVIOUS_EXPANSION_CONTENT
    | typeof THIRD_EXPANSION_CONTENT
    | typeof FOURTH_EXPANSION_CONTENT
    | typeof FIFTH_EXPANSION_CONTENT
    | typeof SIXTH_EXPANSION_CONTENT
    | typeof SEVENTH_EXPANSION_CONTENT
    | typeof EIGHTH_EXPANSION_CONTENT
    | typeof NINTH_EXPANSION_CONTENT
    | typeof LEGACY_EXPANSION_CONTENT;
  config: GameConfig;
  seed: number;
  rng: number;
  revision: number;
  round: number;
  phase: Phase;
  turn: number;
  first: number;
  players: Player[];
  systems: System[];
  exploreBag: Explore[];
  events: string[];
  revealedEvents: string[];
  eventHistory: string[][];
  initialEventCards: 8 | 10;
  roundLimit: number;
  activeEvent: {
    id: string;
    owner: number;
    round: number;
    ally?: number;
    apply?: number[];
    ignore?: number[];
    allies?: Record<number, number>;
  } | null;
  auction: {
    bids: (number | null)[];
    winner: number | null;
    paid: number;
  } | null;
  eventSelections: {
    round: number;
    candidates: string[];
    selected: string;
    owner: number;
    bids: number[];
  }[];
  eventFlow: { event: string; queue: number[]; rewards: EventReward[] } | null;
  market: string[];
  finalEconomy: boolean;
  pending: Pending | null;
  context: ActionContext | null;
  features: {
    blackHole: boolean;
    warp: boolean;
    asteroid: boolean;
    planet: boolean;
  };
  disruptions: { owner: number; system: string; round: number }[];
  log: {
    revision: number;
    round: number;
    player: number | null;
    text: string;
  }[];
  commands: { actor: number; command: Command }[];
  decisions: { player: number; revision: number }[];
  scores: Score[];
  winners: number[];
  endgameQueue: number[];
  legacyRulesUntil: number;
  reserveRecoveryFrom: number;
  confirmedTechRulesFrom: number;
  activeReserveChecksFrom: number;
  /** Preserve historical simultaneous ATTACK timing before this revision. */
  simultaneousAttackOrderFrom?: number;
  /** First revision using the two-system Migration effect; missing means current rules. */
  migrationRulesFrom?: number;
  /** Historical boundary for the removed simultaneous review/dependency flow. */
  simultaneousFlowFrom?: number;
  endReason?: "last_player_remaining";
  forfeitCycle?: { round: number; phase: Phase; first: number };
  simultaneous?: Simultaneous;
  expansion?: {
    stage: "intro" | "homes" | "powers" | "ready";
    queue: number[];
    returns: Continuation[];
    elephants?: number[];
    selectingEvent?: string;
    scramblers?: number[];
    setupTech?: boolean;
  };
}
export interface SimultaneousChoice {
  power?: { action: Action };
  system: string;
  slot: Action;
  action: Action;
}
export interface SimultaneousFrame {
  pending: Pending | null;
  context: ActionContext | null;
  started: boolean;
  done: boolean;
  version: number;
  chooseAction?: boolean;
  /** Holds the attack barrier until a Chameleon confirms its performed action. */
  choosePower?: boolean;
}
export interface Simultaneous {
  wave: number;
  stage: "insurance" | "choose" | "review" | "resolve";
  participants: number[];
  choices: Record<number, SimultaneousChoice>;
  reviewed: number[];
  dependencies: number[];
  ordered: boolean;
  frames: Record<number, SimultaneousFrame>;
  insurance: number[];
}
export interface GameConfig {
  /** Presentation revision only; absent in historical records so their logs replay exactly. */
  techNames?: "compensation";
  /** Missing retains the frozen base-game setup and random sequence. */
  edition?: "base" | "expansion";
  /** New artwork geometry; absence in saved records preserves the original Dolphin map. */
  dolphinArtwork?: "current" | "two-planets" | "three-planets";
  /** New games place Dolphins automatically; absent in historical replays. */
  dolphinPlacement?: "random";
  /** Optional seat controllers; absent on existing, entirely human games. */
  computerPlayers?: number[];
  /** Absent keeps the original strategy-3 controller for existing computer games. */
  harderComputerPlayers?: number[];
  ultronComputerPlayers?: number[];
  /** Public, saved starting-Tech rotation; independent of hidden game information. */
  ultronLionRotation?: 0 | 1 | 2;
  actionMode?: "normal" | "simultaneous";
  /** Absent preserves the original random homes and player choice. */
  homeSystems?: "normal" | "symmetrical";
  techPreset:
    | "family"
    | "chains"
    | "mixed"
    | "remaining"
    | "aggressive"
    | "cunning"
    | "economic"
    | "peaceful"
    | "random";
  scenario: "standard" | "five-tech-chain";
  events?: "simpler" | "foresight-test" | "full";
  eventBatch?: "standard" | "batch-1" | "batch-2" | "batch-3";
}
export interface EventReward {
  owner: number;
  kind: "ships" | "credits";
  amount: number;
  system?: string;
}
export interface EventChoices {
  system?: string;
  systems?: string[];
  planet?: string;
  action?: Action;
  player?: number;
  amount?: number;
  ships?: Record<string, number>;
  settlements?: Record<string, number[]>;
  planets?: string[];
  tech?: string;
  skip?: boolean;
}
export interface ActionChoices {
  power?: { action?: Action; system?: string };
  invest?: boolean;
  bank?: boolean;
  sources?: Record<string, number>;
  credits?: number;
  attack?: AttackPayload;
  settlements?: Record<string, number>;
  reveal?: boolean;
  carried?: MovePayload["carried"];
  passengerLosses?: MovePayload["passengerLosses"];
  replacements?: Replacements;
}
export type Command =
  | {
      type: "animal";
      action?: Action;
      system?: string;
      planet?: string;
      tech?: string;
      q?: number;
      r?: number;
      amount?: number;
      ships?: Record<string, number>;
      skip?: boolean;
      mode?: "apply" | "ignore" | "normal";
    }
  | { type: "sparkly"; placements: Record<string, number> }
  | { type: "simSelect"; system: string; slot: Action }
  | { type: "simReady"; dependency: boolean; action?: Action }
  | { type: "simAction"; action: Action }
  | { type: "simPower"; action?: Action; skip?: boolean }
  | { type: "simDependency"; wave: number }
  | { type: "forfeit"; player: number }
  | { type: "bid"; amount: number }
  | { type: "selectEvent"; event: string }
  | ({ type: "eventChoice" } & EventChoices)
  | { type: "scramble"; system?: string; skip?: boolean }
  | {
      type: "completeReserve";
      credits?: number;
      ships?: Record<string, number>;
    }
  | { type: "useReserve"; credits?: number; ships?: Record<string, number> }
  | { type: "finishReserve" }
  | { type: "home"; system: string }
  | { type: "plan"; system: string }
  | { type: "planPass" }
  | { type: "filibuster"; system?: string; index?: number; skip?: boolean }
  | { type: "insurance"; system?: string }
  | { type: "eminent"; use: boolean }
  | { type: "mercenaries"; count: number }
  | { type: "orderAfter"; tech: string }
  | { type: "returnCredits"; count: number }
  | ({ type: "act" } & ActionChoices)
  | { type: "rapid"; planet?: string; skip?: boolean }
  | ({
      type: "resolve";
      system: string;
      action: Action;
      slot?: Action;
      invest?: boolean;
    } & ActionChoices)
  | { type: "orient"; rotation: number }
  | ({ type: "move" } & MovePayload)
  | { type: "settle"; planet: string; count: number }
  | { type: "finishSettle" }
  | {
      type: "settleBatch";
      settlements: Record<string, number>;
      replacements?: Replacements;
    }
  | { type: "continueEvent" }
  | { type: "acknowledge" }
  | {
      type: "redistribute";
      ships: number;
      settlements: Record<string, number>;
      replacements?: Replacements;
    }
  | { type: "nextRound" }
  | { type: "explore"; recipient: number }
  | { type: "allocate"; credits: number; ships: Record<string, number> }
  | {
      type: "buy";
      tech: string | null;
      fullPrice?: boolean;
      value?: number;
      target?: { player: number; tech: string };
    }
  | {
      type: "feature";
      system?: string;
      planet?: string;
      edge?: number;
      skip?: boolean;
    };
