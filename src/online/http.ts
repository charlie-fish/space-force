import { RELEASE_VERSION } from "../version.js";
import { ApiError, OnlineService, digest } from "./service.js";
import type { CommandRequest } from "./protocol.js";
import { crawlerHeader, publicRequestGuard } from "../static-http.js";
import { isWordCode, normalizeCode } from "./codes.js";

const headers = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": crawlerHeader,
};
const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), { status, headers });
/** Reject scanner/framework routes before credentials, rate-limit writes or room reads. */
export function isApiRoute(method: string, path: string): boolean {
  if (method === "GET" && ["/api/health", "/api/rooms"].includes(path))
    return true;
  if (method === "POST" && ["/api/rooms", "/api/recover"].includes(path))
    return true;
  const match = /^\/api\/rooms\/([^/]+)(?:\/([^/]+))?$/.exec(path);
  if (!match) return false;
  try {
    const id = decodeURIComponent(match[1]);
    if (!/^[a-f0-9-]{36}$/.test(id) && !isWordCode(normalizeCode(id)))
      return false;
  } catch {
    return false;
  }
  if (method === "GET")
    return !match[2] || ["identity", "summary"].includes(match[2]);
  return (
    method === "POST" &&
    [
      "join",
      "recovery",
      "command",
      "ready",
      "settings",
      "leave",
      "remove-waiting",
      "start",
      "ack-presence",
      "pause",
      "resign",
      "vote-remove",
    ].includes(match[2])
  );
}
async function body(request: Request): Promise<Record<string, unknown>> {
  if (
    !request.headers
      .get("content-type")
      ?.toLowerCase()
      .startsWith("application/json")
  )
    throw new ApiError(415, "Send JSON data.");
  const reader = request.body?.getReader();
  if (!reader) throw new ApiError(400, "Missing request data.");
  const parts: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const part = await reader.read();
    if (part.done) break;
    total += part.value.length;
    if (total > 16_384) {
      await reader.cancel();
      throw new ApiError(413, "This request is too large.");
    }
    parts.push(part.value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    bytes.set(part, offset);
    offset += part.length;
  }
  let value: unknown;
  try {
    value = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new ApiError(400, "Request data is not valid JSON.");
  }
  const validate = (item: unknown, depth = 0) => {
    if (depth > 14) throw new ApiError(400, "Request nesting is too deep.");
    if (item && typeof item === "object")
      for (const [key, child] of Object.entries(item)) {
        if (["__proto__", "prototype", "constructor"].includes(key))
          throw new ApiError(400, "Invalid request key.");
        validate(child, depth + 1);
      }
  };
  validate(value);
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new ApiError(400, "Send an object.");
  return value as Record<string, unknown>;
}
export async function handleApi(
  request: Request,
  service: OnlineService,
  peer = "unknown",
  publicOrigin?: string,
): Promise<Response | null> {
  const url = new URL(request.url);
  if (!url.pathname.startsWith("/api/")) return null;
  const guarded = publicRequestGuard(request);
  if (guarded) return guarded;
  if (!isApiRoute(request.method, url.pathname))
    return json({ error: "Not found." }, 404);
  try {
    const origin = request.headers.get("origin");
    if (origin && origin !== url.origin && origin !== publicOrigin)
      throw new ApiError(403, "Cross-origin game requests are not allowed.");
    if (request.method === "GET" && url.pathname === "/api/health") {
      await service.store.db.query("SELECT id FROM sf_rooms LIMIT 0");
      return json({ ok: true, version: RELEASE_VERSION });
    }
    if (request.method === "GET" && url.pathname === "/api/rooms") {
      if (
        !(await service.store.limit(
          `directory:${await digest(peer)}`,
          service.now(),
          120,
          60_000,
        ))
      )
        throw new ApiError(
          429,
          "Please wait before refreshing the directory again.",
        );
      return json({ rooms: await service.list(), serverTime: service.now() });
    }
    const parts = url.pathname.split("/").filter(Boolean);
    if (request.method === "POST" && url.pathname === "/api/recover") {
      if (
        !(await service.store.limit(
          `recover:${await digest(peer)}`,
          service.now(),
          10,
          60_000,
        )) ||
        !(await service.store.limit("recover:all", service.now(), 100, 60_000))
      )
        throw new ApiError(
          429,
          "Please wait before trying another private recovery key.",
        );
      const data = await body(request);
      return json(await service.recover(data.key, data.secret));
    }
    if (parts[1] !== "rooms") throw new ApiError(404, "Not found.");
    if (request.method === "POST" && parts.length === 2) {
      if (
        !(await service.store.limit(
          `create:${await digest(peer)}`,
          service.now(),
          10,
          600_000,
        ))
      )
        throw new ApiError(
          429,
          "Too many room creations. Please wait a little.",
        );
      const data = await body(request);
      return json(
        await service.create({
          name: data.name,
          secret: data.secret,
          settings: data.settings,
          recovery: data.recovery,
        }),
        201,
      );
    }
    if (!parts[2]) throw new ApiError(404, "Room not found.");
    if (
      !/^[a-f0-9-]{36}$/.test(parts[2]) &&
      (!(await service.store.limit(
        `code:${await digest(peer)}`,
        service.now(),
        30,
        60_000,
      )) ||
        !(await service.store.limit("code:all", service.now(), 300, 60_000)))
    )
      throw new ApiError(429, "Please wait before trying another room code.");
    const roomId = await service.resolveRoom(decodeURIComponent(parts[2]));
    if (
      request.method === "GET" &&
      parts.length === 4 &&
      parts[3] === "identity"
    ) {
      if (
        !(await service.store.limit(
          `identity:${await digest(peer)}`,
          service.now(),
          30,
          60_000,
        ))
      )
        throw new ApiError(
          429,
          "Please wait before looking up another invitation.",
        );
      const room = await service.store.get(roomId);
      if (!room) throw new ApiError(404, "Room not found.");
      return json({ id: roomId, code: await service.store.roomCode(roomId) });
    }
    if (request.method === "POST" && parts[3] === "join") {
      if (
        !(await service.store.limit(
          `join:${await digest(peer)}`,
          service.now(),
          20,
          60_000,
        ))
      )
        throw new ApiError(
          429,
          "Too many join attempts. Please wait a minute.",
        );
      const data = await body(request);
      return json(
        await service.join(roomId, {
          name: data.name,
          secret: data.secret,
          recovery: data.recovery,
        }),
        201,
      );
    }
    const bearer = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(
      request.headers.get("authorization") ?? "",
    )?.[1];
    if (!bearer) throw new ApiError(401, "Your private seat key is required.");
    const member = await service.authenticate(roomId, bearer);
    if (
      request.method === "GET" &&
      !(await service.store.limit(
        `read:${await digest(bearer)}`,
        service.now(),
        180,
        60_000,
      ))
    )
      throw new ApiError(429, "Please wait before refreshing again.");
    if (request.method === "GET" && parts[3] === "summary") {
      return json(await service.seatSummary(roomId, member));
    }
    if (request.method === "GET" && parts.length === 3) {
      const update = await service.update(
        roomId,
        member,
        request.headers.get("if-none-match"),
      );
      const response = update.snapshot
        ? json(update.snapshot)
        : new Response(null, { status: 304, headers });
      response.headers.set("ETag", update.tag);
      response.headers.set("X-Server-Time", String(update.time));
      return response;
    }
    if (request.method !== "POST" || parts.length !== 4)
      throw new ApiError(404, "Not found.");
    if (
      !(await service.store.limit(
        `write:${await digest(bearer)}`,
        service.now(),
        300,
        60_000,
      ))
    )
      throw new ApiError(429, "Too many actions. Please wait a moment.");
    const data = await body(request),
      action = parts[3];
    if (action === "recovery") {
      await service.registerRecovery(roomId, member, data.key);
      return json({ registered: true });
    }
    if (action === "command")
      return json(
        await service.command(
          roomId,
          member,
          data as unknown as CommandRequest,
        ),
      );
    if (
      ["ready", "settings", "leave", "remove-waiting", "start"].includes(action)
    )
      return json(await service.lobbyAction(roomId, member, action, data));
    if (["ack-presence", "pause", "resign", "vote-remove"].includes(action))
      return json(await service.playAction(roomId, member, action, data));
    throw new ApiError(404, "Not found.");
  } catch (error) {
    if (error instanceof ApiError)
      return json({ error: error.message }, error.status);
    return json(
      {
        error:
          "The server could not confirm this change. Retry the same request to check its result.",
      },
      503,
    );
  }
}
