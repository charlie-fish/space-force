# Space Force balance evidence · 16 December 2026

This read-only audit covers 15,066 retained completed expansion games: 15,051 complete final states plus 15 initial rules/replay games retaining results only. The eight complete balance studies account for 11,520 games (expansion.5, .6, .7, .8, .10, .11, .12 and .13). Additional completed development, strength, smoke and early comparison records are included, plus 2,887 completed games from two earlier interrupted CI campaigns (runs 49244652885 and 49249082699). All 30 retained CI ZIPs were downloaded and verified against GitHub’s SHA-256 digests. No games were rerun or rescored under newer rules.

Copies and reruns of identical final state/controller evidence are counted once. Unfinished/failure positions are excluded. Nested historical/report copies of the eight corpora and duplicate local exports are excluded. This audits the retained evidence, including the earlier CI archives, rather than every transient unit-test position. The source inventory, hashes and duplicate/exclusion counts are in expansion-summary.json.

## Tribes with no wins, or wins in every retained appearance

A sole or shared victory counts as a win. “Always” therefore means winning every observed appearance. No combination meets that condition across the full retained evidence. Counts combine historical rule versions and are not current-rule balance estimates.

| Players | Never won | Won every appearance |
| --- | --- | --- |
| 2 | None | None |
| 3 | None | None |
| 4 | None | None |
| 5 | Cautious Chameleons (0/56); Economical Storks (0/51); Ubiquitous Ants (0/50); Wealthy Newts (0/80) | None |
| 6 | Bright Elephants (0/60); Bright Newts (0/59); Economical Chameleons (0/60); Threatening Newts (0/60); Threatening Pangolins (0/66); Ubiquitous Chameleons (0/69); Wealthy Dolphins (0/60); Wealthy Pangolins (0/60) | None |
| 7 | Amicable Dolphins (0/73); Diverse Ants (0/70); Diverse Minks (0/69); Ubiquitous Elephants (0/70) | None |

Fertile Pangolins won 48/48 two-player appearances in the eight complete studies, but 59/60 across all retained completed games. Their loss is in preliminary CI run 49244652885, case balance-2-0-121. The same six matched setups were repeated across campaign versions; these are not 60 independent random setups. Most individual Tribe/count cells have only 5–8 appearances in each full study. The full sweeps share deals/seeds; different rules and policy revisions do not turn them into independent repetitions. Human play could produce different outcomes.

The eight complete studies alone have 27 never-winning Tribe/count cells. Including completed development games and the earlier CI campaigns reduces this to 16. Both scopes are preserved in the two expansion CSVs.

## The 600 default-settings Base games

100 games each at 2–7 players; Normal turns, Normal random homes, Random Tech display, Random Events, Base game. The original dataset is the unchanged v4.1.0 engine 1.5.0 study retained with v4.1.1; the efficiency patch changes no game rules or computer policies. HAL, Skynet and Ultron were mixed with rotated seats; two-player games rotated pairings. Ultron uses Skynet’s Base policy, so this represents two distinct strategic policies.

### Signals worth investigating

- **Starting position and central Adams.** The first seat won 44.5%, 31.33%, 25.5%, 16.5%, 8.5% and 7.0% at 2–7 players respectively (ties split). In all 100 seven-player games the first seat chose central Adams. Its 7% win rate is below the 14.29% equal-strength reference; the controller/count adjusted difference is −7.27 percentage points. The batch cannot separate central position, first-seat timing and deterministic home choice. A matched rotation of homes and starting seats would test that distinction.

- **Tech associations.** Arcologies had 269 final owners and a 29.74% per-owner win rate. Its descriptive difference from the same controller/player-count average was +5.97 percentage points; Government Incentives had 543 final owners and +3.84 points. These are associations, affected by wealth, timing, one-point Tech ownership, other cards, and the ability of successful players to buy more Techs. They are priorities for controlled card-price/synergy playtests.

- **Event leverage.** Migration was selected 171 times; its selectors’ win rate was 43.57%, with a +9.61-point controller/count residual. Vorsprung was selected 158 times, with 33.86% and +8.50 points respectively. Selection is strategic and correlated with current advantage and bidding resources; these differences do not measure causal Event strength.

- **AI coverage is uneven.** Death Sun was displayed in 192 games and acquired once; Soylent Green in 209 games and acquired once. Cloaking had four acquisitions across 229 games displaying it; Mercenaries had ten across 197. By comparison Rapid Advance had 963 acquisitions across 222 games displaying it, including reacquisitions after Sabotage. These tests give little information about effective use of the rarely bought cards. Famine appeared among the Event candidates 178 times and was never selected. Availability counts include late additions from Technological Singularity and do not measure time available.

- **Expansion and coexistence dominate the observed scores.** Settled planets supplied approximately 59–62% of points. Players averaged 10.36–12.15 shared planets by player count. The recorded policies favour spreading settlements and sharing planets; a stronger combat policy or human group could test whether this is an AI preference or a balance concern.

- **Close scores make Credits consequential.** Top point scores tied before the Credit tie-break in 11, 18, 28, 36, 24 and 35 of the 100 games at 2–7 players respectively. The average first-to-second point gap fell from 3.27 at two players to 0.99 at seven. Remaining Credits therefore should not automatically be treated as wasted resources.

| Players | Mean score | Planet points | Patrol points | Tech points | Mean Credits | Mean Reserve | Top point-score ties / 100 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 2 | 21.59 | 13.29 | 3.54 | 4.75 | 8.82 | 3.15 | 11 |
| 3 | 25.24 | 15.41 | 5.00 | 4.83 | 6.14 | 2.14 | 18 |
| 4 | 23.70 | 14.41 | 5.18 | 4.11 | 6.32 | 3.54 | 28 |
| 5 | 24.24 | 14.84 | 5.36 | 4.04 | 5.52 | 3.48 | 36 |
| 6 | 24.61 | 14.90 | 5.55 | 4.16 | 5.17 | 3.02 | 24 |
| 7 | 23.67 | 14.04 | 5.47 | 4.17 | 5.74 | 3.19 | 35 |

All rows, including low-frequency cards and negative associations, are retained in the CSVs. Controller/count residuals subtract each seat’s controller/player-count average win share before averaging the selected subset. This reduces those two confounders only. Observations from the same game and multiple Events selected by the same player are correlated. There are many comparisons and no randomized card/home intervention; these are leads for playtesting, not significance claims.

## Efficiency patch verification

The UI computes selectable stacks once per board redraw and shares the result between systems. Actions and Supply and the Status Box share one score calculation per redraw. PRODUCE display quantities share one production calculation. Point rotation reuses sine/cosine values, halving trigonometric calls from four to two per point. Derived results live only for the current redraw, so no persistent game or private-decision cache is introduced.

A local JSDOM comparison against compiled v4.1.1 preserved the exact rendered output for Board, Techs, Event, Actions and Supply, and Player aid at each player count. All 1,210 coordinate comparisons were exact, including fractional and out-of-range rotations. This is an operation-count/DOM comparison, not a mobile frame-rate measurement.

| Players | Previous last-token reads | New last-token reads | Reduction |
| --- | ---: | ---: | ---: |
| 2 | 21 | 12 | 42.9% |
| 3 | 45 | 20 | 55.6% |
| 4 | 77 | 28 | 63.6% |
| 5 | 117 | 36 | 69.2% |
| 6 | 176 | 44 | 75.0% |
| 7 | 192 | 48 | 75.0% |

## Files and reproduction

- expansion-all-retained.csv: all 864 Tribe/count cells across all retained completed evidence, with exact denominators and wins.
- expansion-complete-studies.csv: the narrower eight-full-study scope.
- expansion-summary.json: provenance, exclusions, copies, source counts and hashes.
- expansion-local-supplement.jsonl.gz: the 62 early local balance records missing from the catalog archives.
- expansion-ci-outcomes.jsonl.gz: compact verified outcomes, final-state hashes and policy hashes for the 2,887 additional completed CI games; full boards remain in the original ZIPs.
- early-ci-artifacts-manifest.json: the 30 original GitHub artifact IDs and ZIP digests. The two interrupted campaigns each retain a failed/nonfinal case, excluded from win/loss counts.
- base-player-results.csv: all 2,700 Base player outcomes and final Tech ownership.
- base-by-player-count.csv, base-by-starting-seat.csv, base-home-associations.csv, base-tech-associations.csv and base-event-associations.csv: complete descriptive results.
- base-summary.json and render-benchmark.json: full machine-readable summaries and output hashes.

From the live checkout, with the retained offline expansion archives and original 600-game dataset available:

```sh
python scripts/audit-balance-evidence.py --expansion-root ../space-force-expansion --base-root work/computer-mix-4.1.0 --local-supplement docs/reports/balance-audit-2026-12-16/expansion-local-supplement.jsonl.gz --ci-outcomes docs/reports/balance-audit-2026-12-16/expansion-ci-outcomes.jsonl.gz --output work/reproduced-balance-audit
```

The compact CI outcomes reproduce the win/loss aggregation. To revalidate their original full boards, download the ZIPs listed in early-ci-artifacts-manifest.json and pass their folder with --ci-artifacts instead of --ci-outcomes.

Render comparison: compile v4.1.1 UI/geometry modules in an isolated checkout, retain them next to their compiled dependencies, compile the current checkout, then run scripts/benchmark-ui-render.mjs with those two baseline module paths and an output JSON path. The hashes in render-benchmark.json identify the measured modules.

The original full Base study (all 600 final boards and commands) is downloadable at https://github.com/charlie-fish/space-force/releases/download/v4.1.1/space-force-v4.1.1-computer-study.zip . Historical expansion sources remain in the offline expansion checkout; no expansion rules or production data were changed by this audit.
