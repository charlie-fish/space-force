# All completed Tribe studies: balance and card rankings

Lower deviation means closer to equal win shares. Objectives and Animals are compared separately; Combined is their equal-weight mean. Tribes measures all 144 combinations and is noisier because each cell has only 5–8 appearances.

The current build has the lowest observed combined Objective/Animal dispersion of all 5 completed cohorts.

Combined dispersion changed from 19.11% in the previous tested cohort to 17.02%. The paired uncertainty interval in comparison.md is needed before treating that observed change as reliable.

For all 144 Tribe combinations, the best observed build is 3.0.0-expansion.8; current dispersion is 55.79%. The individual-combination measure is secondary and noisy because of the small per-cell samples.

Fertile alone has current relative absolute deviation 12.27%, compared with the previous best 15.16% in 3.0.0-expansion.5. Balance compares absolute gaps at each count, so opposite signed gaps cannot cancel.

Fertile completion across all 456 appearances changed from 88.2% to 60.5%. The player-count table below shows how that differs across board sizes.

| Build | Fertile requirement | Objectives | Animals | Combined | Tribes | Fertile alone |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 3.0.0-expansion.5 | 3 in each of 4 systems | 17.34% | 26.29% | 21.82% | 58.26% | 15.16% |
| 3.0.0-expansion.6 | 3 in each of 4 systems | 18.56% | 20.18% | 19.37% | 58.01% | 21.06% |
| 3.0.0-expansion.7 | 3 in each of 4 systems | 15.86% | 20.16% | 18.01% | 57.93% | 19.91% |
| 3.0.0-expansion.8 | 3 in each of 3 systems | 18.21% | 20.00% | 19.11% | 55.63% | 38.43% |
| 3.0.0-expansion.10 | 4 in each of 3 systems | 14.62% | 19.43% | 17.02% | 55.79% | 12.27% |

Best observed build by measure: objectives_deviation_pct: 3.0.0-expansion.10; animals_deviation_pct: 3.0.0-expansion.10; combined_deviation_pct: 3.0.0-expansion.10; tribes_deviation_pct: 3.0.0-expansion.8; fertile_deviation_pct: 3.0.0-expansion.10.

The paired bootstrap intervals for the current-vs-expansion.8 change are in comparison.md. Historical minimum values and rankings do not establish optimal human balance.

## Fertile win share / Objective completion by player count

| Build | 2 players | 3 players | 4 players | 5 players | 6 players | 7 players |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 3.0.0-expansion.5 | 56.9% / 52.8% | 43.8% / 63.9% | 22.9% / 47.9% | 23.3% / 50.0% | 15.3% / 55.6% | 16.1% / 41.7% |
| 3.0.0-expansion.6 | 56.9% / 54.2% | 29.2% / 52.8% | 17.7% / 41.7% | 24.2% / 50.0% | 13.9% / 44.4% | 9.5% / 32.1% |
| 3.0.0-expansion.7 | 55.6% / 51.4% | 26.4% / 52.8% | 18.8% / 42.7% | 26.7% / 48.3% | 16.0% / 43.1% | 10.7% / 35.7% |
| 3.0.0-expansion.8 | 69.4% / 88.9% | 38.9% / 91.7% | 33.3% / 88.5% | 29.2% / 88.3% | 26.4% / 87.5% | 19.6% / 84.5% |
| 3.0.0-expansion.10 | 59.7% / 68.1% | 31.9% / 72.2% | 26.0% / 57.3% | 20.8% / 61.7% | 22.2% / 52.8% | 15.5% / 53.6% |

## Objectives ranked against expectation

+50% means 1.5 times the expected win share; −50% means half. Equal exact scores share a rank.

| Rank | Card | Above/below expected |
| ---: | --- | ---: |
| 1 | Amicable | +22.80% |
| 2 | Fertile | +10.88% |
| 3 | Invasive | +10.42% |
| 4 | Bright | +7.41% |
| 5 | Threatening | +4.28% |
| 6 | Cautious | +1.74% |
| 7 | Diverse | -1.50% |
| 8 | Economical | -5.32% |
| 9 | Ubiquitous | -9.84% |
| 10 | Primitive | -13.54% |
| 11 | Sprawling | -13.66% |
| 11 | Wealthy | -13.66% |

## Animals ranked against expectation

+50% means 1.5 times the expected win share; −50% means half. Equal exact scores share a rank.

| Rank | Card | Above/below expected |
| ---: | --- | ---: |
| 1 | Rats | +25.23% |
| 2 | Hares | +16.20% |
| 3 | Lions | +15.86% |
| 4 | Pangolins | +13.43% |
| 5 | Storks | +2.20% |
| 6 | Ants | +1.97% |
| 7 | Newts | -2.55% |
| 8 | Minks | -6.60% |
| 9 | Tortoises | -6.83% |
| 10 | Dolphins | -9.03% |
| 11 | Chameleons | -23.96% |
| 12 | Elephants | -25.93% |

## Limits and reproduction

- One Ultron policy, controlled deals and 5–8 appearances per Tribe/count cell; observed rankings are preliminary.
- Earlier cohorts changed other cards and Lions choices; only the current-vs-expansion.8 comparison changes Fertile alone with threshold-aware existing heuristics.
- Expansion.9 had no full balance study and is not presented as another tested cohort.
- Same controlled schedule across cohorts, not independent random repetitions. Combined and 144-Tribe criteria were declared before this study ran.
- Raw win rate counts sole or joint victory; balance and rankings use fractional win share so equal chance is 1/player-count.

Reproduce with `python scripts/card-balance-history.py catalog/expansion/cards-5`. Exact winner fractions, historical Fertile success counts and all card sample sizes are checked against the original final boards. No scheduled result is removed or rescored under a newer rule. Source corpus hashes appear in history-comparison.json.
