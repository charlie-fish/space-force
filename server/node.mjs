import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { resolve, extname } from "node:path";
import { pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { handleCommunityApi } from "../work/compiled/administration.js";
import { sqliteStore } from "./sqlite.mjs";
import { OnlineService } from "../work/compiled/online/service.js";
import { handleApi } from "../work/compiled/online/http.js";
import {
  AssetBytes,
  assetCacheControl,
  matchesEtag,
  crawlerHeader,
  isStaticPath,
  publicRequestGuard,
  staticPage,
} from "../work/compiled/static-http.js";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".webp": "image/webp",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
};
export const CSP =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'";
export function createOnlineServer({
  path = resolve("private-data/space-force.sqlite"),
  staticRoot = resolve("dist"),
  now = Date.now,
  publicOrigin = process.env.PUBLIC_ORIGIN,
  administration = {},
} = {}) {
  let commit = process.env.SPACE_FORCE_COMMIT ?? "";
  try {
    commit ||= execFileSync("git", ["rev-parse", "HEAD"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {}
  const release = {
    version: JSON.parse(
      readFileSync(new URL("../package.json", import.meta.url), "utf8"),
    ).version,
    commit,
    changelog: readFileSync(
      new URL("../CHANGELOG.md", import.meta.url),
      "utf8",
    ),
  };
  const adminConfig = {
    release,
    now,
    publicOrigin,
    localAdminToken: process.env.ADMIN_TOKEN,
    communitySecret: process.env.COMMUNITY_SECRET,
    ...administration,
    trustedSitesIdentity: false,
  };
  const storage = sqliteStore(path),
    service = new OnlineService(storage.store, now, {
      version: release.version,
      commit,
    });
  const assetBytes = new AssetBytes(),
    metadata = new Map();
  const server = createServer(async (req, res) => {
    try {
      let length = 0;
      const parts = [];
      for await (const part of req) {
        length += part.length;
        if (length > 20_000) {
          res.writeHead(413);
          res.end("Request too large");
          return;
        }
        parts.push(part);
      }
      const request = new Request(
        new URL(req.url, `http://${req.headers.host ?? "localhost"}`),
        {
          method: req.method,
          headers: Object.entries(req.headers)
            .filter(([, v]) => v !== undefined)
            .map(([k, v]) => [k, Array.isArray(v) ? v.join(",") : v]),
          ...(length ? { body: Buffer.concat(parts), duplex: "half" } : {}),
        },
      );
      let response =
        publicRequestGuard(request) ??
        (await handleCommunityApi(
          request,
          () => storage.store,
          adminConfig,
          req.socket.remoteAddress ?? "unknown",
        )) ??
        (await handleApi(
          request,
          service,
          req.socket.remoteAddress ?? "unknown",
          publicOrigin,
        ));
      if (!response) {
        const pathname = staticPage(
          decodeURIComponent(new URL(request.url).pathname),
        );
        const file = resolve(
          staticRoot,
          pathname === "/" ? "index.html" : `.${pathname}`,
        );
        if (
          !isStaticPath(pathname) ||
          !file.startsWith(`${staticRoot}/`) ||
          !["GET", "HEAD"].includes(req.method)
        )
          response = new Response("Not found", { status: 404 });
        else {
          try {
            const info = await stat(file);
            if (!info.isFile()) throw Error("not a file");
            let meta = metadata.get(file),
              bytes = assetBytes.get(file);
            if (
              !meta ||
              meta.modified !== info.mtimeMs ||
              meta.size !== info.size
            ) {
              bytes = Uint8Array.from(await readFile(file));
              meta = {
                modified: info.mtimeMs,
                size: info.size,
                hash: createHash("sha256").update(bytes).digest("hex"),
              };
              metadata.set(file, meta);
              assetBytes.put(file, bytes);
            }
            const headers = {
              "Content-Type": MIME[extname(file)] ?? "application/octet-stream",
              ETag: `"${meta.hash}"`,
              "Cache-Control": assetCacheControl(
                pathname === "/" ? "/index.html" : pathname,
                new URL(request.url).searchParams.get("v"),
                meta.hash,
              ),
            };
            if (matchesEtag(req.headers["if-none-match"], headers.ETag))
              response = new Response(null, { status: 304, headers });
            else if (req.method === "HEAD")
              response = new Response(null, { headers });
            else {
              if (!bytes) {
                bytes = Uint8Array.from(await readFile(file));
                assetBytes.put(file, bytes);
              }
              response = new Response(bytes, { headers });
            }
          } catch {
            response = new Response("Not found", { status: 404 });
          }
        }
      }
      response.headers.set("Content-Security-Policy", CSP);
      response.headers.set("X-Content-Type-Options", "nosniff");
      response.headers.set("Referrer-Policy", "no-referrer");
      response.headers.set("X-Robots-Tag", crawlerHeader);
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch {
      res.writeHead(503, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      });
      res.end(
        JSON.stringify({
          error:
            "The connection could not confirm this change. Please reconnect.",
        }),
      );
    }
  });
  return {
    server,
    service,
    close: async () => {
      await new Promise((resolveClose) => server.close(resolveClose));
      storage.close();
    },
  };
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const port = Number(process.env.PORT ?? 3000),
    app = createOnlineServer({
      path:
        process.env.SPACE_FORCE_DB ??
        resolve("private-data/space-force.sqlite"),
    });
  app.server.listen(port, "0.0.0.0", () =>
    console.log(`Space Force online server listening on port ${port}`),
  );
  for (const signal of ["SIGINT", "SIGTERM"])
    process.on(signal, async () => {
      await app.close();
      process.exit(0);
    });
}
