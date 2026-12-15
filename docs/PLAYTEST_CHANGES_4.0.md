# v4.0.0 — published expansion and Ultron

Select **Base game** or **Expansion (variable player powers)** below Events in any game mode. The expansion deals one public Objective and Power Animal per player, introduces every human to their Tribe before homes, shows Tribes in the Status Box, and adds Objective points to final scoring. All twelve Objectives and twelve Powers are included. Wealthy requires at least **7 Credits**. Elephants can duplicate Migration, protect their own Settlements from it, or keep normal rules.

**Computer (Ultron)** joins HAL and Skynet in local and online seat controls. Ultron is tuned for expansion Objectives/Powers and uses Skynet's policy in the Base game. Its decisions use masked public information; the normal authoritative engine validates them. HAL and Skynet's underlying policies are unchanged. PLAY NOW retains the existing HAL/Skynet mix and default Base settings.

## Compatibility and records

- Base saves/rooms retain engine 1.4.0 and schema 11. New Expansion games use engine 2.0.0, schema 12 and content tribes-objectives-powers-10. Every archived expansion rule identity remains accepted. In particular, expansion.12/.13 Wealthy still needs six Credits.
- Local Base and Expansion saves are separate. Select the edition to continue its saved game. Online seat recovery keys and existing room settings remain valid.
- Online snapshots include public Tribes and sparkly inventories but exclude concealed systems, Explore outcomes, deck order, seeds, journals and opponents' sealed choices/bids. Foresight remains private.
- The existing private administration/export paths retain complete room settings, game states, Tribes, completed/unfinished status and final scores including Objective points.
- Migration 0004 adds a single computer-opening counter table. It does not rewrite or delete existing rooms, subscriptions or feedback. Ultron Lions' diversity rotation advances atomically only when their new game is successfully saved.

## Validation and rollout

Regression fixtures cover the frozen Base policies and historical game identities. Integration checks exercise the lobby, saved games, live/asynchronous setup, all three computer choices, concurrent/repeated Lions starts, hidden information, complete two- and seven-player online games and the actual built Worker with migrated local D1. Browser/device visual playtests remain a separate follow-up.

Publish the same reviewed source/build to the existing public Site, preserving its DB binding and environment variables. Retain v3.0.0 and the older Site version as checkpoints. Once expansion rooms exist, keep an expansion-capable engine available when addressing rollout issues; the old v3 server cannot read new expansion rooms. All migrations are additive.

The historical 1,440-game balance studies are retained on expansion/offline, including [expansion.13's full report](https://github.com/charlie-fish/space-force/tree/92beb1883aecaac2e1e11066cec0c3aaea563aa0/catalog/expansion/cards-8). They do not constitute a new balance claim for the restored seven-Credit Wealthy rule.
