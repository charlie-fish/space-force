import {
  activePlayerIds,
  applyCommand,
  createGame,
  hasTech,
  peekEvents,
} from "../engine.js";
import {
  intentWarnings,
  reserveNotice,
  revealsHiddenInformation,
} from "../intent.js";
import type { Command, Game } from "../types.js";
import { computerName } from "../computer-labels.js";
import { lionRotationForStart } from "../lion-rotation.js";
import {
  computerStrategy,
  computerActor,
  computerMove,
} from "../computer-expansion.js";
import {
  actionView,
  attackWaitingFor,
  simultaneousKey,
  simultaneousOwners,
} from "../simultaneous.js";
import { PUBLIC_PRESETS, roomConfig, viewPlayer } from "./protocol.js";
import type {
  CommandRequest,
  OnlineSnapshot,
  RemovalState,
  RoomSettings,
  RoomSummary,
  SeatSummary,
  TurnClock,
  VisibleGame,
} from "./protocol.js";
import { RoomStore } from "./store.js";
import type { Member, Presence, RoomRecord } from "./store.js";
import { isWordCode, normalizeCode } from "./codes.js";

const MINUTE = 60_000,
  HOUR = 60 * MINUTE,
  CONNECTED = 45_000;
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}
function requireApi(
  condition: unknown,
  message: string,
  status = 400,
): asserts condition {
  if (!condition) throw new ApiError(status, message);
}
const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const id = () => crypto.randomUUID();
export const digest = async (value: string) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
    ),
  )
    .map((n) => n.toString(16).padStart(2, "0"))
    .join("");
const canonical = (value: unknown): string =>
  JSON.stringify(value, (_key, item) =>
    item && typeof item === "object" && !Array.isArray(item)
      ? Object.fromEntries(
          Object.entries(item).sort(([a], [b]) => a.localeCompare(b)),
        )
      : item,
  );
function name(value: unknown): string {
  requireApi(typeof value === "string", "Enter a player name.");
  const result = value
    .trim()
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .slice(0, 24);
  requireApi(result.length > 0, "Enter a player name.");
  return result;
}
function settings(value: unknown): RoomSettings {
  const v = value as Partial<RoomSettings>;
  requireApi(v && typeof v === "object", "Choose room settings.");
  requireApi(
    Number.isInteger(v.capacity) && v.capacity! >= 2 && v.capacity! <= 7,
    "Choose 2–7 seats.",
  );
  requireApi(
    v.computers === undefined ||
      (Number.isInteger(v.computers) &&
        v.computers >= 0 &&
        v.computers < v.capacity!),
    "Choose computer seats within capacity and keep at least one human seat.",
  );
  requireApi(
    v.visibility === "public" || v.visibility === "private",
    "Choose public or private.",
  );
  requireApi(
    v.computerDifficulties === undefined ||
      (Array.isArray(v.computerDifficulties) &&
        v.computerDifficulties.length === (v.computers ?? 0) &&
        v.computerDifficulties.every((difficulty) =>
          ["easier", "harder", "ultron"].includes(difficulty),
        )),
    "Choose HAL, Skynet or Ultron for each computer seat.",
  );
  requireApi(
    v.format === "live" || v.format === "async",
    "Choose live or asynchronous play.",
  );
  requireApi(
    v.actionMode === undefined ||
      v.actionMode === "normal" ||
      v.actionMode === "simultaneous",
    "Choose simultaneous or normal actions.",
  );
  requireApi(
    v.homeSystems === undefined ||
      v.homeSystems === "normal" ||
      v.homeSystems === "symmetrical",
    "Choose normal or symmetrical home systems.",
  );
  requireApi(
    PUBLIC_PRESETS.includes(v.techPreset!),
    "Choose Random or a rulebook Tech preset.",
  );
  requireApi(
    v.events === "full" || v.events === "simpler",
    "Choose Random Events or No Events.",
  );
  requireApi(
    Number.isInteger(v.responseHours) &&
      v.responseHours! >= 1 &&
      v.responseHours! <= 168,
    "Response windows must be 1–168 hours.",
  );
  requireApi(
    Number.isInteger(v.graceHours) && v.graceHours! >= 1 && v.graceHours! <= 72,
    "Grace periods must be 1–72 hours.",
  );
  requireApi(
    v.edition === undefined || ["base", "expansion"].includes(v.edition),
    "Choose Base game or Expansion.",
  );
  return {
    ...(v.edition === "expansion" ? { edition: v.edition } : {}),
    ...(v.computers ? { computers: v.computers } : {}),
    ...(v.computers && v.computerDifficulties
      ? { computerDifficulties: v.computerDifficulties.slice() }
      : {}),
    capacity: v.capacity!,
    visibility: v.visibility,
    format: v.format,
    actionMode: v.actionMode ?? "simultaneous",
    ...(v.homeSystems ? { homeSystems: v.homeSystems } : {}),
    techPreset: v.techPreset!,
    events: v.events,
    responseHours: v.responseHours!,
    graceHours: v.graceHours!,
  };
}
function secret(value: unknown): string {
  requireApi(
    typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value),
    "A valid private seat credential is required.",
    401,
  );
  return value;
}
function pauseTotal(room: RoomRecord, now: number) {
  return (
    room.pause.total +
    (room.pause.since === null ? 0 : Math.max(0, now - room.pause.since))
  );
}
export function decisionOwners(g: Game): number[] {
  if (g.phase === "finished") return [];
  if (g.simultaneous) return simultaneousOwners(g);
  if (g.pending?.kind === "bid")
    return activePlayerIds(g).filter(
      (owner) => g.auction!.bids[owner] === null,
    );
  return [g.turn];
}
export function decisionActor(g: Game, owner: number): number {
  if (!g.players[owner].forfeited) return owner;
  for (let n = 1; n <= g.players.length; n++) {
    const candidate = (owner + n) % g.players.length;
    if (!g.players[candidate].forfeited) return candidate;
  }
  throw Error("No delegate is available.");
}
function decisionNames(room: RoomRecord): string[] {
  const g = room.game;
  if (!g || room.status !== "playing") return [];
  return [
    ...new Set(decisionOwners(g).map((owner) => decisionActor(g, owner))),
  ].map((actor) => g.players[actor].name);
}
function decisionKey(g: Game, owner: number) {
  const simultaneous = simultaneousKey(g, owner);
  if (simultaneous) return simultaneous;
  return g.pending?.kind === "bid"
    ? `bid:${g.round}:${g.eventHistory.length}`
    : `${g.revision}:${g.phase}:${g.pending?.kind ?? "turn"}:${owner}`;
}
function syncClocks(room: RoomRecord, now: number) {
  const next: RoomRecord["clocks"] = {};
  if (room.game)
    for (const owner of decisionOwners(room.game)) {
      const actor = decisionActor(room.game, owner),
        member = room.members.find((m) => m.playerId === actor)!;
      if (member.computer) continue;
      // A delegate may also own an independent action. Time the decision shown first.
      if (next[member.id]) continue;
      const key = decisionKey(room.game, owner);
      next[member.id] =
        room.clocks[member.id]?.key === key
          ? room.clocks[member.id]
          : { key, since: now, pauseBaseline: pauseTotal(room, now) };
    }
  room.clocks = next;
}
function optionalForfeit(g: Game): Command | null {
  const p = g.pending;
  if (!p) return null;
  if (p.kind === "ack") return { type: "acknowledge" };
  if (p.kind === "sparkly")
    return { type: "sparkly", placements: { ...g.players[p.owner].sparkly } };
  if (p.kind === "animal" && ["reward", "action", "event"].includes(p.stage))
    return { type: "animal", skip: true };
  if (p.kind === "reserve") return { type: "finishReserve" };
  if (p.kind === "rapid") return { type: "rapid", skip: true };
  if (p.kind === "feature" && p.optional)
    return { type: "feature", skip: true };
  if (p.kind === "filibuster") return { type: "filibuster", skip: true };
  if (p.kind === "scrambler") return { type: "scramble", skip: true };
  if (p.kind === "eminent") return { type: "eminent", use: false };
  if (p.kind === "mercenaries") return { type: "mercenaries", count: 0 };
  if (p.kind === "settle") return { type: "finishSettle" };
  if (p.kind === "redistribute")
    return { type: "redistribute", ships: p.amount, settlements: {} };
  if (p.kind === "eventChoice") {
    if (p.event === "event.prophecy")
      return { type: "eventChoice", planets: [] };
    if (!["event.famine", "event.politics", "event.alliance"].includes(p.event))
      return { type: "eventChoice", skip: true };
  }
  return null;
}
export function stabilize(g: Game): Game {
  for (let n = 0; n < 200; n++) {
    if (g.phase === "finished") return g;
    let command: Command | null = null,
      owner = g.turn;
    if (g.phase === "event" && !g.pending) command = { type: "continueEvent" };
    else if (g.phase === "pass") command = { type: "nextRound" };
    else {
      const removed = decisionOwners(g).find(
        (id) => g.players[id].forfeited && optionalForfeit(actionView(g, id)),
      );
      if (removed !== undefined) {
        owner = removed;
        command = optionalForfeit(actionView(g, removed));
      }
    }
    if (!command) return g;
    g = applyCommand(g, owner, command);
  }
  throw Error("Automatic resolution did not finish.");
}
function project(g: Game): VisibleGame {
  const {
    seed: _seed,
    rng: _rng,
    events,
    exploreBag,
    commands: _commands,
    systems,
    auction,
    simultaneous: _simultaneous,
    players,
    ...rest
  } = g;
  // Explicitly strip all engine secrets before adapting the existing renderer.
  return {
    ...copy(rest),
    players: players.map(viewPlayer),
    systems: systems.map((s) => ({
      id: s.id,
      template: s.revealed ? s.template : null,
      ...(s.revealed && s.name ? { name: s.name } : {}),
      q: s.q,
      r: s.r,
      role: s.role,
      revealed: s.revealed,
      rotation: s.revealed ? s.rotation : 0,
      ships: s.ships.slice(),
      tokens: s.tokens.slice(),
      extraHoles: s.revealed ? s.extraHoles : 0,
      extraWarp: s.revealed ? s.extraWarp : false,
      extraEdges: s.extraEdges.slice(),
      planets: s.revealed
        ? s.planets.map((p) => ({
            ...copy(p),
            explore: p.explore
              ? p.exploreFaceUp
                ? p.explore
                : "hidden"
              : null,
          }))
        : [],
    })),
    eventsRemaining: events.length,
    exploreRemaining: exploreBag.length,
    auction: auction
      ? {
          ...copy(auction),
          bids: auction.bids.map((n) =>
            g.pending?.kind === "bid" ? (n === null ? null : 0) : n,
          ),
        }
      : null,
  };
}
function memberOf(room: RoomRecord, memberId: string): Member {
  const member = room.members.find((m) => m.id === memberId);
  requireApi(member, "This seat is no longer in the room.", 403);
  return member;
}
function isForfeited(room: RoomRecord, member: Member) {
  return (
    member.playerId !== null &&
    Boolean(room.game?.players[member.playerId].forfeited)
  );
}
function decisionAccess(room: RoomRecord, member: Member) {
  const game = room.game;
  const owner = game
    ? decisionOwners(game).find(
        (o) => decisionActor(game, o) === member.playerId,
      )
    : undefined;
  return {
    owner,
    canAct:
      owner !== undefined &&
      !member.computer &&
      room.pause.since === null &&
      !isForfeited(room, member),
  };
}
function summary(
  room: RoomRecord,
  presences: Record<string, Presence>,
  now: number,
  code: string,
): RoomSummary {
  return {
    id: room.id,
    code,
    host: room.host,
    status: room.status,
    settings: { ...room.settings },
    members: room.members.map((m) => ({
      ...(m.computer
        ? {
            computer: true,
            computerDifficulty: m.computerDifficulty ?? "easier",
          }
        : {}),
      id: m.id,
      name: m.name,
      style: m.style,
      ready: m.ready,
      playerId: m.playerId,
      forfeited: isForfeited(room, m),
      connected:
        Boolean(m.computer) || now - (presences[m.id]?.seenAt ?? 0) < CONNECTED,
    })),
    createdAt: room.createdAt,
    updatedAt: room.updatedAt,
    version: room.version,
  };
}
function clocks(
  room: RoomRecord,
  presences: Record<string, Presence>,
  now: number,
): TurnClock[] {
  const total = pauseTotal(room, now);
  return Object.entries(room.clocks).map(([memberId, clock]) => {
    const member = memberOf(room, memberId),
      p = presences[memberId];
    const live = room.settings.format === "live";
    const reset = room.idleResets?.[memberId];
    const priorSince = live
      ? Math.max(clock.since, p?.respondedAt ?? clock.since)
      : clock.since;
    const since = Math.max(priorSince, reset?.at ?? 0);
    const pauseBase =
      reset && reset.at > priorSince
        ? reset.pauseBaseline
        : live && p && p.respondedAt > clock.since
          ? p.responsePauseBaseline
          : clock.pauseBaseline;
    const duration = live ? 5 * MINUTE : room.settings.responseHours * HOUR;
    const dueAt = since + duration + total - pauseBase;
    return {
      memberId,
      playerId: member.playerId!,
      decisionId: clock.key,
      dueAt,
      eligibleAt: dueAt + (live ? 0 : room.settings.graceHours * HOUR),
      warning: live ? now >= dueAt - MINUTE : now >= dueAt,
    };
  });
}
function removalStates(
  room: RoomRecord,
  presences: Record<string, Presence>,
  now: number,
): RemovalState[] {
  const turnClocks = clocks(room, presences, now),
    total = pauseTotal(room, now);
  const active = room.members.filter(
    (m) => !m.computer && !isForfeited(room, m),
  );
  const qualifies = (m: Member) => {
    if (room.status !== "playing" || room.pause.since !== null) return false;
    const clock = turnClocks.find((c) => c.memberId === m.id);
    if (clock && now >= clock.eligibleAt) return true;
    if (room.settings.format !== "live") return false;
    const p = presences[m.id];
    return (
      p &&
      now >=
        Math.max(
          p.seenAt + CONNECTED + total - p.pauseBaseline,
          (room.idleResets?.[m.id]?.at ?? 0) +
            total -
            (room.idleResets?.[m.id]?.pauseBaseline ?? total),
        ) +
          5 * MINUTE
    );
  };
  return active.map((m) => {
    const voters = active
      .filter((other) => other.id !== m.id && !qualifies(other))
      .map((other) => other.id);
    const clock = turnClocks.find((c) => c.memberId === m.id),
      p = presences[m.id],
      reset = room.idleResets?.[m.id];
    const absentAt =
      p && room.settings.format === "live"
        ? Math.max(
            p.seenAt + CONNECTED + total - p.pauseBaseline,
            (reset?.at ?? 0) + total - (reset?.pauseBaseline ?? total),
          ) +
          5 * MINUTE
        : Infinity;
    const ballot = `${m.id}:${Math.min(clock?.eligibleAt ?? Infinity, absentAt)}`;
    const current = !room.ballots?.[m.id] || room.ballots[m.id] === ballot;
    return {
      ballot,
      reset: current
        ? (room.resetVotes?.[m.id] ?? []).filter((v) => voters.includes(v))
        : [],
      memberId: m.id,
      eligible: qualifies(m),
      voters,
      needed: Math.floor(voters.length / 2) + 1,
      yes: current
        ? (room.votes[m.id] ?? []).filter((v) => voters.includes(v))
        : [],
    };
  });
}

export class OnlineService {
  constructor(
    readonly store: RoomStore,
    readonly now: () => number = Date.now,
    readonly application?: { version: string; commit: string },
  ) {}
  private setComputers(room: RoomRecord) {
    const humans = room.members.filter((m) => !m.computer),
      existing = room.members.filter((m) => m.computer);
    room.members = [
      ...humans,
      ...Array.from(
        { length: room.settings.computers ?? 0 },
        (_, i): Member =>
          existing[i] ?? {
            id: id(),
            name: `Computer ${i + 1}`,
            style: humans.length + i,
            ready: true,
            playerId: null,
            computer: true,
          },
      ),
    ];
    const counters = { easier: 0, harder: 0, ultron: 0 };
    room.members.forEach((m, i) => {
      m.style = i;
      if (m.computer) {
        m.ready = true;
        m.computerDifficulty =
          room.settings.computerDifficulties?.[i - humans.length] ?? "easier";
        m.name = computerName(m.computerDifficulty, ++counters[m.computerDifficulty]);
      }
    });
  }
  /** Bounded, atomic server turns; concurrent requests never apply a computer move twice. */
  async advanceComputers(initial: RoomRecord): Promise<RoomRecord> {
    let room = initial;
    for (let attempt = 0; attempt < 8; attempt++) {
      if (
        room.status !== "playing" ||
        room.pause.since !== null ||
        !room.game?.config.computerPlayers?.length
      )
        return room;
      const previous = room.version,
        now = this.now();
      let changed = false;
      for (let step = 0; step < 16; step++) {
        const move = computerMove(room.game);
        if (!move) break;
        const strategy = computerStrategy(room.game, move.owner);
        room.game = stabilize(
          applyCommand(room.game, move.owner, move.command),
        );
        room.audit.push({
          at: now,
          member:
            room.members.find(
              (m) => m.playerId === computerActor(room.game!, move.owner),
            )?.id ?? null,
          action: `Computer accepted ${move.command.type}`,
          details: { strategy, owner: move.owner },
        });
        changed = true;
      }
      if (!changed) return room;
      room.updatedAt = now;
      room.status = room.game.phase === "finished" ? "finished" : "playing";
      syncClocks(room, now);
      if (await this.store.save(room, previous, id())) return room;
      const latest = await this.store.get(room.id);
      requireApi(latest, "Room not found.", 404);
      room = latest;
    }
    throw new ApiError(
      409,
      "The table changed while the computer was deciding. Please refresh.",
    );
  }
  async resolveRoom(value: string): Promise<string> {
    if (/^[a-f0-9-]{36}$/.test(value)) return value;
    const code = normalizeCode(value);
    requireApi(isWordCode(code), "Room not found.", 404);
    const room = await this.store.resolveRoom(code);
    requireApi(room, "Room not found.", 404);
    return room;
  }
  async registerRecovery(room: string, member: string, value: unknown) {
    if (value === undefined) return; // Older clients can keep their existing credentials.
    requireApi(
      typeof value === "string" && isWordCode(normalizeCode(value)),
      "Enter three rulebook words for the private recovery key.",
    );
    const hash = await digest(normalizeCode(value)),
      existing = await this.store.recovery(hash);
    if (existing?.roomId === room && existing.memberId === member) return;
    requireApi(
      await this.store.limit(
        `recovery-setup:${room}:${member}`,
        this.now(),
        10,
        1_800_000,
      ),
      "Please wait before changing this private recovery code again.",
      429,
    );
    requireApi(
      await this.store.registerRecovery(hash, room, member),
      "Private recovery code already in use.",
      409,
    );
  }
  async recover(value: unknown, newSecret: unknown) {
    requireApi(
      typeof value === "string" && isWordCode(normalizeCode(value)),
      "Enter the three words of your private recovery key.",
      401,
    );
    const owner = await this.store.recovery(await digest(normalizeCode(value)));
    requireApi(owner, "This private recovery key is invalid.", 401);
    const room = await this.store.get(owner.roomId);
    requireApi(room, "This private recovery key is invalid.", 401);
    memberOf(room, owner.memberId);
    await this.store.addCredential(
      await digest(secret(newSecret)),
      owner.roomId,
      owner.memberId,
    );
    return this.get(owner.roomId, owner.memberId);
  }
  async state(
    room: RoomRecord,
    viewer: string,
    context?: { now: number; presence: Record<string, Presence> },
  ): Promise<OnlineSnapshot> {
    const now = context?.now ?? this.now(),
      presence = context?.presence ?? (await this.store.presences(room.id)),
      member = memberOf(room, viewer),
      game = room.game;
    // Older saves may contain clocks for ATTACK choices that must now wait.
    syncClocks(room, now);
    const { owner, canAct } = decisionAccess(room, member);
    const visible = game
      ? project(actionView(game, owner ?? member.playerId ?? game.turn))
      : null;
    if (
      visible?.auction &&
      game?.pending?.kind === "bid" &&
      member.playerId !== null
    )
      visible.auction.bids[member.playerId] =
        game.auction!.bids[member.playerId];
    return {
      room: summary(room, presence, now, await this.store.roomCode(room.id)),
      serverTime: now,
      you: viewer,
      historyFrom: member.historyFrom ?? 0,
      playerId: member.playerId,
      canAct,
      turnNames: decisionNames(room),
      actingFor:
        owner !== undefined && owner !== member.playerId ? owner : null,
      decisionId:
        owner === undefined || !game ? null : decisionKey(game, owner),
      clocks: clocks(room, presence, now),
      removals: removalStates(room, presence, now),
      paused: room.pause.since !== null,
      pauseVotes: room.pause.votes.slice(),
      pauseRequest:
        room.pause.requestId &&
        room.pause.requester &&
        room.pause.since === null
          ? { id: room.pause.requestId, requester: room.pause.requester }
          : null,
      notices: (room.notices ?? [])
        .filter((notice) => notice.member === viewer)
        .map(({ id, text }) => ({ id, text })),
      game: visible,
      ...(game?.simultaneous
        ? {
            simultaneous: (() => {
              const s = game.simultaneous!,
                self = member.playerId;
              return {
                wave: s.wave,
                stage: s.stage,
                participants: s.participants.slice(),
                locked: Object.keys(s.choices).map(Number),
                reviewed: s.reviewed.slice(),
                completed: s.participants.filter((id) => s.frames[id]?.done),
                ordered: s.ordered,
                dependencies: s.dependencies.slice(),
                choices: copy(
                  s.stage === "choose" || s.stage === "insurance"
                    ? self !== null && s.choices[self]
                      ? { [self]: s.choices[self] }
                      : {}
                    : s.choices,
                ),
                started:
                  owner !== undefined && Boolean(s.frames[owner]?.started),
                canDeclareDependency: false,
                chooseAction:
                  owner !== undefined && Boolean(s.frames[owner]?.chooseAction),
                ...(owner !== undefined && s.frames[owner]?.choosePower
                  ? { choosePower: true }
                  : {}),
                attackWaitingFor:
                  self === null ? [] : attackWaitingFor(game, self),
              };
            })(),
          }
        : {}),
      peek:
        canAct &&
        game &&
        owner === member.playerId &&
        hasTech(game, owner, "foresight")
          ? peekEvents(game, owner)
          : [],
    };
  }
  async touch(
    room: RoomRecord,
    member: string,
    ack = false,
  ): Promise<RoomRecord> {
    for (let attempt = 0; attempt < 12; attempt++) {
      const now = this.now(),
        all = await this.store.presences(room.id),
        old = all[member];
      const reconnect = !old || now - old.seenAt >= CONNECTED;
      if (!ack && !reconnect && now - old.seenAt < 15_000) return room;
      const value: Presence = {
        seenAt: now,
        respondedAt: ack || reconnect ? now : old.respondedAt,
        pauseBaseline: pauseTotal(room, now),
        responsePauseBaseline:
          ack || reconnect ? pauseTotal(room, now) : old.responsePauseBaseline,
      };
      if (
        (ack || reconnect) &&
        room.status === "playing" &&
        room.settings.format === "live"
      ) {
        const previous = room.version;
        delete room.votes[member];
        room.audit.push({
          at: now,
          member,
          action: ack ? "Presence acknowledged" : "Seat reconnected",
        });
        if (
          await this.store.save(room, previous, id(), undefined, undefined, {
            member,
            value,
          })
        )
          return room;
        const current = await this.store.get(room.id);
        requireApi(current, "Room not found.", 404);
        room = current;
      } else {
        await this.store.presence(room.id, member, value);
        return room;
      }
    }
    throw new ApiError(
      409,
      "The room changed while reconnecting. Please retry.",
    );
  }
  async authenticate(roomId: string, raw: string) {
    const auth = await this.store.authenticate(
      await digest(secret(raw)),
      roomId,
    );
    requireApi(auth, "This private seat key is invalid.", 401);
    return auth.memberId;
  }
  async get(roomId: string, memberId: string) {
    const room = await this.store.get(roomId);
    requireApi(room, "Room not found.", 404);
    memberOf(room, memberId);
    return this.state(
      await this.advanceComputers(await this.touch(room, memberId)),
      memberId,
    );
  }
  /** Keep the heartbeat and deadlines current, but project private state only when changed. */
  async update(roomId: string, memberId: string, previousTag: string | null) {
    const stored = await this.store.get(roomId);
    requireApi(stored, "Room not found.", 404);
    memberOf(stored, memberId);
    const room = await this.advanceComputers(
        await this.touch(stored, memberId),
      ),
      now = this.now();
    const presence = await this.store.presences(room.id);
    syncClocks(room, now);
    const tag = `"${room.version}:${room.members.map((m) => Number(now - (presence[m.id]?.seenAt ?? 0) < CONNECTED)).join("")}:${clocks(
      room,
      presence,
      now,
    )
      .map((c) => Number(c.warning))
      .join("")}:${removalStates(room, presence, now)
      .map((r) => Number(r.eligible))
      .join("")}"`;
    return {
      tag,
      time: now,
      snapshot:
        tag === previousTag
          ? null
          : await this.state(room, memberId, { now, presence }),
    };
  }
  /** Lobby-only status: no board projection, presence query or presence heartbeat. */
  async seatSummary(roomId: string, memberId: string): Promise<SeatSummary> {
    const stored = await this.store.get(roomId);
    requireApi(stored, "Room not found.", 404);
    memberOf(stored, memberId);
    const room = await this.advanceComputers(stored);
    const member = memberOf(room, memberId);
    return {
      room: room.id,
      code: await this.store.roomCode(room.id),
      status: room.status,
      format: room.settings.format,
      canAct: decisionAccess(room, member).canAct,
      round: room.game?.round ?? 0,
      turnNames: decisionNames(room),
      paused: room.pause.since !== null,
    };
  }
  async list() {
    const rooms = await Promise.all(
      (await this.store.publicRooms())
        .filter((room) => room.members.length < room.settings.capacity)
        .map(async (room) =>
          summary(
            room,
            await this.store.presences(room.id),
            this.now(),
            await this.store.roomCode(room.id),
          ),
        ),
    );
    return rooms.filter((room) =>
      room.members.some((member) => member.connected),
    );
  }
  async create(body: {
    name: unknown;
    secret: unknown;
    settings: unknown;
    recovery?: unknown;
  }) {
    const hash = await digest(secret(body.secret)),
      existing = await this.store.authenticate(hash);
    if (existing) {
      const room = await this.store.get(existing.roomId);
      requireApi(room, "Room not found.", 404);
      await this.registerRecovery(room.id, existing.memberId, body.recovery);
      return this.state(room, existing.memberId);
    }
    const now = this.now(),
      member: Member = {
        id: id(),
        name: name(body.name),
        style: 0,
        ready: false,
        playerId: null,
      };
    const room: RoomRecord = {
      ...(this.application ? { application: this.application } : {}),
      id: id(),
      host: member.id,
      status: "waiting",
      settings: settings(body.settings),
      members: [member],
      game: null,
      version: 0,
      createdAt: now,
      updatedAt: now,
      clocks: {},
      votes: {},
      pause: { since: null, total: 0, votes: [] },
      audit: [{ at: now, member: member.id, action: "Room created" }],
    };
    this.setComputers(room);
    try {
      await this.store.insert(room, hash, member.id);
    } catch (error) {
      const recovered = await this.store.authenticate(hash);
      if (!recovered) throw error;
      await this.registerRecovery(
        recovered.roomId,
        recovered.memberId,
        body.recovery,
      );
      return this.get(recovered.roomId, recovered.memberId);
    }
    await this.touch(room, member.id);
    await this.registerRecovery(room.id, member.id, body.recovery);
    return this.state(room, member.id);
  }
  async join(
    roomId: string,
    body: { name: unknown; secret: unknown; recovery?: unknown },
  ) {
    const hash = await digest(secret(body.secret)),
      existing = await this.store.authenticate(hash);
    if (existing) {
      requireApi(
        existing.roomId === roomId,
        "Use a separate private key for this room.",
        409,
      );
      await this.registerRecovery(roomId, existing.memberId, body.recovery);
      return this.get(roomId, existing.memberId);
    }
    const newMember = id();
    for (let attempt = 0; attempt < 12; attempt++) {
      const recovered = await this.store.authenticate(hash);
      if (recovered) {
        requireApi(
          recovered.roomId === roomId,
          "Use a separate private key for this room.",
          409,
        );
        await this.registerRecovery(roomId, recovered.memberId, body.recovery);
        return this.get(roomId, recovered.memberId);
      }
      const room = await this.store.get(roomId);
      requireApi(room, "Room not found.", 404);
      requireApi(
        room.status === "waiting",
        "This game has already started.",
        409,
      );
      requireApi(
        room.members.length < room.settings.capacity,
        "This room is full.",
        409,
      );
      const previous = room.version;
      room.members.forEach(
        (member) => (member.ready = Boolean(member.computer)),
      );
      room.members.push({
        id: newMember,
        name: name(body.name),
        style: room.members.length,
        ready: false,
        playerId: null,
      });
      room.updatedAt = this.now();
      if (
        await this.store.save(room, previous, id(), undefined, {
          hash,
          member: newMember,
        })
      ) {
        await this.touch(room, newMember);
        await this.registerRecovery(room.id, newMember, body.recovery);
        return this.state(room, newMember);
      }
    }
    throw new ApiError(409, "The room changed. Please try joining again.");
  }
  async lobbyAction(
    roomId: string,
    who: string,
    action: string,
    body: Record<string, unknown>,
  ) {
    for (let attempt = 0; attempt < 12; attempt++) {
      const room = await this.store.get(roomId);
      requireApi(room, "Room not found.", 404);
      const member = memberOf(room, who),
        previous = room.version,
        now = this.now();
      let lionStart: { previous: number } | undefined;
      requireApi(
        !member.computer,
        "Computer seats are controlled by the server.",
        403,
      );
      requireApi(
        room.status === "waiting",
        "Lobby changes are closed after the game starts.",
        409,
      );
      if (action === "ready") {
        requireApi(
          canonical(body.settings) === canonical(room.settings),
          "Settings changed. Review them before getting ready.",
          409,
        );
        member.ready = body.ready === true;
      } else if (action === "settings") {
        requireApi(
          room.host === who,
          "Only the room host can change settings.",
          403,
        );
        const requested = body.settings as Partial<RoomSettings>;
        const next = settings({
          ...requested,
          actionMode:
            requested?.actionMode ?? room.settings.actionMode ?? "normal",
          homeSystems: requested?.homeSystems ?? room.settings.homeSystems,
          edition: requested?.edition ?? room.settings.edition,
        });
        requireApi(
          next.capacity >=
            room.members.filter((m) => !m.computer).length +
              (next.computers ?? 0),
          "There are more players than seats.",
        );
        room.settings = next;
        this.setComputers(room);
        room.members.forEach((m) => (m.ready = Boolean(m.computer)));
      } else if (action === "leave" || action === "remove-waiting") {
        const target = action === "leave" ? who : String(body.member);
        requireApi(
          action === "leave" || room.host === who,
          "Only the host can remove a waiting seat.",
          403,
        );
        memberOf(room, target);
        room.members = room.members.filter((m) => m.id !== target);
        room.members.forEach((m, i) => {
          m.style = i;
          m.ready = Boolean(m.computer);
        });
        const remainingHuman = room.members.find((m) => !m.computer);
        if (room.host === target && remainingHuman)
          room.host = remainingHuman.id;
        if (!remainingHuman) room.status = "finished";
        const computers = room.members.filter((m) => m.computer).length;
        if (computers) room.settings.computers = computers;
        else delete room.settings.computers;
        if (room.settings.computerDifficulties)
          room.settings.computerDifficulties = room.members
            .filter((m) => m.computer)
            .map((m) => m.computerDifficulty ?? "easier");
        room.audit.push({
          at: now,
          member: who,
          action: `Waiting seat closed: ${target}`,
        });
      } else if (action === "start") {
        requireApi(room.host === who, "Only the host can start the game.", 403);
        requireApi(
          body.version === room.version,
          "The roster changed. Review the room before starting.",
          409,
        );
        requireApi(
          room.members.length >= 2 && room.members.every((m) => m.ready),
          "Everyone must be ready; at least two players are needed.",
          409,
        );
        if (room.settings.format === "live") {
          const presences = await this.store.presences(room.id);
          requireApi(
            room.members.every(
              (m) =>
                m.computer || now - (presences[m.id]?.seenAt ?? 0) < CONNECTED,
            ),
            "Everyone must be connected to start a live game.",
            409,
          );
        }
        const random = new Uint32Array(1);
        crypto.getRandomValues(random);
        room.members.forEach((m, i) => (m.playerId = i));
        room.game = createGame(
          room.members.length,
          random[0],
          room.members.map((m) => m.name),
          {
            ...roomConfig(room.settings),
            ...(room.members.some((m) => m.computer)
              ? {
                  computerPlayers: room.members
                    .filter((m) => m.computer)
                    .map((m) => m.playerId!),
                  ...(room.members.some(
                    (m) => m.computer && m.computerDifficulty === "ultron",
                  )
                    ? {
                        ultronComputerPlayers: room.members
                          .filter(
                            (m) =>
                              m.computer && m.computerDifficulty === "ultron",
                          )
                          .map((m) => m.playerId!),
                      }
                    : {}),
                  ...(room.members.some(
                    (m) => m.computer && m.computerDifficulty === "harder",
                  )
                    ? {
                        harderComputerPlayers: room.members
                          .filter(
                            (m) =>
                              m.computer && m.computerDifficulty === "harder",
                          )
                          .map((m) => m.playerId!),
                      }
                    : {}),
                }
              : {}),
          },
        );
        if (
          room.game.config.edition === "expansion" &&
          room.game.players.some((p) => p.tribe?.animal === "lions" &&
            room.game!.config.ultronComputerPlayers?.includes(p.id))
        ) {
          lionStart = { previous: await this.store.ultronLionStarts() };
          room.game.config.ultronLionRotation = lionRotationForStart(lionStart.previous);
        }
        if (this.application) room.application = this.application;
        room.status = "playing";
        syncClocks(room, now);
        room.audit.push({
          at: now,
          member: who,
          action: "Game started with the reviewed roster/settings",
        });
      } else throw new ApiError(404, "Unknown lobby action.");
      room.updatedAt = now;
      if (await this.store.save(room, previous, id(), undefined, undefined, undefined, lionStart))
        return action === "leave"
          ? { left: true }
          : this.state(await this.advanceComputers(room), who);
    }
    throw new ApiError(409, "The room changed. Please try again.");
  }
  async command(roomId: string, who: string, request: CommandRequest) {
    requireApi(
      typeof request.id === "string" &&
        /^[a-zA-Z0-9_-]{8,80}$/.test(request.id),
      "A command ID is required.",
    );
    requireApi(
      request.command &&
        typeof request.command === "object" &&
        request.command.type !== "forfeit",
      "This command is not available.",
      403,
    );
    const fingerprint = await digest(canonical(request.command));
    for (let attempt = 0; attempt < 12; attempt++) {
      const room = await this.store.get(roomId);
      requireApi(room, "Room not found.", 404);
      const member = memberOf(room, who),
        previous = room.version,
        g = room.game,
        now = this.now();
      requireApi(
        !member.computer,
        "Computer seats are controlled by the server.",
        403,
      );
      syncClocks(room, now);
      requireApi(
        g && room.status !== "waiting",
        "The game has not started.",
        409,
      );
      const prior = await this.store.receipt(roomId, who, request.id);
      if (prior) {
        requireApi(
          prior.digest === fingerprint,
          "This command ID was already used for a different choice.",
          409,
        );
        return { snapshot: await this.state(room, who), accepted: request.id };
      }
      requireApi(room.pause.since === null, "The game is paused.", 409);
      requireApi(
        member.playerId !== null && !g.players[member.playerId].forfeited,
        "This seat has forfeited.",
        403,
      );
      const owner = decisionOwners(g).find(
        (o) => decisionActor(g, o) === member.playerId,
      );
      requireApi(owner !== undefined, "It is not your decision.", 403);
      requireApi(
        request.decisionId === decisionKey(g, owner),
        "The decision changed. Refresh your choices.",
        409,
      );
      requireApi(
        request.revision === g.revision ||
          request.command.type === "bid" ||
          Boolean(simultaneousKey(g, owner)),
        "The game changed. Refresh your choices.",
        409,
      );
      let next: Game;
      try {
        next = applyCommand(g, owner, request.command);
      } catch (error) {
        throw new ApiError(
          422,
          error instanceof Error ? error.message : "This choice is not legal.",
        );
      }
      const before = actionView(g, owner),
        after = actionView(next, owner);
      const recovery = after.pending?.kind === "reserve" ? after.pending : null;
      const notice =
        reserveNotice(after) ??
        (recovery
          ? {
              title: "Reserve shortfall",
              messages: [
                ...recovery.messages,
                ...(hasTech(next, recovery.owner, "flexible-economy")
                  ? [
                      "Flexible economy can return Credits to Reserve before applying this effect.",
                    ]
                  : []),
              ],
            }
          : null);
      const predictable =
        notice &&
        request.command.type !== "completeReserve" &&
        (!recovery || recovery.owner === owner) &&
        after.turn === before.turn &&
        !revealsHiddenInformation(before, after);
      const warnings = request.confirmIntent
        ? []
        : intentWarnings(before, request.command);
      if (predictable && !request.confirmReserve)
        warnings.push(...notice.messages);
      if (
        request.command.type === "completeReserve" &&
        before.pending?.kind === "reserve" &&
        !request.confirmReserve
      ) {
        const available = Math.min(
          before.players[before.pending.owner].reserve,
          before.pending.remaining,
        );
        const applied =
          before.pending.effect.kind === "reinforce"
            ? Object.values(request.command.ships ?? {}).reduce(
                (a, b) => a + b,
                0,
              )
            : available;
        if (applied < before.pending.remaining)
          warnings.push(
            `${before.pending.label} needs ${before.pending.remaining} more rockets; only ${applied} will be applied. Flexible economy can return Credits to Reserve before applying this effect.`,
          );
      }
      if (warnings.length)
        return {
          confirmation: {
            title: predictable ? notice.title : "Check this decision",
            messages: warnings,
            reserve:
              Boolean(predictable) ||
              request.command.type === "completeReserve",
          },
          snapshot: await this.state(room, who),
        };
      if (predictable && request.confirmReserve)
        next = applyCommand(next, owner, {
          type:
            after.pending?.kind === "reserve" ? "finishReserve" : "acknowledge",
        });
      member.historyFrom = g.revision;
      room.game = stabilize(next);
      room.status = room.game.phase === "finished" ? "finished" : "playing";
      room.updatedAt = now;
      delete room.votes[who];
      if (room.resetVotes) delete room.resetVotes[who];
      syncClocks(room, now);
      room.audit.push({
        at: now,
        member: who,
        action: `Accepted ${request.command.type}${owner !== member.playerId ? ` on behalf of player ${owner}` : ""}`,
      });
      if (
        await this.store.save(room, previous, id(), {
          member: who,
          id: request.id,
          digest: fingerprint,
        })
      ) {
        return {
          snapshot: await this.state(
            await this.advanceComputers(await this.touch(room, who, true)),
            who,
          ),
          accepted: request.id,
        };
      }
    }
    throw new ApiError(
      409,
      "Another decision arrived at the same time. Refresh and try again.",
    );
  }
  async playAction(
    roomId: string,
    who: string,
    action: string,
    body: Record<string, unknown>,
  ) {
    for (let attempt = 0; attempt < 12; attempt++) {
      const room = await this.store.get(roomId);
      requireApi(room, "Room not found.", 404);
      const member = memberOf(room, who),
        previous = room.version,
        now = this.now();
      requireApi(
        !member.computer,
        "Computer seats are controlled by the server.",
        403,
      );
      requireApi(
        room.game && room.status === "playing",
        "This game is not active.",
        409,
      );
      requireApi(
        member.playerId !== null && !isForfeited(room, member),
        "This seat has forfeited.",
        403,
      );
      syncClocks(room, now);
      if (action === "ack-presence") {
        return this.state(await this.touch(room, who, true), who);
      }
      if (action === "pause") {
        if (body.resume === true) {
          if (room.pause.since !== null)
            room.pause.total += now - room.pause.since;
          room.pause.since = null;
          room.pause.votes = [];
          delete room.pause.requestId;
          delete room.pause.requester;
        } else {
          requireApi(
            room.pause.since === null,
            "The table is already paused.",
            409,
          );
          if (body.requestId !== undefined)
            requireApi(
              body.requestId === room.pause.requestId,
              "This pause request has changed.",
              409,
            );
          if (body.agree === false) {
            requireApi(
              room.pause.requestId && room.pause.requester,
              "There is no pause request to decline.",
              409,
            );
            room.notices = [
              ...(room.notices ?? []),
              {
                id: id(),
                member: room.pause.requester,
                text: `${member.name} disagreed. Your pause request was cancelled.`,
              },
            ].slice(-50);
            room.pause.votes = [];
            delete room.pause.requestId;
            delete room.pause.requester;
          } else {
            if (!room.pause.requestId) {
              room.pause.requestId = id();
              room.pause.requester = who;
              room.pause.votes = [];
            }
            room.pause.votes = [...new Set([...room.pause.votes, who])];
            if (
              room.members
                .filter((m) => !m.computer && !isForfeited(room, m))
                .every((m) => room.pause.votes.includes(m.id))
            )
              room.pause.since = now;
          }
        }
        room.audit.push({
          at: now,
          member: who,
          action:
            body.resume === true
              ? "Table resumed"
              : body.agree === false
                ? "Table pause declined"
                : "Table pause requested",
          details: {
            paused: room.pause.since !== null,
            approvals: room.pause.votes.slice(),
          },
        });
      } else if (action === "resign" || action === "vote-remove") {
        requireApi(
          room.pause.since === null,
          "Resume the table before removing a player.",
          409,
        );
        let target = member;
        if (action === "vote-remove") {
          target = memberOf(room, String(body.member));
          const state = removalStates(
            room,
            await this.store.presences(room.id),
            now,
          ).find((v) => v.memberId === target.id);
          requireApi(
            state?.eligible && state.voters.includes(who),
            "This removal vote is not currently available.",
            409,
          );
          if (body.ballot !== undefined)
            requireApi(
              body.ballot === state.ballot,
              "This idle-removal vote has changed.",
              409,
            );
          requireApi(
            body.choice === undefined ||
              body.choice === "remove" ||
              body.choice === "reset",
            "Choose removal or a timer reset.",
          );
          const reset = body.choice === "reset";
          state.yes = state.yes.filter((v) => v !== who);
          state.reset = state.reset.filter((v) => v !== who);
          (reset ? state.reset : state.yes).push(who);
          room.votes[target.id] = state.yes;
          (room.resetVotes ??= {})[target.id] = state.reset;
          (room.ballots ??= {})[target.id] = state.ballot;
          room.audit.push({
            at: now,
            member: who,
            action: reset ? "Idle timer reset vote" : "Idle removal vote",
            details: {
              target: target.id,
              electorate: state.voters,
              approvals: state.yes,
              resets: state.reset,
              needed: state.needed,
              format: room.settings.format,
              decision: room.clocks[target.id] ?? null,
            },
          });
          if (state.reset.length >= state.needed) {
            (room.idleResets ??= {})[target.id] = {
              at: now,
              pauseBaseline: pauseTotal(room, now),
            };
            delete room.votes[target.id];
            delete room.resetVotes[target.id];
            delete room.ballots[target.id];
            room.audit.push({
              at: now,
              member: who,
              action: `Idle timer reset: ${target.name}`,
            });
            room.notices = [
              ...(room.notices ?? []),
              {
                id: id(),
                member: target.id,
                text: "The other players voted to reset your idle timer.",
              },
            ].slice(-50);
            room.updatedAt = now;
            if (await this.store.save(room, previous, id()))
              return this.state(room, who);
            continue;
          }
          if (state.yes.length < state.needed) {
            room.updatedAt = now;
            if (await this.store.save(room, previous, id()))
              return this.state(room, who);
            continue;
          }
        }
        requireApi(
          target.playerId !== null && !isForfeited(room, target),
          "This player has already forfeited.",
          409,
        );
        room.game = stabilize(
          applyCommand(room.game, room.game.turn, {
            type: "forfeit",
            player: target.playerId,
          }),
        );
        room.status = room.game.phase === "finished" ? "finished" : "playing";
        if (room.host === target.id) {
          const nextHost = room.members.find(
            (m) => !m.computer && !isForfeited(room, m),
          );
          if (nextHost) room.host = nextHost.id;
        }
        room.votes = {};
        room.resetVotes = {};
        room.ballots = {};
        room.pause.votes = [];
        delete room.pause.requestId;
        delete room.pause.requester;
        syncClocks(room, now);
        room.audit.push({
          at: now,
          member: who,
          action: `${action === "resign" ? "Voluntary resignation" : "Approved idle removal"}: ${target.name}`,
        });
      } else throw new ApiError(404, "Unknown game action.");
      room.updatedAt = now;
      if (await this.store.save(room, previous, id()))
        return this.state(await this.advanceComputers(room), who);
    }
    throw new ApiError(409, "The room changed. Please try again.");
  }
}
