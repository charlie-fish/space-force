# Space Force v3.0.0 base-game checkpoint

13 December 2026.

This major application release freezes the complete base game delivered through v2.6.2 before offline expansion development. It includes all 30 Techs and 30 Events, bidding, 2–7-player local/live/asynchronous games, simultaneous and normal actions, protected rooms/recovery, dropout policies, owner administration, subscriptions/feedback, HAL/Skynet, Normal/Symmetrical homes, PLAY NOW, offline downloads, winner confetti and the tested geometry caches.

Only application/release identity advances to 3.0.0. Rules engine 1.4.0, schema 11, content `event-decks-board-targets-8`, computer strategies, commands, piece coordinates and replay behaviour are unchanged. Existing base-game saves and online matches remain compatible. The major tag does not introduce expansion rules or activate the outstanding operations services.

The [v3.0.0 release](https://github.com/charlie-fish/space-force/releases/tag/v3.0.0) archives local, static and Worker ZIPs with SHA-256 checksums. These are code/build checkpoints, not backups of the live database or runtime secrets. Earlier releases remain intact.

The designer requires separate offline expansion testing and balancing before integration into the live game. Follow [EXPANSION_WORKFLOW.md](EXPANSION_WORKFLOW.md). Keep v3.0.0 as the immutable comparison/reference release and retain the base-game regression fixtures. The current production service must not receive experimental expansion rules, saves, test games or assets.
