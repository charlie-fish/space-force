# Base Ultron comparison · v4.3.0

Fresh paired validation: the three policies use matching initial seeds, focal seats, maps and opponents. Each game has one focal Ultron; opponents use the frozen v4.2.0 HAL/Skynet policies. Normal and simultaneous actions are included. Previous allows all Techs; restricted has the new bans/preferences with the old round planner; tactical adds the new Base planning. Co-winners split one victory. Every completed game passed invariants and exact command replay. Development maps were not used for this validation. Small per-count samples do not establish universal playing strength or calibration against humans.

| Players | Old unrestricted Ultron | Restricted old planner | New Base Ultron | New minus restricted mean score margin |
| --- | --- | --- | --- | --- |
| 2 | 25.00% | 50.00% | 62.50% | 0.88 |
| 3 | 50.00% | 37.50% | 18.75% | -0.75 |
| 4 | 43.75% | 0.00% | 12.50% | 0.63 |
| 5 | 37.50% | 12.50% | 12.50% | 0.50 |
| 6 | 12.50% | 0.00% | 0.00% | 0.00 |
| 7 | 25.00% | 6.25% | 12.50% | 0.13 |

Each policy played 48 games, 8 per player count. These games are separate from the original 600-game v4.1.0 study.

previous: 15.50 fractional wins / 48 games (32.29%), mean score 23.75, mean score margin -1.21.

restricted: 8.50 fractional wins / 48 games (17.71%), mean score 23.21, mean score margin -1.75.

tactical: 9.50 fractional wins / 48 games (19.79%), mean score 23.31, mean score margin -1.52.

Paired changes and bootstrap intervals are in summary.json. These comparisons do not imply stronger play at every player count. All new-policy games reject the three forbidden Techs, including free claims. Expansion's 84 frozen decisions and the original 600 saved-game replays are checked separately. No production records were used.

Reproduce: npm run server:build; node scripts/prepare-ultron-base-study.mjs; node scripts/benchmark-ultron-base.mjs --suite=validation --games=8. The manifest records fixed scenarios and source fingerprints.

The new planner gained 2.08 percentage points against the restricted planner. The paired 95% bootstrap interval is -8.33 to 12.50 points, so this small gain is uncertain. The old unrestricted policy won 32.29%, versus 19.79% for the new policy. These tests do not show that the new planner recovers the strength lost to the three Tech bans.

The 120 completed development games are retained separately in development-games.ndjson.gz, with campaign summaries in development-summary.json. They are excluded from the fresh validation table.
