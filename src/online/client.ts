import type { Command, Game } from "../types.js";
import { isWordCode, normalizeCode, wordCode } from "./codes.js";
import type {
  CommandReply,
  CommandRequest,
  OnlineSnapshot,
  RoomSettings,
  RoomSummary,
  SeatSummary,
} from "./protocol.js";

type StorageLike = Pick<Storage, "getItem" | "setItem">;
export interface SeatRecord {
  room: string;
  secret: string;
  member: string;
  name: string;
  format: string;
  updatedAt: number;
  pending: CommandRequest | null;
  recovery?: string;
  code?: string;
  status?: string;
  yourTurn?: boolean;
  turnNames?: string[];
  paused?: boolean;
}
export class ConnectionError extends Error {
  constructor(
    message: string,
    readonly status = 0,
  ) {
    super(message);
  }
}
const KEY = "space-force.online.seats.v1";
export function freshSecret(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}
const commandId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)))
    .map((n) => n.toString(16).padStart(2, "0"))
    .join("");
const recoveryConflict = (error: unknown) =>
  error instanceof ConnectionError &&
  error.status === 409 &&
  error.message === "Private recovery code already in use.";
export class OnlineClient {
  readonly seats: Record<string, SeatRecord> = {};
  private seatRefreshCursor = 0;
  private pendingJoin: {
    room: string | null;
    secret: string;
    name: string;
    settings?: RoomSettings;
    recovery: string;
  } | null = null;
  constructor(
    readonly storage?: StorageLike,
    readonly fetcher: typeof fetch = fetch.bind(globalThis),
    readonly base = "/api",
  ) {
    try {
      const saved = JSON.parse(storage?.getItem(KEY) ?? "{}");
      if (saved && typeof saved === "object")
        for (const [room, record] of Object.entries(saved)) {
          const item = record as SeatRecord;
          if (
            /^[a-f0-9-]{36}$/.test(room) &&
            /^[A-Za-z0-9_-]{43}$/.test(item.secret ?? "")
          )
            this.seats[room] = item;
        }
    } catch {
      /* A blocked or corrupted browser store does not prevent a session. */
    }
  }
  save() {
    try {
      this.storage?.setItem(KEY, JSON.stringify(this.seats));
    } catch {
      /* Recovery keys remain available to copy. */
    }
  }
  async request(
    path: string,
    method = "GET",
    data?: unknown,
    token?: string,
    etag?: string,
  ): Promise<{
    data: unknown;
    etag: string | null;
    time: number | null;
    unchanged: boolean;
  }> {
    const controller = new AbortController(),
      timer = setTimeout(() => controller.abort(), 20_000);
    try {
      const response = await this.fetcher(`${this.base}${path}`, {
        method,
        headers: {
          ...(data === undefined ? {} : { "Content-Type": "application/json" }),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(etag ? { "If-None-Match": etag } : {}),
        },
        ...(data === undefined ? {} : { body: JSON.stringify(data) }),
        signal: controller.signal,
        cache: "no-store",
        credentials: "same-origin",
        redirect: "error",
      });
      if (response.status === 304)
        return {
          data: null,
          etag: etag ?? null,
          time: Number(response.headers.get("X-Server-Time")) || null,
          unchanged: true,
        };
      let value: unknown;
      try {
        value = await response.json();
      } catch {
        throw new ConnectionError(
          "The game server is not available at this address.",
          response.status >= 400 ? response.status : 503,
        );
      }
      if (!response.ok)
        throw new ConnectionError(
          String(
            (value as { error?: string }).error ??
              "The request could not be completed.",
          ),
          response.status,
        );
      return {
        data: value,
        etag: response.headers.get("ETag"),
        time: Number(response.headers.get("X-Server-Time")) || null,
        unchanged: false,
      };
    } catch (error) {
      if (error instanceof ConnectionError) throw error;
      throw new ConnectionError(
        "Connection lost. Reconnect and retry the last action to check its result.",
      );
    } finally {
      clearTimeout(timer);
    }
  }
  async available() {
    try {
      return Boolean((await this.request("/health")).data);
    } catch {
      return false;
    }
  }
  async rooms(): Promise<RoomSummary[]> {
    return ((await this.request("/rooms")).data as { rooms: RoomSummary[] })
      .rooms;
  }
  async refreshSeats(format?: string) {
    const records = Object.values(this.seats).filter(
      (record) =>
        record.status !== "finished" && (!format || record.format === format),
    );
    const start =
      this.seatRefreshCursor < records.length ? this.seatRefreshCursor : 0;
    const batch = records.slice(start, start + 20);
    this.seatRefreshCursor =
      start + batch.length < records.length ? start + batch.length : 0;
    await Promise.allSettled(
      batch.map(async (record) => {
        const info = (
          await this.request(
            `/rooms/${record.room}/summary`,
            "GET",
            undefined,
            record.secret,
          )
        ).data as SeatSummary;
        Object.assign(record, {
          yourTurn: info.canAct,
          status: info.status,
          code: info.code ?? record.code,
          format: info.format ?? record.format,
          turnNames: info.turnNames ?? record.turnNames,
          paused: info.paused ?? record.paused,
        });
      }),
    );
    this.save();
  }
  remember(snapshot: OnlineSnapshot, secret: string, recovery?: string) {
    const member = snapshot.room.members.find((m) => m.id === snapshot.you)!;
    const old = this.seats[snapshot.room.id];
    this.seats[snapshot.room.id] = {
      room: snapshot.room.id,
      secret,
      member: snapshot.you,
      name: member.name,
      format: snapshot.room.settings.format,
      updatedAt: snapshot.serverTime,
      pending: old?.pending ?? null,
      recovery: recovery ?? old?.recovery,
      code: snapshot.room.code,
      status: snapshot.room.status,
      yourTurn: snapshot.canAct,
      turnNames: snapshot.turnNames?.slice(),
      paused: snapshot.paused,
    };
    this.save();
  }
  async create(name: string, settings: RoomSettings): Promise<RoomSession> {
    if (
      !this.pendingJoin ||
      this.pendingJoin.room !== null ||
      this.pendingJoin.name !== name ||
      JSON.stringify(this.pendingJoin.settings) !== JSON.stringify(settings)
    )
      this.pendingJoin = {
        room: null,
        name,
        settings,
        secret: freshSecret(),
        recovery: wordCode(),
      };
    const join = this.pendingJoin;
    const snapshot = await this.joinRequest("/rooms", join);
    this.remember(snapshot, join.secret, join.recovery);
    this.pendingJoin = null;
    return new RoomSession(this, snapshot.room.id, snapshot);
  }
  async join(room: string, name: string): Promise<RoomSession> {
    room = normalizeCode(room);
    const previous = Object.values(this.seats).find(
      (seat) => seat.code === room,
    );
    if (previous) return this.resume(previous.room);
    if (this.seats[room]) return this.resume(room);
    if (!/^[a-f0-9-]{36}$/.test(room)) {
      room = (
        (await this.request(`/rooms/${encodeURIComponent(room)}/identity`))
          .data as { id: string }
      ).id;
      if (this.seats[room]) return this.resume(room);
    }
    if (
      !this.pendingJoin ||
      this.pendingJoin.room !== room ||
      this.pendingJoin.name !== name
    )
      this.pendingJoin = {
        room,
        name,
        secret: freshSecret(),
        recovery: wordCode(),
      };
    const join = this.pendingJoin;
    const snapshot = await this.joinRequest(`/rooms/${room}/join`, join);
    this.remember(snapshot, join.secret, join.recovery);
    this.pendingJoin = null;
    return new RoomSession(this, snapshot.room.id, snapshot);
  }
  private async joinRequest(
    path: string,
    join: {
      name: string;
      secret: string;
      recovery: string;
      settings?: RoomSettings;
    },
  ): Promise<OnlineSnapshot> {
    for (let attempt = 0; attempt < 8; attempt++) {
      try {
        return (
          await this.request(path, "POST", {
            name: join.name,
            settings: join.settings,
            secret: join.secret,
            recovery: join.recovery,
          })
        ).data as OnlineSnapshot;
      } catch (error) {
        if (!recoveryConflict(error) || attempt === 7) throw error;
        join.recovery = wordCode(); // Keep the original seat token so a retry cannot claim a second seat.
      }
    }
    throw new ConnectionError("Please try joining again.");
  }
  async resume(room: string): Promise<RoomSession> {
    const record = this.seats[room];
    if (!record)
      throw new ConnectionError(
        "Enter your private recovery key to resume this seat.",
        401,
      );
    const snapshot = (
      await this.request(`/rooms/${room}`, "GET", undefined, record.secret)
    ).data as OnlineSnapshot;
    this.remember(snapshot, record.secret);
    await this.ensureRecovery(room);
    return new RoomSession(this, room, snapshot);
  }
  private async ensureRecovery(room: string) {
    const record = this.seats[room];
    if (!record.recovery || record.recovery.split("-").length !== 3) {
      for (let attempt = 0; attempt < 8; attempt++) {
        const recovery = wordCode();
        try {
          await this.request(
            `/rooms/${room}/recovery`,
            "POST",
            { key: recovery },
            record.secret,
          );
          record.recovery = recovery;
          this.save();
          return;
        } catch (error) {
          if (!recoveryConflict(error) || attempt === 7) throw error;
        }
      }
    }
  }
  async recover(value: string): Promise<RoomSession> {
    const words = normalizeCode(value);
    if (isWordCode(words)) {
      const token = freshSecret();
      const snapshot = (
        await this.request("/recover", "POST", { key: words, secret: token })
      ).data as OnlineSnapshot;
      this.remember(snapshot, token, words);
      await this.ensureRecovery(snapshot.room.id);
      return new RoomSession(this, snapshot.room.id, snapshot);
    }
    const [room, secret] = value.trim().split(".");
    if (
      !/^[a-f0-9-]{36}$/.test(room ?? "") ||
      !/^[A-Za-z0-9_-]{43}$/.test(secret ?? "")
    )
      throw new ConnectionError(
        "Enter the complete private recovery key.",
        400,
      );
    const snapshot = (
      await this.request(`/rooms/${room}`, "GET", undefined, secret)
    ).data as OnlineSnapshot;
    this.remember(snapshot, secret);
    await this.ensureRecovery(room);
    return new RoomSession(this, room, snapshot);
  }
  forget(room: string) {
    delete this.seats[room];
    this.save();
  }
}
export class RoomSession {
  serverOffset = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private polling = false;
  private stopped = true;
  private etag: string | undefined;
  private generation = 0;
  private refreshing: {
    generation: number;
    promise: Promise<OnlineSnapshot>;
  } | null = null;
  private page?: Document;
  private failures = 0;
  private wake = false;
  onUpdate: ((state: OnlineSnapshot) => void) | null = null;
  onConnection: ((online: boolean, message: string) => void) | null = null;
  onClosed: ((message: string) => void) | null = null;
  constructor(
    readonly client: OnlineClient,
    readonly room: string,
    public snapshot: OnlineSnapshot,
  ) {
    this.serverOffset = snapshot.serverTime - Date.now();
  }
  get record() {
    return this.client.seats[this.room];
  }
  get pending() {
    return Boolean(this.record?.pending);
  }
  get recoveryKey() {
    return this.record.recovery ?? `${this.room}.${this.record.secret}`;
  }
  refresh(): Promise<OnlineSnapshot> {
    if (this.refreshing) {
      if (this.refreshing.generation === this.generation)
        return this.refreshing.promise;
      return this.refreshing.promise
        .catch(() => undefined)
        .then(() => this.refresh());
    }
    const operation = {
      generation: this.generation,
      promise: Promise.resolve(this.snapshot),
    };
    operation.promise = this.readSnapshot().finally(() => {
      if (this.refreshing === operation) this.refreshing = null;
    });
    this.refreshing = operation;
    return operation.promise;
  }
  private async readSnapshot(): Promise<OnlineSnapshot> {
    const result = await this.client.request(
      `/rooms/${this.room}`,
      "GET",
      undefined,
      this.record.secret,
      this.etag,
    );
    if (result.time) this.serverOffset = result.time - Date.now();
    this.etag = result.etag ?? this.etag;
    if (!result.unchanged) {
      const next = result.data as OnlineSnapshot;
      if (next.room.id !== this.room || next.you !== this.record.member)
        throw new ConnectionError(
          "This response does not match your seat.",
          403,
        );
      if (next.room.version >= this.snapshot.room.version) {
        this.snapshot = next;
        this.client.remember(next, this.record.secret);
        this.onUpdate?.(next);
      }
    }
    this.onConnection?.(true, "");
    return this.snapshot;
  }
  start(page = typeof document === "undefined" ? undefined : document) {
    this.stop();
    this.page = page;
    page?.addEventListener("visibilitychange", this.activityChanged);
    page?.defaultView?.addEventListener("online", this.activityChanged);
    page?.defaultView?.addEventListener("offline", this.activityChanged);
    this.stopped = false;
    this.failures = 0;
    this.wake = false;
    void this.poll();
  }
  stop() {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.page?.removeEventListener("visibilitychange", this.activityChanged);
    this.page?.defaultView?.removeEventListener("online", this.activityChanged);
    this.page?.defaultView?.removeEventListener(
      "offline",
      this.activityChanged,
    );
    this.page = undefined;
  }
  private canPoll() {
    return (
      !this.stopped &&
      this.snapshot.room.status !== "finished" &&
      this.page?.defaultView?.navigator.onLine !== false &&
      !(
        this.page?.visibilityState === "hidden" &&
        this.snapshot.room.settings.format === "async"
      )
    );
  }
  private activityChanged = () => {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (!this.canPoll()) return;
    if (this.page?.visibilityState === "hidden") this.schedulePoll();
    else if (this.polling) this.wake = true;
    else void this.poll();
  };
  private schedulePoll() {
    if (!this.canPoll()) return;
    if (this.timer) clearTimeout(this.timer);
    const delay =
      this.snapshot.room.settings.format === "live"
        ? this.page?.visibilityState === "hidden"
          ? 20_000
          : 2000
        : 10_000;
    this.timer = setTimeout(
      () => {
        this.timer = null;
        void this.poll();
      },
      this.wake ? 0 : Math.min(60_000, delay * 2 ** Math.min(this.failures, 5)),
    );
    this.wake = false;
  }
  private async poll() {
    if (!this.canPoll() || this.polling) return;
    this.polling = true;
    try {
      await this.refresh();
      this.failures = 0;
    } catch (error) {
      this.failures++;
      if (
        error instanceof ConnectionError &&
        error.status === 403 &&
        error.message.includes("seat is no longer")
      ) {
        this.stop();
        this.client.forget(this.room);
        this.onClosed?.(
          "Your waiting seat was removed. You can join another game.",
        );
        return;
      }
      this.onConnection?.(
        false,
        error instanceof Error ? error.message : "Reconnecting…",
      );
    } finally {
      this.polling = false;
      this.schedulePoll();
    }
  }
  async action(action: string, data: unknown = {}): Promise<OnlineSnapshot> {
    const snapshot = (
      await this.client.request(
        `/rooms/${this.room}/${action}`,
        "POST",
        data,
        this.record.secret,
      )
    ).data as OnlineSnapshot;
    this.etag = undefined;
    this.generation++;
    if (snapshot.room.version >= this.snapshot.room.version)
      this.snapshot = snapshot;
    this.client.remember(this.snapshot, this.record.secret);
    this.onUpdate?.(this.snapshot);
    return this.snapshot;
  }
  async leave() {
    await this.client.request(
      `/rooms/${this.room}/leave`,
      "POST",
      {},
      this.record.secret,
    );
    this.stop();
    this.client.forget(this.room);
  }
  async submit(
    command: Command,
    revision: number,
    accepted?: { intent: boolean; reserve: boolean },
  ): Promise<CommandReply> {
    if (this.pending)
      throw new ConnectionError(
        "Retry the last action before making another choice.",
      );
    const request: CommandRequest = {
      id: commandId(),
      revision,
      decisionId: this.snapshot.decisionId ?? "",
      command,
      confirmIntent: accepted?.intent ?? false,
      confirmReserve: accepted?.reserve ?? false,
    };
    this.record.pending = request;
    this.client.save();
    return this.finishRequest(request);
  }
  async retry(): Promise<{ command: Command; reply: CommandReply }> {
    const request = this.record.pending;
    if (!request)
      throw new ConnectionError("There is no pending action to retry.");
    return {
      command: request.command,
      reply: await this.finishRequest(request),
    };
  }
  private async finishRequest(request: CommandRequest): Promise<CommandReply> {
    try {
      const reply = (
        await this.client.request(
          `/rooms/${this.room}/command`,
          "POST",
          request,
          this.record.secret,
        )
      ).data as CommandReply;
      this.record.pending = null;
      this.client.save();
      this.etag = undefined;
      this.generation++;
      if (reply.snapshot.room.version >= this.snapshot.room.version)
        this.snapshot = reply.snapshot;
      else reply.snapshot = this.snapshot;
      this.client.remember(this.snapshot, this.record.secret);
      return reply;
    } catch (error) {
      if (
        error instanceof ConnectionError &&
        error.status >= 400 &&
        error.status < 500
      ) {
        this.record.pending = null;
        this.client.save();
        void this.refresh().catch(() => {});
      }
      throw error;
    }
  }
}
/** Renderer-only shape: placeholders never enter engine execution or the network. */
export function renderGame(snapshot: OnlineSnapshot): Game {
  const view = snapshot.game!;
  const events = Array<string>(view.eventsRemaining).fill("event.hidden");
  snapshot.peek.forEach((card, i) => (events[i] = card));
  return {
    ...view,
    seed: 0,
    rng: 0,
    events,
    exploreBag: Array(view.exploreRemaining).fill("credit1"),
    commands: [],
    systems: view.systems.map((s) => ({
      ...s,
      template: s.template ?? "system.asimov",
      planets: s.planets.map((p) => ({
        ...p,
        explore: p.explore === "hidden" ? "credit1" : p.explore,
      })),
    })),
    turn:
      view.pending?.kind === "bid" &&
      snapshot.canAct &&
      snapshot.playerId !== null
        ? snapshot.playerId
        : view.turn,
  };
}
