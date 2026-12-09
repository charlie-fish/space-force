/** Public request policy shared by the Worker and the standalone server. */
export const crawlerPolicy = "User-agent: *\nDisallow: /\n";
export const crawlerHeader = "noindex, nofollow, noarchive";
export function staticPage(path: string): string {
  const page = /^\/(admin|privacy|unsubscribe)\/?$/.exec(path);
  return path === "/" ? "/index.html" : page ? `/${page[1]}/index.html` : path;
}
export function isStaticPath(path: string): boolean {
  if (path.split("/").some((segment) => segment === "." || segment === ".."))
    return false;
  return (
    path === "/" ||
    path === "/index.html" ||
    [
      "/admin/index.html",
      "/privacy/index.html",
      "/unsubscribe/index.html",
      "/unsubscribe/main.js",
    ].includes(path) ||
    (path.startsWith("/admin/assets/") && /\.(?:js|css)$/.test(path)) ||
    ((path.startsWith("/art/") || path.startsWith("/assets/")) &&
      /\.(?:webp|png|svg|js|css)$/i.test(path))
  );
}
export function matchesEtag(
  value: string | null | undefined,
  tag: string,
): boolean {
  return Boolean(
    value
      ?.split(",")
      .some(
        (item) =>
          item.trim() === "*" || item.trim().replace(/^W\//, "") === tag,
      ),
  );
}
const crawler =
  /(?:Googlebot|bingbot|Baiduspider|YandexBot|DuckDuckBot|Applebot|GPTBot|ChatGPT-User|ClaudeBot|Claude-User|CCBot|Bytespider|meta-externalagent|facebookexternalhit|Twitterbot|PetalBot|AhrefsBot|SemrushBot)/i;

export function publicRequestGuard(request: Request): Response | null {
  const path = new URL(request.url).pathname;
  if (path === "/robots.txt" && ["GET", "HEAD"].includes(request.method))
    return new Response(request.method === "HEAD" ? null : crawlerPolicy, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "public,max-age=86400",
        "X-Robots-Tag": crawlerHeader,
      },
    });
  if (path === "/favicon.ico" && ["GET", "HEAD"].includes(request.method))
    return new Response(null, {
      status: 204,
      headers: { "Cache-Control": "public,max-age=86400" },
    });
  if (crawler.test(request.headers.get("user-agent") ?? ""))
    return new Response(null, {
      status: 403,
      headers: {
        "Cache-Control": "private,no-store",
        "X-Robots-Tag": crawlerHeader,
      },
    });
  // Canonicalise documents while keeping existing apex clients' API/assets usable.
  if (
    new URL(request.url).hostname === "spaceforce.digital" &&
    ["GET", "HEAD"].includes(request.method) &&
    (path === "/" ||
      path === "/index.html" ||
      /^\/(?:admin|privacy|unsubscribe)(?:\/(?:index\.html)?)?$/.test(path))
  ) {
    const url = new URL(request.url);
    url.protocol = "https:";
    url.hostname = "www.spaceforce.digital";
    url.port = "";
    if (/^\/(?:admin|privacy|unsubscribe)$/.test(path)) url.pathname += "/";
    return new Response(null, {
      status: 308,
      headers: {
        Location: url.href,
        "Cache-Control": "public,max-age=3600",
        "X-Robots-Tag": crawlerHeader,
      },
    });
  }
  if (
    /^\/(?:admin|privacy|unsubscribe)$/.test(path) &&
    ["GET", "HEAD"].includes(request.method)
  ) {
    const url = new URL(request.url);
    url.pathname += "/";
    return new Response(null, {
      status: 308,
      headers: {
        Location: url.href,
        "Cache-Control": "public,max-age=3600",
        "X-Robots-Tag": crawlerHeader,
      },
    });
  }
  return null;
}

export function assetCacheControl(
  path: string,
  version: string | null,
  hash: string,
): string {
  return path.endsWith(".html")
    ? "no-cache"
    : path.startsWith("/assets/") ||
        path.startsWith("/admin/assets/") ||
        version === hash.slice(0, 12)
      ? "public,max-age=31536000,immutable"
      : "public,max-age=3600";
}

/** Bound warm-instance memory; never store private responses or game state. */
export class AssetBytes {
  private entries = new Map<string, Uint8Array<ArrayBuffer>>();
  private size = 0;
  constructor(private readonly budget = 4 * 1024 * 1024) {}
  get(key: string): Uint8Array<ArrayBuffer> | undefined {
    const bytes = this.entries.get(key);
    if (bytes) {
      this.entries.delete(key);
      this.entries.set(key, bytes);
    }
    return bytes;
  }
  put(key: string, bytes: Uint8Array<ArrayBuffer>) {
    const previous = this.entries.get(key);
    if (previous) {
      this.size -= previous.byteLength;
      this.entries.delete(key);
    }
    if (bytes.byteLength > this.budget) return;
    while (this.size + bytes.byteLength > this.budget) {
      const first = this.entries.keys().next().value!;
      this.size -= this.entries.get(first)!.byteLength;
      this.entries.delete(first);
    }
    this.entries.set(key, bytes);
    this.size += bytes.byteLength;
  }
}
