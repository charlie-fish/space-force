# v4.1.0 — mobile Status Box and Event choices

Phone-sized Status Boxes flow vertically, including optional Tribe, Tech and active Event sections. System/planet/edge choices keep their original list order when selected from the board; scroll position is retained. Tortoise colour allocations have linked plus/minus controls and retain their transfer/conservation checks.

Multicultural Tension permits any opponent's home planet. Elephants selecting an Event receive its normal benefit and cannot spend a slot to opt into it again, including Migration; opting out is still available. Another player's Migration can still be duplicated. See the [complete current Event options](ELEPHANTS_EVENT_OPTIONS.md), including global Apply choices that add no effect and the five excluded Events.

Local and online computer seats default to HAL 1, HAL 2, Skynet 1, Skynet 2, Ultron 1, etc., counting each controller separately. Edited local names are preserved.

New Base games use engine 1.5.0/content `opponent-homes-event-choices-9`; new Expansion games use 2.1.0/content `tribes-objectives-powers-11`. Schemas and stored rooms/seats remain compatible. Historical Base and Expansion records retain their own rule identities and exact replay. No database migration is required.

The mixed-computer study uses 100 games at each player count, with Normal turns, Normal homes, Random Techs, Random Events and Base game. It rotates seats and near-equal controller populations; two-player games rotate the three possible pairings. Every completed final state retains the full command record and is checked by exact replay. Win rates divide fractional wins by seat appearances. Ultron uses Skynet's Base policy; its expansion-specific policy is outside this comparison.

The [downloadable study](https://github.com/charlie-fish/space-force/releases/download/v4.1.1/space-force-v4.1.1-computer-study.zip) contains the standalone report, CSV statistics, seed/seat manifest, source fingerprints and every final board/command record. Synthetic study records are retained outside the game bundle and production database.
