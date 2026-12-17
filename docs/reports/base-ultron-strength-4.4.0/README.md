# Base Ultron strength — v4.4.0

Recorded 17 December 2026. This study is separate from all historical Base and Expansion cohorts.

360 fresh validation games using the revised Base Ultron, plus 360 matched controls using published v4.3.1 (`ultron-base-2`). Normal turns, normal random home systems, random Tech display, full random Events, Base rules. HAL and Skynet source bytes are unchanged. Two-player games rotate HAL–Skynet, Skynet–Ultron and Ultron–HAL; larger games balance controller populations and rotate seats. More than one Ultron can appear in larger games. The control changes every Ultron seat to the previous policy; these are paired populations, not old-v-new head-to-head matches.

## Results

| Players | Games | HAL win rate | Skynet win rate | New Ultron win rate | Previous Ultron win rate | Ultron seat appearances |
|---|---:|---:|---:|---:|---:|---:|
| 2 | 60 | 17.5% | 60.0% | 72.5% | 67.5% | 40 |
| 3 | 60 | 13.3% | 47.5% | 39.2% | 32.5% | 60 |
| 4 | 60 | 16.9% | 26.9% | 31.2% | 30.0% | 80 |
| 5 | 60 | 15.0% | 28.0% | 17.0% | 17.0% | 100 |
| 6 | 60 | 13.8% | 19.6% | 16.7% | 16.7% | 120 |
| 7 | 60 | 13.6% | 19.3% | 10.0% | 10.0% | 140 |

Win rate is wins divided by that AI's **player-seat appearances**, not all games. Ties remaining after the normal Credit tiebreak split one win equally. Rates need not sum to 100% when there are multiple seats per AI or two-player pairings. An equally strong player's reference rate is 1/player count. Small per-count samples are noisy; results describe these maps and opponents, not a universal difficulty guarantee.

Across 540 Ultron seat appearances per policy, the aggregate win rate changed from **22.5% to 23.8%**, a difference of **+1.30 percentage points**. Mean final score changed by **+0.020 points per Ultron seat**. A 5,000-replicate paired bootstrap, resampling complete matched games within each player count, gives a 95% interval of **+0.38 to +2.36 percentage points**. This interval excludes zero, supporting an overall improvement in this test population.

Commands changed in 10 of the 360 matched game pairs. The Ultron population's win share improved in 7 pairs and declined in 0. This is a modest endgame improvement; the five-, six- and seven-player win rates were unchanged in this cohort.

## Changes and fairness

The candidate preserves the published Base policy byte for byte beneath an optional endgame wrapper. Near the final two own actions, and at the final Tech purchase, it compares the existing choice with legal alternatives using three public-state opponent-style hypotheses. It changes the choice only for an outright predicted win in every completed hypothesis, with no hypothesis getting worse. It refuses predictions that would reveal an unknown system/Explore token, draw randomness, need an unmodelled future Ultron improvement, exceed the fixed step budget, or fail validation. Private simultaneous-action frames are excluded; final Tech purchases after those actions resolve can use the same check.

The paired runner saves computation by reusing the verified identical control-command prefix until the challenger changes a move. It then runs actual current decisions. This is behavioural equivalence, checked by the frozen Base-policy prefix, shared-rule/policy hashes and direct-run comparison; the game engine still applies and replays every candidate command. Archived moves are used only by the test runner, never by the game AI.

Base Ultron still excludes Government Incentives, Rapid Advance and Banking, and selects at most one of Death Sun or Soylent Green while the other is owned. It receives the existing masked observation: no seed/RNG access, hidden system face, hidden Explore outcome, undisclosed Event order, other players' sealed bid or unrevealed simultaneous selection. Hypothetical commands use the ordinary validation code on an isolated synthetic copy of that observation; they never inspect or modify the live state or draw hidden cards. All actual commands are submitted to the same rules engine. There are no extra rockets, resources or actions, and no external AI service. HAL, Skynet, Expansion Ultron, game rules, saves and human controls are unchanged. Existing old ownership is preserved.

Every reported game finished, passed rocket and capacity invariants, and exactly replayed all recorded commands. Source fingerprints are checked before and after each campaign. Regression checks cover immutable input, hidden-information substitution, existing Base Tech restrictions, frozen rule/policy files, 12 real public endgame continuations, winning Attack/Arcologies examples and 84 Expansion Ultron decisions. Validation maps were held aside during development, and validation outcomes were not used to tune the deployed policy. Development data are archived separately and are not included in the table.

A separate 18-game simultaneous-play check covered all six player counts, also finishing and exactly replaying through the unchanged rules. It is excluded from the normal-turn strength results.

The development archive retains two rejected candidate comparisons: aggregate Ultron wins fell from 52.5/270 to 49.5/270, and from 61/270 to 49.5/270. Neither candidate was deployed. Their source hashes and complete records are retained separately from this final cohort. Those results led to retaining the proven earlier policy and adding the guarded challenger instead of broader heuristic changes. Final validation uses a new seed schedule.

Decision timings in accelerated paired records are labelled: matching prefix samples reuse the control's measured cost plus the actual guard-check overhead; after divergence, decisions are measured directly. They must not be interpreted as an independently measured whole-game speed comparison.

## Audit and reproduction

- `summary.json`: source hashes, settings, complete case schedule, per-AI statistics, paired confidence interval and development manifests.
- `comparison.csv`: all per-AI/per-count rates, denominators and score distributions for both policies.
- `paired-results.csv`: matched Ultron outcomes and scores.
- `games.ndjson.gz`: every validation/control final state, command history, timing and strategy identity.
- `development-games.ndjson.gz`: tuning records, kept separate.
- `compatibility-games.ndjson.gz`: separate simultaneous-play checks.
- `recorded-sources.json.gz`: source snapshots retained by the final and compatibility campaigns and later development runs, including the published comparison policy. Earlier development records retain their hashes and complete replayable commands.
- `SHA256SUMS.txt`: checksums for the report bundle.

The manifest's `baseCommit` records the worktree's parent when the campaign began. Exact tested source and compiled-file fingerprints, together with the archived source snapshots, identify the candidate even when its final commit was created after the campaign started.

From this source revision, run `npm ci`, `node scripts/prepare-ultron-base-study.mjs work/ultron-base-before-4.3.1 v4.3.1`, `npx tsc -p tsconfig.tests.json`, then `node scripts/benchmark-base-ultron-strength.mjs --suite=validation --games=60 --seed=871600211`. This writes a new fingerprinted study under `work/`; it does not use production data. Use `scripts/report-base-ultron-strength.py` with its validation directory and retained development directories to rebuild this report. Timing values vary between runs; deterministic game decisions and final scores should match.
