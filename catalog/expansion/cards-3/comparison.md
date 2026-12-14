# Revised expansion cards: matched Tribe balance study

14 December 2026 · 3.0.0-expansion.7 · 1,440 new completed Ultron v Ultron games against cards-2. All 144 Tribes appear at every player count, in the same seats, deals, seeds and turn modes.

## Overall balance measure

Win shares split tied victories equally. Each card is compared with the equal-chance reference (50%, 33.3%, 25%, 20%, 16.7%, 14.3% by player count). The measure below is the average absolute deviation divided by that reference; lower means closer to equal. Each of the twelve cards and each player count has equal weight.

| Dimension | Previous deviation | Revised deviation | Relative reduction | 95% interval for change |
| --- | --- | --- | --- | --- |
| Objectives | 18.6% | 15.9% | 14.6% | -5.3 to 2.7 |
| Animals | 20.2% | 20.2% | 0.1% | -3.5 to 4.5 |

A negative change means improved balance on this measure. An interval spanning zero leaves the direction uncertain. These are descriptive, paired bootstrap intervals, not a formal multiple-comparison-adjusted verdict.

## Interpretation

- Objectives: observed imbalance fell from 18.56% to 15.86%. Closer to equal at player counts 3, 4, 5, 6; farther from equal at 2; unchanged at 7.
- Animals: observed imbalance fell from 20.18% to 20.16%. Closer to equal at player counts 4, 5; farther from equal at 2, 3, 6, 7; unchanged at none.
- Objectives: approximate 95% paired-bootstrap interval for the change is -5.3 to 2.7; it includes zero, leaving the direction uncertain. It does not establish balance under optimal human play.
- Animals: approximate 95% paired-bootstrap interval for the change is -3.5 to 4.5; it includes zero, leaving the direction uncertain. It does not establish balance under optimal human play.
- 607 unaffected control games had exactly the same commands and final state after removing only rule-version identifiers. This checks that unrelated gameplay was preserved.
- Bright win shares by player count: 2 players 44.4% to 48.6%; 3 players 31.2% to 37.5%; 4 players 27.6% to 29.7%; 5 players 21.7% to 15.8%; 6 players 21.5% to 18.8%; 7 players 15.5% to 14.3%. Shared victories are split equally.
- Threatening win shares by player count: 2 players 47.2% to 36.8%; 3 players 25.7% to 22.9%; 4 players 31.2% to 22.4%; 5 players 12.5% to 8.3%; 6 players 17.4% to 12.5%; 7 players 21.4% to 22.6%. Shared victories are split equally.
- Lions win shares by player count: 2 players 62.5% to 61.1%; 3 players 35.4% to 29.9%; 4 players 39.6% to 33.9%; 5 players 33.1% to 16.7%; 6 players 25.0% to 25.0%; 7 players 25.0% to 17.3%. Shared victories are split equally.
- Bright Objective completion: 2 players 50.0% to 54.2%; 3 players 55.6% to 61.1%; 4 players 70.8% to 75.0%; 5 players 76.7% to 70.0%; 6 players 76.4% to 76.4%; 7 players 66.7% to 66.7%.
- Threatening Objective completion: 2 players 68.1% to 55.6%; 3 players 70.8% to 68.1%; 4 players 87.5% to 77.1%; 5 players 95.0% to 76.7%; 6 players 94.4% to 76.4%; 7 players 96.4% to 85.7%.
- Bright: new win share is above equal chance at player counts 3, 4, 6, below at 2, 5, and equal at 7. These observed gaps are playtest signals, not proof that the card itself is too strong or weak.
- Threatening: new win share is above equal chance at player counts 7, below at 2, 3, 4, 5, 6, and equal at none. These observed gaps are playtest signals, not proof that the card itself is too strong or weak.
- Lions: new win share is above equal chance at player counts 2, 4, 6, 7, below at 3, 5, and equal at none. These observed gaps are playtest signals, not proof that the card itself is too strong or weak.
- Animal Power dispersion is effectively unchanged overall despite the lower Lions results. Threatening is below equal chance at every count from two through six, particularly five players, and above equal chance at seven. Bright now sits close to equal chance at two players; its threshold was unchanged at four or more, so changes there reflect interactions and game-path differences.
- The Lions starting-Tech cap and rotation assignments are identical in both cohorts. Government Incentives and Frontier Pioneer remain capped; the selection table audits their actual frequencies. No other Animal or Objective was retuned for this experiment.

## Balance by player count

| Players | Dimension | Previous deviation | Revised deviation | Reduction | 95% interval for change |
| --- | --- | --- | --- | --- | --- |
| 2 | Objectives | 10.2% | 10.4% | -2.3% | -3.2 to 4.0 |
| 2 | Animals | 16.0% | 16.4% | -2.9% | -4.4 to 3.4 |
| 3 | Objectives | 19.8% | 18.1% | 8.8% | -6.9 to 7.3 |
| 3 | Animals | 16.0% | 18.8% | -17.4% | -3.8 to 9.5 |
| 4 | Objectives | 14.2% | 9.0% | 36.6% | -10.9 to 4.4 |
| 4 | Animals | 18.7% | 17.0% | 9.3% | -7.7 to 5.8 |
| 5 | Objectives | 26.9% | 21.5% | 19.8% | -14.6 to 7.9 |
| 5 | Animals | 22.5% | 19.4% | 13.4% | -14.2 to 11.5 |
| 6 | Objectives | 20.1% | 16.0% | 20.7% | -15.4 to 8.4 |
| 6 | Animals | 27.8% | 28.5% | -2.5% | -10.6 to 14.3 |
| 7 | Objectives | 20.1% | 20.1% | -0.0% | -11.6 to 14.8 |
| 7 | Animals | 20.1% | 20.8% | -3.4% | -11.8 to 15.2 |


## Objective win shares: previous → revised

| Objective | 2 players | 3 players | 4 players | 5 players | 6 players | 7 players |
| --- | --- | --- | --- | --- | --- | --- |
| Amicable | 43.1% → 43.1% | 48.6% → 47.2% | 23.4% → 25.0% | 33.9% → 30.0% | 18.8% → 20.1% | 18.5% → 21.4% |
| Bright | 44.4% → 48.6% | 31.2% → 37.5% | 27.6% → 29.7% | 21.7% → 15.8% | 21.5% → 18.8% | 15.5% → 14.3% |
| Cautious | 54.9% → 53.5% | 42.4% → 36.8% | 33.3% → 28.1% | 17.2% → 16.7% | 27.1% → 20.8% | 16.1% → 14.9% |
| Diverse | 50.0% → 52.8% | 27.8% → 31.9% | 27.1% → 30.2% | 21.7% → 20.8% | 17.4% → 18.8% | 10.7% → 13.1% |
| Economical | 59.7% → 59.0% | 23.6% → 26.4% | 25.0% → 24.0% | 26.7% → 23.3% | 13.2% → 11.8% | 16.1% → 15.5% |
| Fertile | 56.9% → 55.6% | 29.2% → 26.4% | 17.7% → 18.8% | 24.2% → 26.7% | 13.9% → 16.0% | 9.5% → 10.7% |
| Invasive | 44.4% → 45.8% | 43.1% → 46.5% | 27.1% → 25.5% | 21.7% → 21.7% | 18.1% → 20.8% | 15.5% → 10.1% |
| Primitive | 43.8% → 46.5% | 34.0% → 34.0% | 25.0% → 24.0% | 14.7% → 18.3% | 16.7% → 13.9% | 11.3% → 13.7% |
| Sprawling | 54.9% → 56.2% | 38.2% → 33.3% | 19.8% → 24.0% | 13.3% → 18.3% | 13.9% → 15.3% | 11.9% → 11.3% |
| Threatening | 47.2% → 36.8% | 25.7% → 22.9% | 31.2% → 22.4% | 12.5% → 8.3% | 17.4% → 12.5% | 21.4% → 22.6% |
| Ubiquitous | 46.5% → 47.9% | 27.8% → 34.0% | 22.4% → 25.0% | 22.5% → 23.3% | 12.5% → 16.7% | 11.9% → 9.5% |
| Wealthy | 54.2% → 54.2% | 28.5% → 22.9% | 20.3% → 23.4% | 10.0% → 16.7% | 9.7% → 14.6% | 13.1% → 14.3% |


## Animal win shares: previous → revised

| Animal | 2 players | 3 players | 4 players | 5 players | 6 players | 7 players |
| --- | --- | --- | --- | --- | --- | --- |
| Ants | 50.0% → 52.8% | 27.1% → 28.5% | 18.8% → 21.9% | 16.7% → 11.7% | 13.9% → 12.5% | 10.7% → 4.8% |
| Chameleons | 27.8% → 25.0% | 27.8% → 27.8% | 25.5% → 24.5% | 19.2% → 20.0% | 13.9% → 9.7% | 14.3% → 14.3% |
| Dolphins | 47.9% → 45.1% | 30.6% → 33.3% | 21.9% → 21.9% | 14.7% → 16.7% | 13.9% → 11.8% | 13.7% → 14.3% |
| Elephants | 44.4% → 43.8% | 30.6% → 29.2% | 20.3% → 18.2% | 15.0% → 21.7% | 6.9% → 8.3% | 11.9% → 11.3% |
| Hares | 41.0% → 43.8% | 45.1% → 44.4% | 22.4% → 25.0% | 24.7% → 23.3% | 12.5% → 12.5% | 10.7% → 13.1% |
| Lions | 62.5% → 61.1% | 35.4% → 29.9% | 39.6% → 33.9% | 33.1% → 16.7% | 25.0% → 25.0% | 25.0% → 17.3% |
| Minks | 50.7% → 53.5% | 22.2% → 14.6% | 19.3% → 18.2% | 21.7% → 26.7% | 21.5% → 19.4% | 14.9% → 14.9% |
| Newts | 43.1% → 43.1% | 34.0% → 32.6% | 20.3% → 20.3% | 13.3% → 20.0% | 11.1% → 16.7% | 13.7% → 13.7% |
| Pangolins | 63.9% → 63.9% | 31.2% → 36.1% | 29.2% → 31.2% | 20.8% → 24.2% | 22.2% → 16.7% | 8.9% → 11.9% |
| Rats | 59.7% → 54.9% | 38.2% → 46.5% | 33.9% → 33.9% | 21.7% → 25.8% | 20.8% → 28.5% | 13.1% → 20.2% |
| Storks | 61.1% → 58.3% | 31.9% → 34.0% | 25.0% → 24.5% | 14.2% → 11.7% | 16.7% → 20.1% | 19.0% → 22.6% |
| Tortoises | 47.9% → 54.9% | 45.8% → 43.1% | 24.0% → 26.6% | 25.0% → 21.7% | 21.5% → 18.8% | 15.5% → 13.1% |


## Objective completion: previous → revised

| Objective | 2 players | 3 players | 4 players | 5 players | 6 players | 7 players |
| --- | --- | --- | --- | --- | --- | --- |
| Amicable | 48.6% → 50.0% | 79.2% → 79.2% | 62.5% → 61.5% | 65.0% → 65.0% | 59.7% → 65.3% | 67.9% → 70.2% |
| Bright | 50.0% → 54.2% | 55.6% → 61.1% | 70.8% → 75.0% | 76.7% → 70.0% | 76.4% → 76.4% | 66.7% → 66.7% |
| Cautious | 76.4% → 76.4% | 72.2% → 70.8% | 82.3% → 80.2% | 73.3% → 73.3% | 79.2% → 77.8% | 75.0% → 79.8% |
| Diverse | 61.1% → 62.5% | 73.6% → 73.6% | 59.4% → 57.3% | 73.3% → 68.3% | 63.9% → 65.3% | 51.2% → 57.1% |
| Economical | 70.8% → 72.2% | 50.0% → 50.0% | 65.6% → 69.8% | 65.0% → 71.7% | 50.0% → 58.3% | 63.1% → 64.3% |
| Fertile | 54.2% → 51.4% | 52.8% → 52.8% | 41.7% → 42.7% | 50.0% → 48.3% | 44.4% → 43.1% | 32.1% → 35.7% |
| Invasive | 41.7% → 43.1% | 81.9% → 80.6% | 69.8% → 69.8% | 73.3% → 63.3% | 77.8% → 75.0% | 78.6% → 73.8% |
| Primitive | 54.2% → 52.8% | 58.3% → 58.3% | 57.3% → 58.3% | 68.3% → 68.3% | 54.2% → 58.3% | 56.0% → 58.3% |
| Sprawling | 73.6% → 72.2% | 84.7% → 79.2% | 77.1% → 79.2% | 81.7% → 80.0% | 83.3% → 83.3% | 77.4% → 82.1% |
| Threatening | 68.1% → 55.6% | 70.8% → 68.1% | 87.5% → 77.1% | 95.0% → 76.7% | 94.4% → 76.4% | 96.4% → 85.7% |
| Ubiquitous | 65.3% → 63.9% | 77.8% → 80.6% | 88.5% → 89.6% | 90.0% → 88.3% | 90.3% → 80.6% | 91.7% → 91.7% |
| Wealthy | 86.1% → 87.5% | 69.4% → 72.2% | 74.0% → 78.1% | 75.0% → 78.3% | 75.0% → 69.4% | 77.4% → 77.4% |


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

- Only Bright, Threatening and Lions marker costs change relative to expansion.6. Existing Ultron decision logic, Lions diversity cap and every predeclared rotation are retained. This measures the three changes together, not the causal effect of each card in isolation.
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
| 2 | previous | banking | 25 | 68.0% | 26.36 |
| 2 | previous | government-incentives | 24 | 54.2% | 25.33 |
| 2 | previous | frontier-pioneer | 23 | 65.2% | 25.30 |
| 2 | revised | banking | 25 | 60.0% | 25.60 |
| 2 | revised | government-incentives | 24 | 62.5% | 24.96 |
| 2 | revised | frontier-pioneer | 23 | 60.9% | 24.91 |
| 3 | previous | banking | 25 | 28.0% | 28.16 |
| 3 | previous | government-incentives | 24 | 35.4% | 28.17 |
| 3 | previous | frontier-pioneer | 23 | 43.5% | 28.35 |
| 3 | revised | banking | 25 | 24.0% | 27.48 |
| 3 | revised | government-incentives | 24 | 35.4% | 27.88 |
| 3 | revised | frontier-pioneer | 23 | 30.4% | 28.04 |
| 4 | previous | banking | 33 | 34.8% | 27.85 |
| 4 | previous | government-incentives | 32 | 40.6% | 28.47 |
| 4 | previous | frontier-pioneer | 31 | 43.5% | 28.00 |
| 4 | revised | banking | 33 | 30.3% | 27.39 |
| 4 | revised | government-incentives | 32 | 42.2% | 28.28 |
| 4 | revised | frontier-pioneer | 31 | 29.0% | 26.94 |
| 5 | previous | banking | 21 | 26.2% | 27.19 |
| 5 | previous | government-incentives | 20 | 45.0% | 28.35 |
| 5 | previous | frontier-pioneer | 19 | 28.1% | 28.05 |
| 5 | revised | banking | 21 | 9.5% | 26.43 |
| 5 | revised | government-incentives | 20 | 35.0% | 28.75 |
| 5 | revised | frontier-pioneer | 19 | 5.3% | 26.42 |
| 6 | previous | banking | 25 | 12.0% | 28.20 |
| 6 | previous | government-incentives | 24 | 37.5% | 29.25 |
| 6 | previous | frontier-pioneer | 23 | 26.1% | 27.83 |
| 6 | revised | banking | 25 | 20.0% | 28.24 |
| 6 | revised | government-incentives | 24 | 31.2% | 28.71 |
| 6 | revised | frontier-pioneer | 23 | 23.9% | 28.17 |
| 7 | previous | banking | 29 | 24.1% | 27.17 |
| 7 | previous | government-incentives | 28 | 30.4% | 28.75 |
| 7 | previous | frontier-pioneer | 27 | 20.4% | 27.89 |
| 7 | revised | banking | 29 | 13.8% | 26.93 |
| 7 | revised | government-incentives | 28 | 17.9% | 28.11 |
| 7 | revised | frontier-pioneer | 27 | 20.4% | 27.74 |

Starting-Tech subsets have only about 19–33 appearances per player count and retain their assigned Objectives and matchups; these are descriptive subgroups, not independent random Tech-choice experiments.
