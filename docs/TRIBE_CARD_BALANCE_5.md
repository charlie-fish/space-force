# Revised expansion cards: matched Tribe balance study

14 December 2026 · 3.0.0-expansion.10 · 1,440 new completed Ultron v Ultron games against cards-4. All 144 Tribes appear at every player count, in the same seats, deals, seeds and turn modes.

## Overall balance measure

Win shares split tied victories equally. Each card is compared with the equal-chance reference (50%, 33.3%, 25%, 20%, 16.7%, 14.3% by player count). The measure below is the average absolute deviation divided by that reference; lower means closer to equal. Each of the twelve cards and each player count has equal weight.

| Dimension | Previous deviation | Revised deviation | Relative reduction | 95% interval for change |
| --- | --- | --- | --- | --- |
| Objectives | 18.2% | 14.6% | 19.7% | -4.4 to 0.1 |
| Animals | 20.0% | 19.4% | 2.9% | -2.1 to 2.2 |

A negative change means improved balance on this measure. An interval spanning zero leaves the direction uncertain. These are descriptive, paired bootstrap intervals, not a formal multiple-comparison-adjusted verdict.

## Interpretation

- The predeclared combined measure gives Objective and Animal Power dispersion equal weight. Observed imbalance changed from 19.11% to 17.02%. Its approximate 95% paired-bootstrap interval for the change is -2.68 to 0.45; lower values mean closer to equal. Check history-comparison.md for all five completed study versions and the separate 144-Tribe measure.
- Objectives: observed imbalance fell from 18.21% to 14.62%. Closer to equal at player counts 2, 3, 4, 5, 6, 7; farther from equal at none; unchanged at none.
- Animals: observed imbalance fell from 20.00% to 19.43%. Closer to equal at player counts 3, 4; farther from equal at 2, 5; unchanged at 6, 7.
- Objectives: approximate 95% paired-bootstrap interval for the change is -4.4 to 0.1; it includes zero, leaving the direction uncertain. It does not establish balance under optimal human play.
- Animals: approximate 95% paired-bootstrap interval for the change is -2.1 to 2.2; it includes zero, leaving the direction uncertain. It does not establish balance under optimal human play.
- 984 unaffected control games had exactly the same commands and final state after removing rule and artwork revision identifiers. This checks that unrelated gameplay was preserved.
- Fertile win shares by player count: 2 players 69.4% to 59.7%; 3 players 38.9% to 31.9%; 4 players 33.3% to 26.0%; 5 players 29.2% to 20.8%; 6 players 26.4% to 22.2%; 7 players 19.6% to 15.5%. Shared victories are split equally.
- Fertile Objective completion: 2 players 88.9% to 68.1%; 3 players 91.7% to 72.2%; 4 players 88.5% to 57.3%; 5 players 88.3% to 61.7%; 6 players 87.5% to 52.8%; 7 players 84.5% to 53.6%.
- Fertile: new win share is above equal chance at player counts 2, 4, 5, 6, 7, below at 3, and equal at none. These observed gaps are playtest signals, not proof that the card itself is too strong or weak.
- The Lions starting-Tech cap and rotation assignments are identical in both cohorts. Government Incentives and Frontier Pioneer remain capped; the selection table audits their actual frequencies. No other Animal or Objective was retuned for this experiment.

## Balance by player count

| Players | Dimension | Previous deviation | Revised deviation | Reduction | 95% interval for change |
| --- | --- | --- | --- | --- | --- |
| 2 | Objectives | 11.3% | 8.6% | 24.5% | -4.6 to -0.5 |
| 2 | Animals | 14.8% | 16.2% | -9.4% | -0.9 to 3.3 |
| 3 | Objectives | 18.4% | 16.7% | 9.4% | -4.6 to 2.8 |
| 3 | Animals | 20.8% | 20.1% | 3.3% | -3.6 to 2.4 |
| 4 | Objectives | 15.6% | 13.2% | 15.6% | -5.8 to 3.4 |
| 4 | Animals | 21.9% | 17.0% | 22.2% | -7.9 to 2.1 |
| 5 | Objectives | 22.9% | 18.8% | 18.2% | -8.8 to 4.6 |
| 5 | Animals | 19.4% | 20.1% | -3.6% | -3.4 to 7.1 |
| 6 | Objectives | 20.1% | 15.3% | 24.1% | -9.8 to 3.1 |
| 6 | Animals | 25.7% | 25.7% | -0.0% | -6.1 to 7.9 |
| 7 | Objectives | 20.8% | 15.3% | 26.7% | -9.7 to 4.5 |
| 7 | Animals | 17.4% | 17.4% | -0.0% | -7.4 to 7.6 |


## Objective win shares: previous → revised

| Objective | 2 players | 3 players | 4 players | 5 players | 6 players | 7 players |
| --- | --- | --- | --- | --- | --- | --- |
| Amicable | 47.2% → 48.6% | 44.4% → 43.1% | 26.6% → 27.6% | 30.8% → 32.5% | 17.4% → 17.4% | 19.0% → 19.0% |
| Bright | 47.2% → 47.2% | 40.3% → 40.3% | 26.6% → 26.0% | 20.8% → 23.3% | 16.7% → 18.1% | 12.5% → 14.3% |
| Cautious | 50.7% → 52.1% | 34.7% → 36.1% | 26.6% → 28.6% | 13.3% → 15.0% | 13.9% → 16.0% | 16.7% → 16.1% |
| Diverse | 48.6% → 48.6% | 31.2% → 31.2% | 26.0% → 25.0% | 16.7% → 18.3% | 19.4% → 19.4% | 13.1% → 13.1% |
| Economical | 45.1% → 46.5% | 26.4% → 26.4% | 20.8% → 19.8% | 16.7% → 18.3% | 18.8% → 16.0% | 19.0% → 18.5% |
| Fertile | 69.4% → 59.7% | 38.9% → 31.9% | 33.3% → 26.0% | 29.2% → 20.8% | 26.4% → 22.2% | 19.6% → 15.5% |
| Invasive | 45.8% → 45.8% | 45.1% → 46.5% | 20.3% → 20.3% | 22.5% → 22.5% | 21.5% → 21.5% | 14.9% → 15.5% |
| Primitive | 41.0% → 43.8% | 32.6% → 34.0% | 20.8% → 21.9% | 16.7% → 18.3% | 10.4% → 11.8% | 10.7% → 11.3% |
| Sprawling | 56.9% → 56.9% | 26.4% → 29.2% | 19.8% → 22.9% | 15.8% → 15.8% | 12.5% → 11.8% | 9.5% → 10.7% |
| Threatening | 45.8% → 47.2% | 27.1% → 27.1% | 34.4% → 35.4% | 24.2% → 23.3% | 13.9% → 15.3% | 14.3% → 14.3% |
| Ubiquitous | 45.1% → 46.5% | 29.9% → 31.2% | 24.5% → 26.0% | 16.7% → 16.7% | 13.9% → 15.3% | 10.7% → 10.7% |
| Wealthy | 56.9% → 56.9% | 22.9% → 22.9% | 20.3% → 20.3% | 16.7% → 15.0% | 15.3% → 15.3% | 11.3% → 12.5% |


## Animal win shares: previous → revised

| Animal | 2 players | 3 players | 4 players | 5 players | 6 players | 7 players |
| --- | --- | --- | --- | --- | --- | --- |
| Ants | 47.2% → 44.4% | 33.3% → 31.9% | 18.2% → 19.3% | 23.3% → 21.7% | 20.1% → 24.3% | 11.9% → 13.7% |
| Chameleons | 26.4% → 25.0% | 27.8% → 27.8% | 20.3% → 23.4% | 19.2% → 19.2% | 9.7% → 9.7% | 10.7% → 10.7% |
| Dolphins | 59.7% → 58.3% | 28.5% → 27.1% | 31.2% → 28.6% | 15.0% → 16.7% | 13.9% → 9.7% | 15.5% → 13.1% |
| Elephants | 43.1% → 43.1% | 27.8% → 27.8% | 19.8% → 19.8% | 10.8% → 6.7% | 12.5% → 12.5% | 12.5% → 12.5% |
| Hares | 47.9% → 46.5% | 43.1% → 43.1% | 26.0% → 24.0% | 30.0% → 32.5% | 10.4% → 12.5% | 17.9% → 20.2% |
| Lions | 55.6% → 56.9% | 29.2% → 29.2% | 33.3% → 29.7% | 17.5% → 17.5% | 25.0% → 23.6% | 20.8% → 20.8% |
| Minks | 46.5% → 47.9% | 16.0% → 17.4% | 21.9% → 24.0% | 21.7% → 20.0% | 18.8% → 18.8% | 14.9% → 14.9% |
| Newts | 44.4% → 44.4% | 39.6% → 39.6% | 21.4% → 22.4% | 19.2% → 19.2% | 13.2% → 15.3% | 14.3% → 14.3% |
| Pangolins | 60.4% → 63.2% | 38.2% → 36.8% | 35.9% → 37.0% | 20.8% → 20.8% | 21.5% → 18.8% | 13.7% → 11.3% |
| Rats | 55.6% → 56.9% | 45.8% → 44.4% | 31.2% → 30.2% | 27.5% → 27.5% | 21.5% → 22.9% | 17.3% → 15.5% |
| Storks | 58.3% → 59.7% | 29.2% → 31.9% | 20.3% → 20.3% | 20.0% → 21.7% | 18.8% → 17.4% | 13.7% → 14.9% |
| Tortoises | 54.9% → 53.5% | 41.7% → 43.1% | 20.3% → 21.4% | 15.0% → 16.7% | 14.6% → 14.6% | 8.3% → 9.5% |


## Objective completion: previous → revised

| Objective | 2 players | 3 players | 4 players | 5 players | 6 players | 7 players |
| --- | --- | --- | --- | --- | --- | --- |
| Amicable | 50.0% → 50.0% | 77.8% → 76.4% | 59.4% → 59.4% | 61.7% → 61.7% | 66.7% → 66.7% | 64.3% → 64.3% |
| Bright | 55.6% → 55.6% | 63.9% → 63.9% | 74.0% → 74.0% | 75.0% → 75.0% | 70.8% → 70.8% | 61.9% → 61.9% |
| Cautious | 80.6% → 79.2% | 61.1% → 62.5% | 81.2% → 81.2% | 80.0% → 76.7% | 76.4% → 76.4% | 81.0% → 81.0% |
| Diverse | 61.1% → 61.1% | 69.4% → 69.4% | 59.4% → 58.3% | 71.7% → 71.7% | 65.3% → 65.3% | 53.6% → 53.6% |
| Economical | 68.1% → 68.1% | 51.4% → 51.4% | 68.8% → 67.7% | 70.0% → 71.7% | 56.9% → 56.9% | 69.0% → 69.0% |
| Fertile | 88.9% → 68.1% | 91.7% → 72.2% | 88.5% → 57.3% | 88.3% → 61.7% | 87.5% → 52.8% | 84.5% → 53.6% |
| Invasive | 43.1% → 43.1% | 83.3% → 83.3% | 67.7% → 65.6% | 70.0% → 70.0% | 77.8% → 76.4% | 75.0% → 77.4% |
| Primitive | 54.2% → 54.2% | 56.9% → 56.9% | 58.3% → 58.3% | 70.0% → 70.0% | 61.1% → 61.1% | 51.2% → 51.2% |
| Sprawling | 72.2% → 72.2% | 76.4% → 77.8% | 78.1% → 79.2% | 73.3% → 73.3% | 83.3% → 83.3% | 76.2% → 76.2% |
| Threatening | 69.4% → 69.4% | 73.6% → 73.6% | 87.5% → 88.5% | 88.3% → 88.3% | 93.1% → 93.1% | 88.1% → 88.1% |
| Ubiquitous | 61.1% → 61.1% | 81.9% → 81.9% | 86.5% → 86.5% | 90.0% → 86.7% | 79.2% → 79.2% | 89.3% → 90.5% |
| Wealthy | 91.7% → 91.7% | 68.1% → 70.8% | 78.1% → 78.1% | 83.3% → 83.3% | 77.8% → 76.4% | 77.4% → 77.4% |


## Lions starting Tech selections

| Players | Cohort | Tech | Selections | Share |
| --- | --- | --- | --- | --- |
| 2 | previous | banking | 25 | 34.7% |
| 2 | previous | government-incentives | 24 | 33.3% |
| 2 | previous | frontier-pioneer | 23 | 31.9% |
| 2 | revised | banking | 25 | 34.7% |
| 2 | revised | government-incentives | 24 | 33.3% |
| 2 | revised | frontier-pioneer | 23 | 31.9% |
| 3 | previous | banking | 25 | 34.7% |
| 3 | previous | government-incentives | 24 | 33.3% |
| 3 | previous | frontier-pioneer | 23 | 31.9% |
| 3 | revised | banking | 25 | 34.7% |
| 3 | revised | government-incentives | 24 | 33.3% |
| 3 | revised | frontier-pioneer | 23 | 31.9% |
| 4 | previous | banking | 33 | 34.4% |
| 4 | previous | government-incentives | 32 | 33.3% |
| 4 | previous | frontier-pioneer | 31 | 32.3% |
| 4 | revised | banking | 33 | 34.4% |
| 4 | revised | government-incentives | 32 | 33.3% |
| 4 | revised | frontier-pioneer | 31 | 32.3% |
| 5 | previous | banking | 21 | 35.0% |
| 5 | previous | government-incentives | 20 | 33.3% |
| 5 | previous | frontier-pioneer | 19 | 31.7% |
| 5 | revised | banking | 21 | 35.0% |
| 5 | revised | government-incentives | 20 | 33.3% |
| 5 | revised | frontier-pioneer | 19 | 31.7% |
| 6 | previous | banking | 25 | 34.7% |
| 6 | previous | government-incentives | 24 | 33.3% |
| 6 | previous | frontier-pioneer | 23 | 31.9% |
| 6 | revised | banking | 25 | 34.7% |
| 6 | revised | government-incentives | 24 | 33.3% |
| 6 | revised | frontier-pioneer | 23 | 31.9% |
| 7 | previous | banking | 29 | 34.5% |
| 7 | previous | government-incentives | 28 | 33.3% |
| 7 | previous | frontier-pioneer | 27 | 32.1% |
| 7 | revised | banking | 29 | 34.5% |
| 7 | revised | government-incentives | 28 | 33.3% |
| 7 | revised | frontier-pioneer | 27 | 32.1% |


## Limits and reproduction

- Only Fertile changes relative to expansion.8, from three Settlements in three systems to four Settlements in three systems. Existing Ultron Fertile partial-progress, settlement-preference and Famine-protection heuristics read the new thresholds, with all weights, search, other cards and Lions rotations fixed. Expansion.9 restored the older three-per-four rule but had no balance sweep. The matched comparison tests the new card with a rule-aware instance of the same policy.
- Controlled legal deals, seats, seeds and action modes match the prior study. Diverging decisions change subsequent seeded random draws and game histories; later Event selections need not match.
- Each Tribe/count cell has only 5–8 appearances. Pooled card results are more useful, but still preliminary.
- This measures one Ultron policy, not optimal human play. Unchanged HAL/Skynet were not opponents in this study.
- Lions use the retained Government Incentives / Frontier Pioneer / Banking mix. The game permits every starting Tech of value 6–10, but this study does not measure Lions strength with other starting Techs.
- Approximate 95% bootstrap intervals resample entire paired games within player count and action mode. They preserve player dependence within a game but do not establish independent random sampling of these controlled matchups, and are not adjusted for multiple comparisons.
- Normal random homes, random Techs and full Events; half normal and half simultaneous turns. No mirrored-home or No Events claim.
- Whole-game win shares split tied victories equally; the game still uses its ordinary score and Credits tie-break.

All scheduled cases must finish and pass exact command replay. The original cohort and its report remain unchanged. The new compressed manifest records the full schedule, revised Lions rotations and compiled source hashes. `games.jsonl.gz` retains every new final state and command journal.

Open `report.html` for the new 144-Tribe matrix; open `comparison.html` for this before/after analysis. `all-144-tribes.csv` contains all six player-count columns. The card/Tribe CSVs include denominators and uncertainty. Reproduce with `python scripts/compare-tribe-cards.py CURRENT_REPORT BASELINE_REPORT` using the folders recorded in comparison.json.


## Lions performance by starting Tech

| Players | Cohort | Tech | n | Win share | Mean score |
| --- | --- | --- | --- | --- | --- |
| 2 | previous | banking | 25 | 56.0% | 24.84 |
| 2 | previous | government-incentives | 24 | 54.2% | 24.96 |
| 2 | previous | frontier-pioneer | 23 | 56.5% | 25.17 |
| 2 | revised | banking | 25 | 56.0% | 24.88 |
| 2 | revised | government-incentives | 24 | 58.3% | 24.96 |
| 2 | revised | frontier-pioneer | 23 | 56.5% | 25.22 |
| 3 | previous | banking | 25 | 28.0% | 28.00 |
| 3 | previous | government-incentives | 24 | 29.2% | 28.12 |
| 3 | previous | frontier-pioneer | 23 | 30.4% | 28.00 |
| 3 | revised | banking | 25 | 28.0% | 27.88 |
| 3 | revised | government-incentives | 24 | 29.2% | 28.08 |
| 3 | revised | frontier-pioneer | 23 | 30.4% | 27.96 |
| 4 | previous | banking | 33 | 24.2% | 27.39 |
| 4 | previous | government-incentives | 32 | 42.2% | 28.56 |
| 4 | previous | frontier-pioneer | 31 | 33.9% | 27.26 |
| 4 | revised | banking | 33 | 24.2% | 27.42 |
| 4 | revised | government-incentives | 32 | 35.9% | 28.25 |
| 4 | revised | frontier-pioneer | 31 | 29.0% | 27.13 |
| 5 | previous | banking | 21 | 9.5% | 26.24 |
| 5 | previous | government-incentives | 20 | 30.0% | 28.65 |
| 5 | previous | frontier-pioneer | 19 | 13.2% | 26.95 |
| 5 | revised | banking | 21 | 9.5% | 26.19 |
| 5 | revised | government-incentives | 20 | 32.5% | 28.55 |
| 5 | revised | frontier-pioneer | 19 | 10.5% | 26.37 |
| 6 | previous | banking | 25 | 16.0% | 28.04 |
| 6 | previous | government-incentives | 24 | 37.5% | 29.12 |
| 6 | previous | frontier-pioneer | 23 | 21.7% | 28.22 |
| 6 | revised | banking | 25 | 12.0% | 28.00 |
| 6 | revised | government-incentives | 24 | 37.5% | 28.92 |
| 6 | revised | frontier-pioneer | 23 | 21.7% | 28.22 |
| 7 | previous | banking | 29 | 19.0% | 27.66 |
| 7 | previous | government-incentives | 28 | 25.0% | 27.96 |
| 7 | previous | frontier-pioneer | 27 | 18.5% | 27.00 |
| 7 | revised | banking | 29 | 13.8% | 27.34 |
| 7 | revised | government-incentives | 28 | 30.4% | 27.93 |
| 7 | revised | frontier-pioneer | 27 | 18.5% | 27.11 |

Starting-Tech subsets have only about 19–33 appearances per player count and retain their assigned Objectives and matchups; these are descriptive subgroups, not independent random Tech-choice experiments.
