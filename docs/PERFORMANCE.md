# Request and asset efficiency

13 December 2026 · v2.6.2 adds reuse of derived board layouts. The request, asset and crawler policies below remain in place. [Owner administration and community controls](ADMINISTRATION.md) add no automatic API requests to the game entry. The admin bundle is separate (about 5.4 KB compressed). Admin exports fetch bounded batches only after the owner requests a download. Authenticated admin/private data is never shared-cacheable.

The v2.6.2 build measures 120,656 bytes of compressed game JavaScript and 186,270 bytes of initial lobby content before HTTP headers. The layout change adds no dependencies, artwork or network requests.

## Repeated board layout

Open-space searches now reuse their derived coordinates across cloned game updates, repeated redraws and identical Mirror homes. Two least-recently-used caches are bounded at 64 feature layouts and 128 fleet layouts. They hold coordinates and shape/presence keys rather than game/System objects, names, credentials or private choices. New planet coordinates, blocked planets, extra black holes, warps and occupied player fleets change the key. Rotation and Settlement ownership do not affect the underlying coordinate calculation. Hidden fleet placement still uses the same public blank-system geometry, independently of the hidden face.

The [benchmark script](../scripts/benchmark-geometry.mjs) compares against a previously compiled geometry module, including exact-coordinate assertions. Compile v2.6.1 in a separate checkout and supply its `work/compiled/geometry.js` as the first argument, with an optional JSON output path as the second. It alternates five samples per version; each sample clones the 54 systems in the existing 2–7-player query fixtures twenty times. Both versions are warmed before measurement. See [the recorded run](../catalog/geometry-benchmark-v2.6.2.json) for module hashes, runtime and samples.

In that local synthetic run, median time fell from approximately 449 ms to 20 ms; repeated distance checks fell from 8,998,120 to zero per warmed sample. This measures layout work, cloning and assertions, not whole-game speed, browser frame rate, network latency or real-device responsiveness. The existing captured layout/replay fixtures check exact results; additional checks cover cloned updates, hidden-face independence and eviction after unrelated layouts.

Implemented 8 December 2026. Game rules, save formats, command semantics and the v1.4.0 engine identity are unchanged.

## Browser requests

The initial mode selector makes no online API requests when there are no unfinished saved games. With saved games, it checks server availability and refreshes their authenticated summaries, including the names of players with pending decisions. Both live and asynchronous seats are checked because both appear in Your live games. The public directory is fetched only after an online mode is selected. Visible online lobbies and active saved-game lists refresh approximately every 15 seconds; entering a room, switching to local play, hiding the tab or going offline stops that loop. Saved-seat checks use batches of at most 20 unfinished seats, cycling through larger lists. Summary responses omit the board and never count as a presence heartbeat. Named turns are cached for immediate display on reopening; local pass-and-play makes no online API requests.

| Room state                                                 | Automatic update schedule                   |
| ---------------------------------------------------------- | ------------------------------------------- |
| Visible live game or waiting room                          | Approximately 2 seconds                     |
| Hidden live game or waiting room                           | Approximately 20 seconds to retain presence |
| Visible asynchronous game or waiting room                  | Approximately 10 seconds                    |
| Hidden asynchronous room, offline browser or finished game | Stopped                                     |

These are requested timer intervals, not timing guarantees: phones and browsers can suspend background work. The server continues to own response deadlines and removal eligibility. Returning to the foreground or regaining connectivity requests fresh state immediately. Failed polls back off up to 60 seconds, overlapping refreshes share one request, and successful mutations invalidate older refresh generations. Lost-response retries retain their original command IDs.

Unchanged authenticated room updates keep heartbeat and deadline checks but skip private board projection and return an empty 304 response. Warning, connection and removal-eligibility transitions change the validator even without a game command. Private responses remain `no-store`; no shared cache stores game state or credentials.

## Artwork and static responses

Artwork is served locally. The build stamps every artwork URL with the first 12 hexadecimal characters of the file's SHA-256 hash. Correctly stamped art and content-hashed JavaScript/CSS use `max-age=31536000,immutable`; updating art changes its URL automatically. Unversioned or incorrectly stamped art uses a one-hour cache, and HTML revalidates. Worker and standalone Node responses support HEAD, weak/list ETag matching and empty 304 responses.

Cards and player-aid images retain lazy loading, and only the current view is rendered. There is no speculative route/asset prefetch, analytics script or runtime UI framework. The unused Vite module-preload helper is disabled for the single browser bundle. An inline SVG favicon avoids a separate icon fetch.

Warm servers reuse decoded public asset bytes within a 4 MiB least-recently-used cache. HEAD and validated requests avoid decoding the asset. This cache never contains private responses or game state; the Node adapter invalidates its cached metadata when a file changes.

## Crawlers and routes

`robots.txt` disallows crawling and pages/responses declare `noindex, nofollow, noarchive`. Known search, preview and AI crawler user agents receive 403 before database work. Consequently the game is intentionally discouraged from appearing in search indexes and generating automated link previews. These instructions and user-agent checks cannot stop bots that disguise themselves.

Only explicit game API routes and generated browser assets are served. Framework probes such as `/_next/image`, scanner paths such as `/wp-admin`, malformed room identifiers and unknown API suffixes return 404 before D1 access. Static routes cannot expose the Worker bundle, database or other server files. There are no framework catch-all pages, image-optimisation endpoints or framework background data routes.

Rejected requests can still reach the hosting edge. Conditional polling also still performs database work. These changes do not establish a price, quota, billing exemption or guaranteed capacity for the managed Sites plan.

## Verification

Automated checks cover hidden/visible/offline transitions, backoff, refresh races, completed-game polling, saved-seat filtering, summary decision ownership, real heartbeat/deadline transitions, crawler/scanner rejection without database access, static cache invalidation and traversal rejection. Built-Worker checks verify the actual content stamps, immutable/conditional responses, decode reuse and the production bundle's API-free local entry screen. Existing rules, replay, online privacy, simultaneous-play and interaction checks also run.

The original December request-efficiency release passed 419 rules/interface/service/replay tests and four built-Worker integration checks, plus strict TypeScript and static/portable/Worker builds. Its measured build had 98,785 bytes of compressed JavaScript and 163,840 bytes of initial content before HTTP headers. Subsequent releases add computer strategies and UI features; the current build prints its measured sizes and still enforces the 200 KB JavaScript budget while reporting initial lobby size against the 1 MB target.

Real-browser QA was unavailable in this environment; DOM and HTTP checks do not substitute for device timing, accessibility or LCP/INP/CLS measurements. Multi-room production load testing remains outstanding.
