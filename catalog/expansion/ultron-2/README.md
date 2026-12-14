# Ultron-2 expansion balance study

1440 completed all-Ultron games; 5472 player results; 144 Tribes at each of 2–7 players. Application 3.0.0-expansion.5, strategy ultron-2, 14 December 2026.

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
    gunzip -c catalog/expansion/ultron-2/manifest.json.gz > work/tribe-manifest.json
    node scripts/tribe-selfplay.mjs --manifest work/tribe-manifest.json --output work/reproduced --workers 2

The runner checks policy hashes, validates every command and rocket invariant, and replays each completed game. CI uses --keep-going to expose all failures in a sweep, still returns failure, and preserves every failing case; complete reports require every predeclared case to finish. It stops and preserves a failed case rather than dropping it. Resume checks source hashes and settings before reusing completed records. The study-only history optimization is tested for exact equality with the ordinary engine, including full-game command journals/logs. Production engine and rules are unchanged.

Controlled dealing is implemented only in scripts/lib/tribe-study.mjs. Random in-game dealing remains unchanged. Every game has unique Objectives and Animals, exactly as a legal without-replacement deal requires.

The separate strength comparison rotates one revised Ultron through every seat against frozen Ultron-1 opponents, alongside an all-Ultron-1 counterfactual for the same deal and seed. Both policies receive the same narrow public-information corrections for Chameleon production (the power slot spends a Reserve rocket before production) and the requirement to choose Flexibility’s performed action before submitting an action payload. These corrections are not counted as strategic improvements. A stale Chameleon prompt with no Reserve rocket is skipped legally by both versions. Comparison and development games are excluded from the balance tables.

The expansion remains offline on expansion/offline. HAL, Skynet and live v3.0.0 are unchanged.

The six-page balance-heatmaps.pdf presents every combination at each player count. all-144-tribes.md includes the complete table, pooled summaries and observations to investigate. verification.json records ordinary-engine replay spot checks and the source/run identity. The normal initial round limits apply; Ragnarök can shorten games according to its existing rule.

To regenerate the PDF after the CSV/HTML report, run `python3 scripts/plot-tribe-report.py catalog/expansion/ultron-2` (Matplotlib and NumPy required only for this optional report step).

Animal Power analysis is in animal-power-usage.html and animal-power-usage.md, with CSVs and per-appearance data. It uses the same 1,440-game cohort and includes exact Hare route attribution and a replay audit of every Pangolin placement.
