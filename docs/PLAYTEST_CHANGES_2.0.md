# Space Force v2.0.0 saved major milestone

9 December 2026.

This major application checkpoint contains the complete two-to-seven-player browser game, all 30 Techs and Events, private/public live and asynchronous rooms, simultaneous and normal actions, protected recovery and confirmed dropout rules. It also includes private owner administration, stored online game/board/result inspection, release notes and exports, explicit-consent publication-news signup/export/withdrawal, on-site feedback management and the latest phone navigation/Help refinements.

## Confirmed defaults and remaining operations work

The designer accepted [OPERATIONS_POLICY.md](OPERATIONS_POLICY.md). The ten-game/seventy-player capacity target, waiting-room handover/expiry, twelve-month identifiable game retention, recovery/backup targets and outage/backup-failure alerts are confirmed plans. Their automation, verification, monthly budget and alert address remain outstanding. They are not reported as implemented services or guarantees.

Both custom domains have active HTTPS. Bare-domain documents redirect to **https://www.spaceforce.digital**, preserving paths and queries. Existing apex API and asset requests continue working, so running clients can finish normally. Browser seat storage belongs to its address: use the private recovery key to resume a seat if moving from the bare address or another origin to www. Invitations join empty seats; keep recovery keys private.

## Version compatibility

Application/package version is **2.0.0**. The unchanged game-rules engine remains **1.4.0**, schema 11 and content event-decks-board-targets-8. Separate identities keep v1.4 clients, rooms, saved files, private bids, simultaneous choices and replay history compatible without a migration boundary solely for a release label.

Compatibility captures come from commit 320b6c483f92d151f70bfa1fe1f83e881db50638: initial full-Event positions for every count/both modes, a partly submitted sealed auction, and a seven-player simultaneous checkpoint with a private locked choice. Checks compare complete state/replay and retain the historical 0.22 captures.

Verification passed 451 rules/interface/service/replay tests and four built-Worker/D1 checks (455 total), strict TypeScript, static/portable/Worker builds and the asset-size budgets.

## Archives and review

- [v2.0.0 release/downloads](https://github.com/charlie-fish/space-force/releases/tag/v2.0.0): local, static and Worker ZIPs with SHA-256 checksums.
- Local/static copies provide pass-and-play. Online deployment needs the server, persistent database and runtime configuration.
- The Worker ZIP includes the built server with embedded assets, hosting manifest and schema migrations. It contains no live records/runtime secrets and is not a data backup.
- Earlier tags/releases remain unchanged. This checkpoint is delivered through the verified implementation PR and main.

Verify owner sign-in, feedback, subscriber export/withdrawal, whole two/seven-player games, phone sleep/recovery, simultaneous chains and results on real devices. The full personal tutorial and native apps remain planned. Real-browser QA was unavailable; automated DOM/HTTP/Worker checks do not establish visual or production-capacity results.
