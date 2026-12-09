import { CONSENT_TEXT, CONSENT_VERSION } from "./community-content.js";
import { readBody } from "./http-utils.js";
import { scoreGame } from "./engine.js";
import { ART, CARD_MAP } from "./content.js";
import { RELEASE_VERSION } from "./version.js";
import { ApiError, digest } from "./online/service.js";
import type { RoomRecord, RoomStore, SqlQuery } from "./online/store.js";

export interface AdministrationConfig {
  ownerEmail?: string;
  trustedSitesIdentity?: boolean;
  localAdminToken?: string;
  communitySecret?: string;
  publicOrigin?: string;
  release?: { version: string; commit: string; changelog: string };
  now?: () => number;
}
const privateHeaders = {
  "Cache-Control": "private,no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  Vary: "Cookie, Authorization",
};
const json = (value: unknown, status = 200) =>
  Response.json(value, { status, headers: privateHeaders });
function check(
  condition: unknown,
  message: string,
  status = 400,
): asserts condition {
  if (!condition) throw new ApiError(status, message);
}
const uuid = /^[a-f0-9-]{36}$/;
const feedbackStates = ["new", "reviewing", "resolved"];
const categories = ["bug", "rules", "suggestion", "other"];

export function isCommunityRoute(method: string, path: string): boolean {
  if (
    method === "POST" &&
    [
      "/api/subscriptions",
      "/api/subscriptions/withdraw",
      "/api/feedback",
    ].includes(path)
  )
    return true;
  if (
    method === "GET" &&
    /^\/api\/admin\/(?:session|games|subscribers|feedback|audit|changelog|games\.csv|subscribers\.csv|feedback\.csv|games\/[a-f0-9-]{36})$/.test(
      path,
    )
  )
    return true;
  return (
    method === "POST" &&
    /^\/api\/admin\/(?:subscribers|feedback)\/[a-f0-9-]{36}$/.test(path)
  );
}
function email(value: unknown, optional = false): string | null {
  if (optional && (value === undefined || value === "" || value === null))
    return null;
  check(typeof value === "string", "Enter an email address.");
  const address = value.trim().toLowerCase();
  check(
    address.length <= 254 &&
      /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(
        address,
      ),
    "Enter a valid email address.",
  );
  return address;
}
function text(
  value: unknown,
  maximum: number,
  label: string,
  minimum = 0,
): string {
  check(
    typeof value === "string" &&
      value.trim().length >= minimum &&
      value.length <= maximum,
    `Check ${label}.`,
  );
  return value.trim();
}
async function keyed(secret: string | undefined, value: string) {
  check(
    secret && secret.length >= 32,
    "Subscriptions are temporarily unavailable. Please try again later.",
    503,
  );
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const bytes = new Uint8Array(
    await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value)),
  );
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}
function token() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}
async function adminIdentity(
  request: Request,
  config: AdministrationConfig,
): Promise<string> {
  if (config.trustedSitesIdentity) {
    const id = request.headers.get("oai-authenticated-user-id"),
      address = request.headers.get("oai-authenticated-user-email");
    check(id && address, "Sign in with ChatGPT to open administration.", 401);
    check(
      config.ownerEmail &&
        address.toLowerCase() === config.ownerEmail.toLowerCase(),
      "This account does not have administration access.",
      403,
    );
    return id;
  }
  const supplied = /^Bearer (.+)$/.exec(
    request.headers.get("authorization") ?? "",
  )?.[1];
  check(
    config.localAdminToken && config.localAdminToken.length >= 32 && supplied,
    "Administration requires an operator access token on this server.",
    401,
  );
  check(
    (await digest(supplied)) === (await digest(config.localAdminToken)),
    "Administration access was denied.",
    403,
  );
  return "local-operator";
}
/** CSV quoting also prevents formulas in display names, addresses and feedback. */
export function csv(rows: unknown[][]): string {
  return (
    "\uFEFF" +
    rows
      .map((row) =>
        row
          .map((value) => {
            let cell =
              value === null || value === undefined ? "" : String(value);
            if (/^[\s\x00-\x1f]*[=+@-]|^[\t\r]/.test(cell)) cell = "'" + cell;
            return `"${cell.replaceAll('"', '""')}"`;
          })
          .join(","),
      )
      .join("\r\n") +
    "\r\n"
  );
}
const download = (rows: unknown[][], name: string, next?: number) =>
  new Response(csv(rows), {
    headers: {
      ...privateHeaders,
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="space-force-${name}.csv"`,
      ...(next === undefined ? {} : { "X-Next-Offset": String(next) }),
    },
  });
function page(url: URL) {
  const offset = Number(url.searchParams.get("offset") ?? 0);
  check(
    Number.isInteger(offset) && offset >= 0 && offset <= 1_000_000,
    "Invalid page.",
  );
  return offset;
}
const timestamp = (value: unknown) =>
  value ? new Date(Number(value)).toISOString() : "";
function filters(url: URL) {
  const where: string[] = [],
    params: unknown[] = [];
  for (const [key, column] of [
    ["status", "status"],
    ["format", "json_extract(data,'$.settings.format')"],
    ["players", "json_array_length(data,'$.game.players')"],
    ["release", "json_extract(data,'$.game.engine')"],
  ]) {
    const value = url.searchParams.get(key);
    if (value) {
      check(value.length <= 40, "Filter is too long.");
      where.push(`${column}=?`);
      params.push(key === "players" ? Number(value) : value);
    }
  }
  for (const [key, comparison] of [
    ["from", ">="],
    ["to", "<="],
  ]) {
    const value = url.searchParams.get(key);
    if (value) {
      const at = Date.parse(
        value + (key === "to" ? "T23:59:59.999Z" : "T00:00:00Z"),
      );
      check(Number.isFinite(at), "Choose a valid date.");
      where.push(`updated_at${comparison}?`);
      params.push(at);
    }
  }
  const query = url.searchParams.get("q")?.trim();
  if (query) {
    check(query.length <= 100, "Search is too long.");
    where.push(
      "(id LIKE ? ESCAPE '\\' OR json_extract(data,'$.members') LIKE ? ESCAPE '\\')",
    );
    const value = `%${query.replace(/[\\%_]/g, "\\$&")}%`;
    params.push(value, value);
  }
  return { sql: where.length ? " WHERE " + where.join(" AND ") : "", params };
}
function gameSummary(room: RoomRecord) {
  const g = room.game,
    complete = g?.phase === "finished";
  return {
    id: room.id,
    status: room.status,
    completed: Boolean(complete),
    createdAt: room.createdAt,
    startedAt:
      room.startedAt ??
      room.audit.find((entry) => entry.action.startsWith("Game started"))?.at ??
      null,
    updatedAt: room.updatedAt,
    endedAt: complete ? (room.endedAt ?? room.updatedAt) : null,
    players:
      g?.players.map((p) => ({
        id: p.id,
        name: p.name,
        forfeited: Boolean(p.forfeited),
      })) ??
      room.members.map((m) => ({
        id: m.playerId,
        name: m.name,
        forfeited: false,
      })),
    settings: room.settings,
    release: g?.engine ?? null,
    application: room.application ?? null,
    content: g?.content ?? null,
    schema: g?.schema ?? null,
    phase: g?.phase ?? "waiting",
    round: g?.round ?? 0,
    endReason: complete ? (g?.endReason ?? "normal_completion") : "unfinished",
    scores: g ? (complete ? g.scores : scoreGame(g)) : [],
    scoreLabel: complete ? "Final scores" : "Provisional position scores",
    winners: complete ? (g?.winners ?? []) : [],
  };
}
async function audit(
  store: RoomStore,
  at: number,
  actor: string,
  action: string,
  target: string | null = null,
  details: unknown = {},
) {
  await store.db.query(
    "INSERT INTO sf_admin_audit(id,at,actor,action,target,details) VALUES(?,?,?,?,?,?)",
    [crypto.randomUUID(), at, actor, action, target, JSON.stringify(details)],
  );
}
function mutationAudit(
  at: number,
  actor: string,
  action: string,
  target: string,
): SqlQuery {
  return {
    sql: "INSERT INTO sf_admin_audit(id,at,actor,action,target,details) VALUES(?,?,?,?,?,?)",
    params: [crypto.randomUUID(), at, actor, action, target, "{}"],
  };
}

export async function handleCommunityApi(
  request: Request,
  getStore: () => RoomStore,
  config: AdministrationConfig = {},
  peer = "unknown",
): Promise<Response | null> {
  const url = new URL(request.url),
    path = url.pathname;
  if (!isCommunityRoute(request.method, path)) return null;
  try {
    const admin = path.startsWith("/api/admin/");
    const actor = admin ? await adminIdentity(request, config) : null;
    if (request.method === "POST") {
      const origin = request.headers.get("origin");
      check(
        origin && (origin === url.origin || origin === config.publicOrigin),
        "This request must come from this website.",
        403,
      );
      if (admin)
        check(
          request.headers.get("x-space-force-admin") === "1",
          "Reload the administration page before making changes.",
          403,
        );
    }
    if (path === "/api/admin/session")
      return json({
        signedIn: true,
        method: config.trustedSitesIdentity ? "chatgpt" : "token",
        release: config.release?.version ?? RELEASE_VERSION,
      });
    const store = getStore(),
      now = config.now?.() ?? Date.now();
    const bucket = admin
      ? `admin:${await digest(actor!)}`
      : `community:${await digest(peer)}`;
    check(
      await store.limit(bucket, now, admin ? 120 : 8, 60_000),
      "Please wait a minute before trying again.",
      429,
    );
    if (!admin)
      check(
        await store.limit("community:all", now, 200, 60_000),
        "Please try again in a minute.",
        429,
      );
    if (request.method === "POST" && !admin) {
      const data = await readBody(request);
      check(!data.website, "This submission could not be accepted."); // Honeypot: never shown to people.
      if (path === "/api/subscriptions") {
        const address = email(data.email)!;
        check(
          data.consent === true && data.consentVersion === CONSENT_VERSION,
          "Please agree to the publication-update consent statement.",
        );
        const key = token(),
          emailHash = await keyed(config.communitySecret, address);
        const source = data.source === "help" ? "help" : "lobby";
        await store.db.query(
          "INSERT OR IGNORE INTO sf_subscribers(id,email_hash,email,status,consent_at,consent_source,consent_version,consent_text,withdrawal_hash) VALUES(?,?,?,'active',?,?,?,?,?)",
          [
            crypto.randomUUID(),
            emailHash,
            address,
            now,
            source,
            CONSENT_VERSION,
            CONSENT_TEXT,
            await digest(key),
          ],
        );
        // Identical success for existing/suppressed addresses; never reactivate a withdrawal.
        return json({ ok: true, withdrawalKey: key }, 202);
      }
      if (path === "/api/subscriptions/withdraw") {
        const key = text(data.key, 64, "the withdrawal link", 64);
        check(/^[a-f0-9]{64}$/.test(key), "Check the withdrawal link.");
        await store.db.query(
          "UPDATE sf_subscribers SET email=NULL,status='withdrawn',withdrawn_at=? WHERE withdrawal_hash=? AND status='active'",
          [now, await digest(key)],
        );
        return json({ ok: true });
      }
      const message = text(data.message, 5000, "your feedback", 5),
        category = text(data.category, 20, "the category");
      check(categories.includes(category), "Choose a feedback category.");
      const game = data.gameRef
        ? text(data.gameRef, 100, "the game reference")
        : null;
      await store.db.query(
        "INSERT INTO sf_feedback(id,created_at,updated_at,status,category,message,email,game_ref,release,notes) VALUES(?,?,?,'new',?,?,?,?,?,'')",
        [
          crypto.randomUUID(),
          now,
          now,
          category,
          message,
          email(data.email, true),
          game,
          config.release?.version ?? RELEASE_VERSION,
        ],
      );
      return json({ ok: true }, 201);
    }
    const action = path.slice("/api/admin/".length),
      offset = page(url);
    if (action === "changelog")
      return json(
        config.release ?? {
          version: RELEASE_VERSION,
          commit: "",
          changelog: "Release notes are unavailable on this server.",
        },
      );
    if (action === "audit") {
      const result = await store.db.query(
        "SELECT at,actor,action,target,details FROM sf_admin_audit ORDER BY at DESC,id DESC LIMIT 51 OFFSET ?",
        [offset],
      );
      return json({
        items: result.results.slice(0, 50),
        more: result.results.length > 50,
      });
    }
    if (action.startsWith("games/")) {
      const id = action.slice(6);
      check(uuid.test(id), "Game not found.", 404);
      const result = await store.db.query(
        "SELECT data FROM sf_rooms WHERE id=?",
        [id],
      );
      check(result.results[0], "Game not found.", 404);
      const room = JSON.parse(String(result.results[0].data)) as RoomRecord;
      await audit(
        store,
        now,
        actor!,
        url.searchParams.get("download") === "1"
          ? "Export private game record"
          : "Inspect game",
        id,
      );
      return json({
        ...gameSummary(room),
        record: room,
        board:
          room.game?.systems.map((s) => ({
            ...s,
            name: ART.systems[s.template]?.name ?? s.id,
            image: ART.systems[s.template]?.image ?? null,
          })) ?? [],
        cards: Object.fromEntries(
          Object.entries(CARD_MAP).map(([id, card]) => [id, card.title]),
        ),
      });
    }
    if (action === "games" || action === "games.csv") {
      const filter = filters(url),
        exporting = action.endsWith(".csv"),
        limit = exporting ? 100 : 25;
      const rows = (
        await store.db.query(
          `SELECT data FROM sf_rooms${filter.sql} ORDER BY updated_at DESC,id DESC LIMIT ? OFFSET ?`,
          [...filter.params, limit + 1, offset],
        )
      ).results;
      const items = rows
        .slice(0, limit)
        .map((row) => gameSummary(JSON.parse(String(row.data)) as RoomRecord));
      if (!exporting) return json({ items, more: rows.length > limit });
      await audit(store, now, actor!, "Export game summaries", null, {
        count: items.length,
        offset,
      });
      return download(
        [
          [
            "Game ID",
            "Status",
            "Completed",
            "Updated UTC",
            "Players",
            "Settings",
            "Engine",
            "Commit",
            "Score basis",
            "Scores",
            "Winners",
            "End reason",
          ],
          ...items.map((item) => [
            item.id,
            item.status,
            item.completed,
            timestamp(item.updatedAt),
            item.players.map((p) => p.name).join("; "),
            JSON.stringify(item.settings),
            item.release,
            item.application?.commit ?? "not recorded",
            item.scoreLabel,
            JSON.stringify(item.scores),
            item.winners.join(";"),
            item.endReason,
          ]),
        ],
        "games",
        rows.length > limit ? offset + limit : undefined,
      );
    }
    if (action.startsWith("subscribers/")) {
      const id = action.slice(12),
        data = await readBody(request);
      check(
        uuid.test(id) && ["withdraw", "delete"].includes(String(data.action)),
        "Choose a subscriber action.",
      );
      const found = (
        await store.db.query("SELECT id FROM sf_subscribers WHERE id=?", [id])
      ).results[0];
      check(found, "Subscriber not found.", 404);
      // Keep only keyed suppression evidence, even for deletion. Never export it.
      await store.db.batch([
        {
          sql: "UPDATE sf_subscribers SET email=NULL,status=?,withdrawn_at=COALESCE(withdrawn_at,?),consent_source=CASE WHEN ?='deleted' THEN '' ELSE consent_source END,consent_text=CASE WHEN ?='deleted' THEN '' ELSE consent_text END WHERE id=?",
          params: [
            data.action === "delete" ? "deleted" : "withdrawn",
            now,
            data.action === "delete" ? "deleted" : "withdrawn",
            data.action === "delete" ? "deleted" : "withdrawn",
            id,
          ],
        },
        mutationAudit(
          now,
          actor!,
          data.action === "delete"
            ? "Delete subscriber details; retain suppression"
            : "Withdraw subscriber",
          id,
        ),
      ]);
      return json({ ok: true });
    }
    if (action === "subscribers" || action === "subscribers.csv") {
      const exporting = action.endsWith(".csv"),
        status = exporting
          ? "active"
          : (url.searchParams.get("status") ?? "active");
      check(
        ["active", "withdrawn", "deleted", "all"].includes(status),
        "Choose a subscription status.",
      );
      const where = status === "all" ? "" : " WHERE status=?",
        params = status === "all" ? [] : [status],
        limit = exporting ? 1000 : 25;
      const rows = (
        await store.db.query(
          `SELECT id,email,status,consent_at,consent_source,consent_version,consent_text,withdrawn_at FROM sf_subscribers${where} ORDER BY consent_at DESC,id DESC LIMIT ? OFFSET ?`,
          [...params, limit + 1, offset],
        )
      ).results;
      if (!exporting)
        return json({ items: rows.slice(0, limit), more: rows.length > limit });
      await audit(store, now, actor!, "Export consented subscribers", null, {
        count: Math.min(rows.length, limit),
        offset,
      });
      return download(
        [
          [
            "Email",
            "Consent UTC",
            "Source",
            "Consent version",
            "Consent wording",
            "Email verified",
          ],
          ...rows
            .slice(0, limit)
            .map((row) => [
              row.email,
              timestamp(row.consent_at),
              row.consent_source,
              row.consent_version,
              row.consent_text,
              "No — explicit consent; no email verification",
            ]),
        ],
        "subscribers",
        rows.length > limit ? offset + limit : undefined,
      );
    }
    if (action.startsWith("feedback/")) {
      const id = action.slice(9),
        data = await readBody(request);
      check(uuid.test(id), "Feedback not found.", 404);
      const found = (
        await store.db.query("SELECT id FROM sf_feedback WHERE id=?", [id])
      ).results[0];
      check(found, "Feedback not found.", 404);
      if (data.action === "delete") {
        await store.db.batch([
          { sql: "DELETE FROM sf_feedback WHERE id=?", params: [id] },
          mutationAudit(now, actor!, "Delete feedback", id),
        ]);
      } else {
        check(
          feedbackStates.includes(String(data.status)),
          "Choose a feedback status.",
        );
        const notes = text(data.notes ?? "", 5000, "your private notes");
        await store.db.batch([
          {
            sql: "UPDATE sf_feedback SET status=?,notes=?,updated_at=?,resolved_at=CASE WHEN ?='resolved' THEN COALESCE(resolved_at,?) ELSE NULL END WHERE id=?",
            params: [data.status, notes, now, data.status, now, id],
          },
          mutationAudit(now, actor!, "Update feedback", id),
        ]);
      }
      return json({ ok: true });
    }
    if (action === "feedback" || action === "feedback.csv") {
      const deleted = await store.db.query(
        "DELETE FROM sf_feedback WHERE resolved_at IS NOT NULL AND resolved_at<?",
        [now - 365 * 86400_000],
      );
      if (deleted.changes)
        await audit(store, now, actor!, "Expire resolved feedback", null, {
          count: deleted.changes,
        });
      const exporting = action.endsWith(".csv"),
        status = url.searchParams.get("status") ?? "new";
      check(
        [...feedbackStates, "all"].includes(status),
        "Choose a feedback status.",
      );
      const where = status === "all" ? "" : " WHERE status=?",
        params = status === "all" ? [] : [status],
        limit = exporting ? 250 : 25;
      const rows = (
        await store.db.query(
          `SELECT * FROM sf_feedback${where} ORDER BY created_at DESC,id DESC LIMIT ? OFFSET ?`,
          [...params, limit + 1, offset],
        )
      ).results;
      if (!exporting)
        return json({ items: rows.slice(0, limit), more: rows.length > limit });
      await audit(store, now, actor!, "Export feedback", null, {
        count: Math.min(rows.length, limit),
        offset,
      });
      return download(
        [
          [
            "ID",
            "Created UTC",
            "Status",
            "Category",
            "Message",
            "Reply email",
            "Game",
            "Release",
            "Private notes",
          ],
          ...rows
            .slice(0, limit)
            .map((row) => [
              row.id,
              timestamp(row.created_at),
              row.status,
              row.category,
              row.message,
              row.email,
              row.game_ref,
              row.release,
              row.notes,
            ]),
        ],
        "feedback",
        rows.length > limit ? offset + limit : undefined,
      );
    }
    return json({ error: "Not found." }, 404);
  } catch (error) {
    return json(
      {
        error:
          error instanceof ApiError
            ? error.message
            : "This request could not be completed.",
      },
      error instanceof ApiError ? error.status : 503,
    );
  }
}
