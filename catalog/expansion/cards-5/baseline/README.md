# ultron-2-cards-4 expansion balance study

1440 completed all-Ultron games; 5472 player results; 144 Tribes at each of 2–7 players. Application 3.0.0-expansion.8, strategy ultron-2-cards-4, 14 December 2026.

Open report.html locally. all-144-tribes.csv is the requested 144-row table by player count. tribe-win-rates.csv has 864 rows with denominators, sole/shared wins, win share, approximate Wilson intervals, Objective success, scores and mode coverage. The Objective/Animal CSVs pool twelve combinations each. games.csv indexes every game. The action-mode CSVs separate normal and simultaneous play; an unobserved mode/Tribe cell is blank, never a false zero-percent result.

- Each Tribe has only 5–8 appearances at a given player count. Individual Tribe percentages are preliminary and very uncertain.
- This measures one frozen Ultron policy using each Tribe, not the best possible human play or a proof of balance.
- Controlled legal deals are seat-balanced, rather than an unconditioned sample of randomly dealt games.
- Normal random home systems, random Techs, full random Events; half normal turns and half simultaneous turns at every count. Mirrored homes and No Events were not studied.
- Mode coverage is balanced overall; an individual Tribe may have unequal normal/simultaneous appearances. The detailed CSV records both.
- Wilson intervals describe the binary win-or-shared-victory rate approximately; controlled matchups and players within games are dependent. They are not multiple-comparison-adjusted balance tests.
- Shared victories follow the game’s score and Credits tie-break rules. Zero observed wins does not imply a Tribe cannot win.

The manifest fixes the legal deals, seat-balanced schedule, independent map/Tech/Event seeds, modes and compiled source SHA-256 hashes. games.jsonl.gz is gzip-compressed JSON Lines, one complete record per game, with controlled-deal metadata, commands, the full final game state (board, players, scores and winners), and final-state digest. These are study fixtures, not ordinary importable game exports. No hidden engine information is passed to the AI.

Reproduce from this expansion branch:

    npm ci
    npm exec -- tsc -p tsconfig.tests.json
    gunzip -c catalog/expansion/cards-4-manifest.json.gz > work/tribe-manifest.json
    node scripts/tribe-selfplay.mjs --manifest work/tribe-manifest.json --output work/reproduced --workers 2

The runner checks policy hashes, validates every command and rocket invariant, and replays each completed game. CI uses --keep-going to expose all failures in a sweep, still returns failure, and preserves every failing case; complete reports require every predeclared case to finish. It stops and preserves a failed case rather than dropping it. Resume checks source hashes and settings before reusing completed records. The study-only history optimization is tested for exact equality with the ordinary engine, including full-game command journals/logs. The study harness uses the ordinary versioned engine and rule validation.

Controlled dealing is implemented only in scripts/lib/tribe-study.mjs. Random in-game dealing remains unchanged. Every game has unique Objectives and Animals, exactly as a legal without-replacement deal requires.

## Card revision comparison

Open comparison.html for the matched before/after analysis, or comparison.md for plain text. card-comparison.csv and balance-comparison.csv record every pooled card/player-count result and the dispersion measure; lions-starting-techs.csv audits the Tech selection caps. report.html and balance-heatmaps.pdf show the new 144-Tribe results. all-144-tribes.csv is the spreadsheet version.

Matched rerun of all 1,440 expansion.7 deals, seats, seeds, action modes and Lions rotations. Only Fertile (3 Settlements in each of 3 systems), Threatening (3 Ships) and Dolphins (three size-one planets) change. Restore the approved three-planet Dolphin art/geometry; keep all existing Ultron heuristics and the Lions cap. Fertile progress reads the rule threshold rather than a fixed four-system value. Same random normal homes, random Techs and full Events. All cases predeclared; no outcome-based selection. Combined three-card comparison, not isolated causal effects.

Each Tribe/count cell still has only 5–8 appearances; use the pooled results as preliminary evidence. Mean relative absolute deviation from equal win share is lower when pooled card balance is closer to equal. Approximate paired bootstrap intervals resample whole games within player count and action mode and are not adjusted for multiple comparisons.

The baseline/ folder preserves cards-3's 1,440-game corpus, manifest and summary. The top-level corpus contains the 1,440 new games, not a mixture of cohorts. No scheduled game is discarded. Full new command replay was required by the study runner. No human game records, live services or production data were used.

The source is frozen at commit 6ac1effee52399bd10da7689d570a8c1a58ec1fb on expansion/offline. Compiled source hashes are in manifest.json.gz and every game record. Reproduce the study from that commit, then run the retained reporting scripts from the reporting commit. SHA256SUMS.txt covers all included data and reports. No expansion merge or live deployment has occurred.
