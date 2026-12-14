# Revised expansion cards: matched Tribe balance study

14 December 2026 · 3.0.0-expansion.12 · 1,440 new completed Ultron v Ultron games against cards-6. All 144 Tribes appear at every player count, in the same seats, deals, seeds and turn modes.

## Overall balance measure

Win shares split tied victories equally. Each card is compared with the equal-chance reference (50%, 33.3%, 25%, 20%, 16.7%, 14.3% by player count). The measure below is the average absolute deviation divided by that reference; lower means closer to equal. Each of the twelve cards and each player count has equal weight.

| Dimension | Previous deviation | Revised deviation | Relative reduction | 95% interval for change |
| --- | --- | --- | --- | --- |
| Objectives | 15.2% | 15.9% | -4.1% | -3.1 to 4.3 |
| Animals | 20.6% | 21.4% | -3.6% | -3.1 to 3.6 |

A negative change means improved balance on this measure. An interval spanning zero leaves the direction uncertain. These are descriptive, paired bootstrap intervals, not a formal multiple-comparison-adjusted verdict.

## Interpretation

- The predeclared combined measure gives Objective and Animal Power dispersion equal weight. Observed imbalance changed from 17.93% to 18.61%. Its approximate 95% paired-bootstrap interval for the change is -1.93 to 2.79; lower values mean closer to equal. Check history-comparison.md for all seven completed study versions and the separate 144-Tribe measure.
- Objectives: observed imbalance rose from 15.24% to 15.86%. Closer to equal at player counts 2, 3, 4, 5; farther from equal at 6, 7; unchanged at none.
- Animals: observed imbalance rose from 20.62% to 21.35%. Closer to equal at player counts 3; farther from equal at 2, 4, 6, 7; unchanged at 5.
- Objectives: approximate 95% paired-bootstrap interval for the change is -3.1 to 4.3; it includes zero, leaving the direction uncertain. It does not establish balance under optimal human play.
- Animals: approximate 95% paired-bootstrap interval for the change is -3.1 to 3.6; it includes zero, leaving the direction uncertain. It does not establish balance under optimal human play.
- 709 unaffected control games had exactly the same commands and final state after removing rule and artwork revision identifiers. This checks that unrelated gameplay was preserved.
- Wealthy win shares by player count: 2 players 56.9% to 52.8%; 3 players 21.5% to 29.9%; 4 players 17.2% to 27.1%; 5 players 13.3% to 16.7%; 6 players 12.5% to 20.1%; 7 players 13.1% to 20.2%. Shared victories are split equally.
- Elephants win shares by player count: 2 players 41.0% to 52.1%; 3 players 20.8% to 29.9%; 4 players 18.8% to 20.8%; 5 players 8.3% to 15.8%; 6 players 11.1% to 16.7%; 7 players 16.1% to 19.0%. Shared victories are split equally.
- Wealthy Objective completion: 2 players 90.3% to 90.3%; 3 players 69.4% to 86.1%; 4 players 77.1% to 78.1%; 5 players 83.3% to 86.7%; 6 players 72.2% to 80.6%; 7 players 76.2% to 90.5%.
- Wealthy: new win share is above equal chance at player counts 2, 4, 6, 7, below at 3, 5, and equal at none. These observed gaps are playtest signals, not proof that the card itself is too strong or weak.
- Elephants: new win share is above equal chance at player counts 2, 7, below at 3, 4, 5, and equal at 6. These observed gaps are playtest signals, not proof that the card itself is too strong or weak.
- The Lions starting-Tech cap and rotation assignments are identical in both cohorts. Government Incentives and Frontier Pioneer remain capped; the selection table audits their actual frequencies. No other Animal or Objective was retuned for this experiment.

## Balance by player count

| Players | Dimension | Previous deviation | Revised deviation | Reduction | 95% interval for change |
| --- | --- | --- | --- | --- | --- |
| 2 | Objectives | 6.7% | 6.2% | 6.9% | -2.9 to 2.6 |
| 2 | Animals | 15.7% | 16.4% | -4.4% | -3.2 to 4.1 |
| 3 | Objectives | 15.6% | 14.2% | 8.9% | -8.0 to 4.5 |
| 3 | Animals | 25.0% | 24.0% | 4.2% | -6.1 to 4.4 |
| 4 | Objectives | 17.0% | 16.3% | 4.1% | -6.9 to 7.1 |
| 4 | Animals | 14.9% | 18.1% | -20.9% | -4.8 to 9.2 |
| 5 | Objectives | 20.1% | 19.4% | 3.4% | -10.8 to 9.1 |
| 5 | Animals | 22.2% | 22.2% | -0.0% | -12.0 to 7.2 |
| 6 | Objectives | 18.8% | 20.1% | -7.4% | -9.4 to 13.7 |
| 6 | Animals | 27.8% | 28.5% | -2.5% | -7.9 to 11.4 |
| 7 | Objectives | 13.2% | 18.8% | -42.1% | -8.3 to 15.7 |
| 7 | Animals | 18.1% | 19.0% | -5.1% | -10.9 to 11.8 |


## Objective win shares: previous → revised

| Objective | 2 players | 3 players | 4 players | 5 players | 6 players | 7 players |
| --- | --- | --- | --- | --- | --- | --- |
| Amicable | 47.2% → 45.8% | 43.1% → 39.6% | 27.6% → 25.0% | 29.2% → 29.2% | 16.7% → 17.4% | 19.0% → 17.9% |
| Bright | 46.5% → 45.1% | 37.5% → 29.2% | 26.6% → 22.9% | 23.3% → 23.3% | 20.1% → 13.9% | 14.3% → 14.3% |
| Cautious | 54.2% → 56.9% | 36.1% → 36.8% | 31.2% → 30.2% | 13.3% → 13.3% | 12.5% → 16.0% | 14.3% → 11.1% |
| Diverse | 48.6% → 50.0% | 28.5% → 27.8% | 21.4% → 20.8% | 18.3% → 16.7% | 20.8% → 18.1% | 11.9% → 6.3% |
| Economical | 50.0% → 50.0% | 37.5% → 37.5% | 20.3% → 23.4% | 17.5% → 24.2% | 14.6% → 9.7% | 17.3% → 13.1% |
| Fertile | 57.6% → 56.2% | 33.3% → 31.2% | 28.1% → 26.0% | 20.0% → 19.2% | 20.8% → 19.4% | 15.5% → 14.1% |
| Invasive | 45.8% → 47.2% | 43.8% → 45.8% | 20.3% → 19.3% | 22.5% → 22.5% | 20.8% → 22.2% | 14.3% → 11.9% |
| Primitive | 43.8% → 43.8% | 32.6% → 35.4% | 20.3% → 18.2% | 17.5% → 17.5% | 13.2% → 14.6% | 11.9% → 13.1% |
| Sprawling | 51.4% → 51.4% | 26.4% → 27.1% | 29.7% → 31.8% | 24.2% → 19.2% | 19.4% → 22.9% | 15.5% → 16.1% |
| Threatening | 50.0% → 51.4% | 28.5% → 28.5% | 32.3% → 34.4% | 25.0% → 24.2% | 15.3% → 13.2% | 15.5% → 19.0% |
| Ubiquitous | 47.9% → 49.3% | 31.2% → 31.2% | 25.0% → 20.8% | 15.8% → 14.2% | 13.2% → 12.5% | 8.9% → 14.3% |
| Wealthy | 56.9% → 52.8% | 21.5% → 29.9% | 17.2% → 27.1% | 13.3% → 16.7% | 12.5% → 20.1% | 13.1% → 20.2% |


## Animal win shares: previous → revised

| Animal | 2 players | 3 players | 4 players | 5 players | 6 players | 7 players |
| --- | --- | --- | --- | --- | --- | --- |
| Ants | 45.8% → 47.2% | 30.6% → 31.2% | 26.0% → 23.4% | 20.8% → 20.8% | 25.7% → 26.4% | 12.5% → 9.5% |
| Chameleons | 25.0% → 23.6% | 26.4% → 25.0% | 22.4% → 22.4% | 18.3% → 15.0% | 6.9% → 9.7% | 11.9% → 12.3% |
| Dolphins | 55.6% → 54.2% | 25.7% → 21.5% | 28.6% → 32.3% | 16.7% → 11.7% | 11.8% → 9.7% | 14.3% → 11.9% |
| Elephants | 41.0% → 52.1% | 20.8% → 29.9% | 18.8% → 20.8% | 8.3% → 15.8% | 11.1% → 16.7% | 16.1% → 19.0% |
| Hares | 45.1% → 43.8% | 47.2% → 45.8% | 24.5% → 22.9% | 31.7% → 28.3% | 14.6% → 15.3% | 19.0% → 15.5% |
| Lions | 56.9% → 56.9% | 31.9% → 31.9% | 24.0% → 26.0% | 18.3% → 22.5% | 21.5% → 21.5% | 20.8% → 19.0% |
| Minks | 50.0% → 44.4% | 17.4% → 21.5% | 26.6% → 22.9% | 15.0% → 15.0% | 23.6% → 21.5% | 15.5% → 14.3% |
| Newts | 45.8% → 43.1% | 36.8% → 38.9% | 19.3% → 19.3% | 17.5% → 15.8% | 11.8% → 5.6% | 13.1% → 13.1% |
| Pangolins | 64.6% → 63.2% | 38.2% → 35.4% | 32.8% → 33.9% | 25.0% → 23.3% | 19.4% → 20.1% | 10.1% → 15.3% |
| Rats | 57.6% → 59.0% | 48.6% → 45.8% | 33.3% → 34.9% | 29.2% → 25.8% | 20.1% → 22.2% | 15.5% → 18.8% |
| Storks | 62.5% → 63.9% | 30.6% → 24.3% | 22.4% → 22.9% | 20.0% → 23.3% | 17.4% → 16.7% | 11.9% → 11.3% |
| Tortoises | 50.0% → 48.6% | 45.8% → 48.6% | 21.4% → 18.2% | 19.2% → 22.5% | 16.0% → 14.6% | 10.7% → 11.3% |


## Objective completion: previous → revised

| Objective | 2 players | 3 players | 4 players | 5 players | 6 players | 7 players |
| --- | --- | --- | --- | --- | --- | --- |
| Amicable | 50.0% → 50.0% | 79.2% → 80.6% | 58.3% → 59.4% | 63.3% → 68.3% | 68.1% → 69.4% | 63.1% → 59.5% |
| Bright | 55.6% → 55.6% | 62.5% → 61.1% | 72.9% → 72.9% | 73.3% → 73.3% | 69.4% → 70.8% | 63.1% → 66.7% |
| Cautious | 76.4% → 76.4% | 61.1% → 59.7% | 80.2% → 81.2% | 76.7% → 78.3% | 75.0% → 76.4% | 79.8% → 81.0% |
| Diverse | 59.7% → 61.1% | 68.1% → 65.3% | 56.2% → 58.3% | 70.0% → 71.7% | 65.3% → 65.3% | 52.4% → 51.2% |
| Economical | 73.6% → 77.8% | 72.2% → 69.4% | 69.8% → 72.9% | 68.3% → 73.3% | 52.8% → 50.0% | 69.0% → 61.9% |
| Fertile | 68.1% → 65.3% | 68.1% → 66.7% | 57.3% → 57.3% | 60.0% → 53.3% | 52.8% → 54.2% | 52.4% → 51.2% |
| Invasive | 41.7% → 41.7% | 80.6% → 77.8% | 64.6% → 66.7% | 70.0% → 68.3% | 76.4% → 76.4% | 75.0% → 70.2% |
| Primitive | 54.2% → 54.2% | 56.9% → 58.3% | 58.3% → 58.3% | 71.7% → 66.7% | 61.1% → 62.5% | 51.2% → 56.0% |
| Sprawling | 66.7% → 68.1% | 70.8% → 65.3% | 87.5% → 87.5% | 86.7% → 83.3% | 94.4% → 94.4% | 89.3% → 92.9% |
| Threatening | 66.7% → 68.1% | 73.6% → 73.6% | 85.4% → 85.4% | 86.7% → 83.3% | 90.3% → 91.7% | 86.9% → 85.7% |
| Ubiquitous | 61.1% → 62.5% | 80.6% → 79.2% | 85.4% → 82.3% | 88.3% → 86.7% | 81.9% → 83.3% | 89.3% → 85.7% |
| Wealthy | 90.3% → 90.3% | 69.4% → 86.1% | 77.1% → 78.1% | 83.3% → 86.7% | 72.2% → 80.6% | 76.2% → 90.5% |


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

- Wealthy now requires six Credits. Elephants can spend a slot to resolve an additional full Migration, including as the selecting player; Migration has no personal Settlement immunity. Ultron can opt in using its existing public Migration planner when it finds a beneficial redistribution. No other card, strategy weights, search, HAL, Skynet, information guards or Lions rotations change. This compares the requested corrections together, not isolated causal effects.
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
| 2 | previous | banking | 25 | 56.0% | 24.76 |
| 2 | previous | government-incentives | 24 | 58.3% | 24.96 |
| 2 | previous | frontier-pioneer | 23 | 56.5% | 24.74 |
| 2 | revised | banking | 25 | 56.0% | 24.88 |
| 2 | revised | government-incentives | 24 | 58.3% | 24.96 |
| 2 | revised | frontier-pioneer | 23 | 56.5% | 24.78 |
| 3 | previous | banking | 25 | 32.0% | 27.88 |
| 3 | previous | government-incentives | 24 | 25.0% | 28.08 |
| 3 | previous | frontier-pioneer | 23 | 39.1% | 28.04 |
| 3 | revised | banking | 25 | 32.0% | 27.56 |
| 3 | revised | government-incentives | 24 | 29.2% | 28.21 |
| 3 | revised | frontier-pioneer | 23 | 34.8% | 27.74 |
| 4 | previous | banking | 33 | 21.2% | 27.52 |
| 4 | previous | government-incentives | 32 | 31.2% | 28.25 |
| 4 | previous | frontier-pioneer | 31 | 19.4% | 26.81 |
| 4 | revised | banking | 33 | 27.3% | 27.45 |
| 4 | revised | government-incentives | 32 | 28.1% | 28.12 |
| 4 | revised | frontier-pioneer | 31 | 22.6% | 26.84 |
| 5 | previous | banking | 21 | 9.5% | 26.05 |
| 5 | previous | government-incentives | 20 | 30.0% | 28.60 |
| 5 | previous | frontier-pioneer | 19 | 15.8% | 26.63 |
| 5 | revised | banking | 21 | 14.3% | 26.38 |
| 5 | revised | government-incentives | 20 | 37.5% | 28.45 |
| 5 | revised | frontier-pioneer | 19 | 15.8% | 26.79 |
| 6 | previous | banking | 25 | 8.0% | 28.24 |
| 6 | previous | government-incentives | 24 | 35.4% | 29.00 |
| 6 | previous | frontier-pioneer | 23 | 21.7% | 28.09 |
| 6 | revised | banking | 25 | 6.0% | 28.44 |
| 6 | revised | government-incentives | 24 | 37.5% | 28.88 |
| 6 | revised | frontier-pioneer | 23 | 21.7% | 27.87 |
| 7 | previous | banking | 29 | 13.8% | 27.34 |
| 7 | previous | government-incentives | 28 | 32.1% | 28.11 |
| 7 | previous | frontier-pioneer | 27 | 16.7% | 27.07 |
| 7 | revised | banking | 29 | 20.7% | 27.28 |
| 7 | revised | government-incentives | 28 | 23.2% | 28.29 |
| 7 | revised | frontier-pioneer | 27 | 13.0% | 27.44 |

Starting-Tech subsets have only about 19–33 appearances per player count and retain their assigned Objectives and matchups; these are descriptive subgroups, not independent random Tech-choice experiments.
