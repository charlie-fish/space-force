# Fertile: all comparable expansion balance studies

Two distinct requirements were tested in the full 1,440-game Tribe studies: at least three Settlements in each of four different systems (expansion.5–.7), then at least three in each of three systems (expansion.8). Expansion.9 restores four systems; it has not had a new balance study.

Each cell is **win rate / Objective completion rate**. Win rate counts sole or joint victory as a win; completion includes all Fertile players, including those who lost. This differs slightly from the fractional win share used for expectation-based rankings and the previous balance comparison, which splits ties equally. Both measures and exact counts appear in the CSV.

| Build | Systems required | 2 players | 3 players | 4 players | 5 players | 6 players | 7 players |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 3.0.0-expansion.5 | 4 | 56.9% / 52.8% | 44.4% / 63.9% | 22.9% / 47.9% | 23.3% / 50.0% | 15.3% / 55.6% | 16.7% / 41.7% |
| 3.0.0-expansion.6 | 4 | 56.9% / 54.2% | 29.2% / 52.8% | 17.7% / 41.7% | 25.0% / 50.0% | 13.9% / 44.4% | 9.5% / 32.1% |
| 3.0.0-expansion.7 | 4 | 55.6% / 51.4% | 26.4% / 52.8% | 19.8% / 42.7% | 26.7% / 48.3% | 16.7% / 43.1% | 10.7% / 35.7% |
| 3.0.0-expansion.8 | 3 | 69.4% / 88.9% | 38.9% / 91.7% | 34.4% / 88.5% | 30.0% / 88.3% | 26.4% / 87.5% | 20.2% / 84.5% |

Each cohort has 456 Fertile appearances: 72, 72, 96, 60, 72 and 84 at two through seven players. These are the same controlled schedules with one Ultron policy; different cards and Lions starting-Tech selections changed between cohorts. They should not be pooled as independent repetitions or interpreted as isolating Fertile’s causal effect.

The raw win rate can exceed the equal-chance reference slightly when games have joint winners. The separate 144-Tribe ranking uses fractional win shares against 1/player-count, giving each count equal weight. There are only 5–8 appearances per individual Tribe/count cell.

Reproduce with `python scripts/fertile-history.py`. All success counts were recomputed directly from the archived final boards using their historical system requirement and checked against the stored results. No game was rescored under the restored rule or rerun. Source corpus hashes are in fertile-history.json.
