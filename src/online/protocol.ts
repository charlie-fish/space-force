import type {
  Command,
  ComputerDifficulty,
  Game,
  GameConfig,
  Planet,
  Player,
  System,
} from "../types.js";

export const PUBLIC_PRESETS = [
  "random",
  "family",
  "aggressive",
  "cunning",
  "economic",
  "peaceful",
] as const;
export type PublicPreset = (typeof PUBLIC_PRESETS)[number];
export type PlayFormat = "live" | "async";
export interface RoomSettings {
  edition?: "base" | "expansion";
  /** Zero/absent preserves existing human-only rooms. */
  computers?: number;
  /** In computer-seat order; absent retains easier computers in saved rooms. */
  computerDifficulties?: ComputerDifficulty[];
  capacity: number;
  visibility: "public" | "private";
  format: PlayFormat;
  /** Missing on pre-variant saved rooms, which retain normal turns. */
  actionMode?: "simultaneous" | "normal";
  /** Missing on older rooms means the original home-selection setup. */
  homeSystems?: "normal" | "symmetrical";
  techPreset: PublicPreset;
  events: "full" | "simpler";
  responseHours: number;
  graceHours: number;
}
export interface PublicMember {
  computer?: boolean;
  computerDifficulty?: ComputerDifficulty;
  id: string;
  name: string;
  style: number;
  ready: boolean;
  playerId: number | null;
  forfeited: boolean;
  connected: boolean;
}
export interface RoomSummary {
  id: string;
  code: string;
  host: string;
  status: "waiting" | "playing" | "finished";
  settings: RoomSettings;
  members: PublicMember[];
  createdAt: number;
  updatedAt: number;
  version: number;
}
/** Authenticated lobby metadata; no board, private choices or presence heartbeat. */
export interface SeatSummary {
  room: string;
  code: string;
  status: RoomSummary["status"];
  format: PlayFormat;
  canAct: boolean;
  round: number;
  turnNames: string[];
  paused: boolean;
}
export type VisiblePlanet = Omit<Planet, "explore"> & {
  explore: Planet["explore"] | "hidden";
};
export type VisibleSystem = Omit<System, "template" | "planets"> & {
  template: string | null;
  planets: VisiblePlanet[];
};
export type VisibleGame = Omit<
  Game,
  | "seed"
  | "rng"
  | "events"
  | "exploreBag"
  | "commands"
  | "systems"
  | "auction"
  | "simultaneous"
> & {
  systems: VisibleSystem[];
  eventsRemaining: number;
  exploreRemaining: number;
  auction: Game["auction"];
};
export interface TurnClock {
  memberId: string;
  playerId: number;
  decisionId: string;
  dueAt: number;
  eligibleAt: number;
  warning: boolean;
}
export interface RemovalState {
  memberId: string;
  eligible: boolean;
  yes: string[];
  voters: string[];
  needed: number;
  reset: string[];
  ballot: string;
}
export interface OnlineNotice {
  id: string;
  text: string;
}
export interface OnlineSnapshot {
  room: RoomSummary;
  serverTime: number;
  you: string;
  playerId: number | null;
  canAct: boolean;
  /** Optional for compatibility with snapshots from older servers. */
  turnNames?: string[];
  actingFor: number | null;
  decisionId: string | null;
  historyFrom: number;
  clocks: TurnClock[];
  removals: RemovalState[];
  paused: boolean;
  pauseVotes: string[];
  pauseRequest: { id: string; requester: string } | null;
  notices: OnlineNotice[];
  game: VisibleGame | null;
  peek: string[];
  simultaneous?: {
    wave: number;
    stage: "insurance" | "choose" | "review" | "resolve";
    participants: number[];
    locked: number[];
    reviewed: number[];
    completed: number[];
    ordered: boolean;
    dependencies: number[];
    choices: Record<number, import("../types.js").SimultaneousChoice>;
    started: boolean;
    canDeclareDependency: boolean;
    chooseAction: boolean;
    choosePower?: boolean;
    attackWaitingFor: number[];
  };
}
export interface CommandRequest {
  id: string;
  revision: number;
  decisionId: string;
  command: Command;
  confirmIntent?: boolean;
  confirmReserve?: boolean;
}
export interface ConfirmationReply {
  confirmation: { title: string; messages: string[]; reserve: boolean };
  snapshot: OnlineSnapshot;
}
export type CommandReply =
  | { snapshot: OnlineSnapshot; accepted: string }
  | ConfirmationReply;
export const roomConfig = (settings: RoomSettings): GameConfig => ({
  ...(settings.edition === "expansion" ? { edition: settings.edition } : {}),
  actionMode: settings.actionMode ?? "normal",
  ...(settings.homeSystems === "symmetrical"
    ? { homeSystems: settings.homeSystems }
    : {}),
  techPreset: settings.techPreset,
  scenario: "standard",
  events: settings.events,
  eventBatch: "standard",
});
export const viewPlayer = (p: Player): Player => ({
  ...(p.tribe
    ? { tribe: { ...p.tribe, actions: p.tribe.actions.slice() } }
    : {}),
  ...(p.sparkly ? { sparkly: { ...p.sparkly } } : {}),
  id: p.id,
  name: p.name,
  style: p.style,
  reserve: p.reserve,
  credits: p.credits,
  invested: p.invested,
  techs: p.techs.slice(),
  used: p.used.slice(),
  investedActions: p.investedActions.slice(),
  home: p.home,
  unplaced: p.unplaced,
  stalledRound: p.stalledRound,
  freeInvestments: p.freeInvestments.slice(),
  ...(p.blockedAction ? { blockedAction: p.blockedAction } : {}),
  ...(p.slotOwners ? { slotOwners: { ...p.slotOwners } } : {}),
  ...(p.forfeited ? { forfeited: true } : {}),
});
