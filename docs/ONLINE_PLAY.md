# Online play and hosting — v1.4.0

8 December 2026. New live and asynchronous rooms default to simultaneous actions, with normal turns selectable. Existing rooms keep their recorded mode. Local pass-and-play keeps normal turns. See [current controls and checks](PLAYTEST_CHANGES_1.4.md).

## Join, start and resume

1. Choose Pass-and-play, Live Online or Asynchronous Online. Only the chosen mode expands. The introduction and rules-video link sit above the modes; choosing either online mode adds a shortcut below them to the public waiting-games list. Online modes offer private invitations or public waiting games for 2–7 seats, Techs and Events; asynchronous timing controls appear only for that mode. Private is the default visibility.
2. Share the invitation or select a public waiting game. New invitations open the matching live/asynchronous mode at Join a private room, with the code filled in; the visitor still enters a name and confirms joining. Enter a name; no account, email address or newsletter subscription is required. Player identities follow seat order using seven shapes/colours/rim motifs.
3. Review the settings and press **I'm ready to play**. Settings/roster changes clear readiness. The host starts with the displayed actual count and current room revision; live participants must be connected. Asynchronous participants may ready themselves on separate visits.
4. Open the same server address when returning. Your games shows saved seats and whose response is needed. Copy the private three-word recovery key from the room or online strip above the Status Box to resume the same seat in another browser. Never share that key as an invitation.

Room/invitation codes and private recovery keys each use three independently random words from the supplied v1.80 rulebook. Hyphens and spaces are accepted, without case sensitivity. Invitation words join an empty seat; only the different private recovery words resume an occupied seat. Existing four-word codes, hexadecimal invitations and earlier recovery credentials still work. Older rooms receive a new three-word invitation while retaining the previous code as an alias; saved seats receive a three-word recovery key when resumed, without revoking their old key.

A public directory lists waiting games with free seats and a connected participant. Full, private and started games are excluded. A host leaving a waiting room passes control to the next seated player. A removed waiting player returns to the lobby; active seats cannot be claimed by newcomers. Automatic absent-host handover and stale-room expiry remain operational follow-up work.

## Simultaneous actions

PLAN and ECONOMY are unchanged. Each ACTIONS turn, every player with a top token chooses its system and an unused slot, then presses **Lock secret choice**. Other players see readiness only. Once everyone locks, all token/slot choices are revealed and reserved; quantities and targets are chosen afterward.

Reveals go straight into resolution, with no dependency declaration or shared review step. MOVE INTO, SETTLE and PRODUCE resolve in parallel, including their full nested Tech/Explore/Reserve chains. Only when they finish do all ATTACK actions become available in parallel. Waiting attackers receive a clear message and no action-response clock until unlocked. All must finish before the next shared turn begins. Flexibility's beneficiary chooses the performed action publicly after reveal; other non-attackers may proceed while that player chooses. ATTACK waits for this choice and any resulting non-ATTACK effect chain.

Gravity Drive and Cyber Attack are removed. Presets replace an excluded Tech with a random distinct legal value-2/3 Tech. Insurance rewards a blocked player once per shared turn while their tokens remain; resolve these rewards in player order before secret choices. Players exposed by removing a top token act on the next shared turn. Removed players' necessary pending decisions are delegated, and unstarted choices are skipped.

Each newly available choice/effect has its own response deadline. Another player's command does not reset yours or erase your draft. Older review checkpoints resume directly, and existing v1.2 games adopt the timing rule for unstarted attacks; committed history and already-started effects remain intact. Online pause, removal, seat recovery, hidden-information and commit rules continue to apply.

## Timing and removal

**Live:** a required decision warns after four minutes and qualifies for a removal vote after five. “I'm still here”, a valid response, or reconnection cancels eligibility and pending votes. A continuously disconnected seat qualifies five minutes after the server declares it disconnected; heartbeat detection allows 45 seconds before that clock starts. Watching another player's turn while connected is not inactivity.

**Asynchronous:** the confirmed default is 24 hours from a required decision becoming available, followed by 24 hours of grace. The creator may choose 12, 24, 48 or 72 response hours before start; 24 is the default. Existing rooms retain their agreed timing. The grace-period default remains 24 hours. At the response deadline the interface shows a warning; at response plus grace the removal vote becomes available. Offline waiting and reopening/refreshing do not change the deadline. An accepted response cancels removal votes and creates the next decision's deadline. An asynchronous player may return and act during an open vote until removal commits.

For either format, removal requires `floor(eligible other players / 2) + 1` approvals. The target and other already-overdue/removed players are excluded; zero voters cannot remove anyone. A pop-up asks each eligible other player to choose removal or an idle-timer reset. Either choice requires the same strict majority. A reset starts a fresh five minutes live, or a full response-plus-grace window asynchronously. Votes stay valid only for their current eligibility period; stale submissions after a reset/response are rejected. There is no separate vote-closing deadline. The server resolves response/removal races atomically. A pause request interrupts the other players with Agree/Disagree. Every remaining player must agree before clocks freeze. Any disagreement cancels the request and notifies the requester; stale approvals cannot revive it. Any active player may resume a paused table. Resignation is explicit and immediate after confirmation.

Removed players lose unresolved stack tokens and future turns. Ships, Settlements, resources and passive Tech ownership remain. Optional decisions are skipped; decisions necessary for progress are delegated to the next living player on the original owner's behalf. Mandatory home assignment is delegated to keep later home-based effects valid. Initial map/deck/round count remains fixed. A sole remaining player wins immediately; recorded position scores are labelled separately from the reason for winning. See [P01–P05](DROPOUTS.md).

## Decisions, secrets and reconnects

The server checks the authenticated actor, decision ID and expected game revision before accepting a command. Concurrent sealed bids are accepted for the same auction, including out of player order; amounts remain private until every eligible bid is submitted. Only the highest bidder pays, with ties in player order.

Every command has an idempotency ID. A lost response retains that exact command in browser storage; Retry asks the server for its accepted result instead of creating a second move. After refresh or a network change, the client fetches a fresh projection. Stale drafts explain that the decision changed. Drafts remain editable before commitment; hidden-reveal and committed-action Undo restrictions are unchanged.

Clients receive public board state, current decisions and permitted private information. They never receive seed/RNG, unrevealed system contents, the Event deck, Explore supply, raw command history or other unrevealed bids. Foresight peeks are seat-specific. Exporting an online view exports the permitted public snapshot, not a server-private replay. Local pass-and-play saves still contain the full trusted-device game.

An online turn pop-up appears when a new decision becomes yours; Ok scrolls to the Status Box. The separate online strip above Status Box holds connection, timing, pause, resignation and private recovery controls. Status Box (S) is the leftmost navigation shortcut. Expanded disclosures survive polling, view changes and reopening the same game; roster/history still start collapsed for a newly available turn.

Updates use conditional HTTP polling: approximately two seconds live and ten seconds asynchronous, with empty 304 responses when nothing visible changes. Summary checks in Your games do not reset presence clocks. This keeps the service compatible with ordinary HTTPS proxies and mobile reconnects without requiring a WebSocket connection.

## Hosting and storage

Run the Node service with the commands in [README](../README.md#run-online-multiplayer). Node 24's built-in SQLite support avoids a database package. The default file is `private-data/space-force.sqlite`; `SPACE_FORCE_DB` and `PORT` override it. Use one process for this file-backed deployment. Put it behind HTTPS for Internet use and set `PUBLIC_ORIGIN=https://your-game-host` so same-origin validation recognises the reverse proxy; bind the persistent volume outside `dist/` and never serve database/backups as assets.

For Sites/Cloudflare, `npm run build:worker` produces `dist/server/index.js` with the browser assets embedded and `.openai/hosting.json` naming the existing Site and logical `DB` D1 binding. Commit `drizzle/` with the schema-only migrations. Sites provisions D1 and applies pending migrations before uploading the Worker. Requests never create migration-owned tables. The same portable service and transaction rules run on both adapters.

Persisted room records include initial settings/roster, engine/schema/content versions, initial Event count, current state, full private command/replay record, timestamps, completion status, end reason and scores. Receipts and compare-and-swap revisions make accepted state/history writes atomic. Internal session credentials are SHA-256 hashes of random 256-bit keys. The separate three-word recovery key is also stored only as a hash; successful recovery issues a new internal token without invalidating the other device. Private recovery has per-source and service-wide attempt limits. Raw credentials stay on the player's device. HTTP bodies, names and request rates are bounded. Static responses use a restrictive content policy and hashed-asset caching. Credentials do not appear in invitation URLs or public lists.

For a Node backup, stop the service, copy the SQLite file and any `-wal`/`-shm` companions together, then restart. Restore into a separate path and run the service against that path before switching production. Alternatively use SQLite's backup API under the operator's tooling. A test restores a persisted pending decision into a new service instance; a full operational backup/restore rehearsal and D1 backup policy are still launch checks. Protect server logs and backups like the live database.

This release retains game records without automatic deletion so they can feed the requested owner audit area. Before a broad public launch, agree retention, cleanup, monitoring and backup policy. The private admin UI, feedback/news forms, accounts, email/push reminders and store apps are not part of v1.1.0; no notifications are sent.
