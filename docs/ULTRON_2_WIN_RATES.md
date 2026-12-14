# Ultron v Ultron: all 144 Tribes by player count

Final cohort: **1,440 completed games and 5,472 player results**, using the same Ultron-2 policy. These synthetic offline expansion games use normal random homes, random Techs and full random Events; half use normal turns and half simultaneous turns. Normal game lengths apply, including Ragnarök shortening a game when it has cards left to draw.

Win rate counts sole and shared victories after the normal score/Credits tie-break. The detailed CSV also reports win share, which splits a shared victory equally. An equal win-share reference is 50%, 33.3%, 25%, 20%, 16.7% and 14.3% for 2–7 players respectively. Binary win rates can be slightly higher because shared victories count for each winner.

**These are preliminary estimates:** each combination appears only 5–8 times at each count. Zero or 100% cells are expected in small samples; they do not establish impossibility or dominance. Objective/Animal summaries pool twelve combinations and provide better initial signals. This measures how this Ultron uses the powers, rather than optimal human play.

| Players | Games | Appearances per Tribe | Appearances per Objective / Animal |
| --- | ---: | ---: | ---: |
| 2 | 432 | 6 | 72 |
| 3 | 288 | 6 | 72 |
| 4 | 288 | 8 | 96 |
| 5 | 144 | 5 | 60 |
| 6 | 144 | 6 | 72 |
| 7 | 144 | 7 | 84 |

[Download the 144-row CSV](../catalog/expansion/ultron-2/all-144-tribes.csv) · [Detailed rates, uncertainty and denominators](../catalog/expansion/ultron-2/tribe-win-rates.csv) · [Six-page PDF](../catalog/expansion/ultron-2/balance-heatmaps.pdf) · [Methods and reproduction](ULTRON_2_STUDY.md)

## Findings to investigate

- **Lions and Rats were above the equal-share reference at every player count.** Lions won 65.3% at two players, 35.0% at five, 34.7% at six and 32.1% at seven. All 456 Lions selected **Government Incentives** as their exclusive starting Tech. This is evidence about that pairing; alternative Lions starting Techs need their own comparison. Its reusable free MOVE before SETTLE is a useful strategy-guide example.
- **Storks were below the reference at every count:** 36.1%, 19.4%, 10.4%, 6.7%, 4.2% and 7.1%. Ultron always dispersed their initial Ships: 379 starts used 1+1+1 and 77 used 2+1. Test a concentrated starting fleet and other Stork plans before concluding that the power needs a buff.
- **Three-player Sprawling stands out:** 15.3% wins against a 33.3% equal-share reference, with the Objective completed in 58.3% of its 72 appearances. Its ten-Ship threshold merits comparison with the seven-Ship two-player threshold. At seven players the same ten-Ship condition was completed in 89.3% of appearances.
- **Invasive changes sharply with player count:** 41.7% wins and 36.1% completion at two players, versus 52.8% wins and 83.3% completion at three. Two players must place both Settlements on one opponent home planet; three players can spread them across two scoring planets. This is a rule-based hypothesis for further testing, not a causal conclusion from these games.
- **Cautious won below the equal-share reference at every count.** Retaining Reserve rockets competes with developing the board, and Reserve does not break scoring ties as Credits do. Consider that cost alongside its strong interaction with Rats’ extra ten rockets.
- **Objective completion alone does not predict winning.** For example, seven-player Threatening completed in 86.9% of appearances but won 13.1%; Fertile completed in 41.7% but won 16.7%. The ordinary points earned or forgone while pursuing a criterion also matter.

These are candidates for repeated and human playtests. No rules or power strengths have been changed. Full final boards and commands are retained, with mode-specific CSVs to examine normal versus simultaneous play.

## Animal Power win rates

| animal | 2 players | 3 players | 4 players | 5 players | 6 players | 7 players |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Ants | 50.0% | 26.4% | 18.8% | 28.3% | 20.8% | 10.7% |
| Chameleons | 31.9% | 26.4% | 25.0% | 18.3% | 12.5% | 11.9% |
| Dolphins | 61.1% | 40.3% | 29.2% | 18.3% | 16.7% | 19.0% |
| Elephants | 48.6% | 29.2% | 22.9% | 15.0% | 12.5% | 14.3% |
| Hares | 47.2% | 41.7% | 26.0% | 21.7% | 13.9% | 13.1% |
| Lions | 65.3% | 41.7% | 34.4% | 35.0% | 34.7% | 32.1% |
| Minks | 51.4% | 18.1% | 22.9% | 25.0% | 11.1% | 14.3% |
| Newts | 43.1% | 31.9% | 21.9% | 8.3% | 15.3% | 13.1% |
| Pangolins | 56.9% | 37.5% | 33.3% | 16.7% | 23.6% | 15.5% |
| Rats | 63.9% | 48.6% | 35.4% | 30.0% | 20.8% | 19.0% |
| Storks | 36.1% | 19.4% | 10.4% | 6.7% | 4.2% | 7.1% |
| Tortoises | 47.2% | 47.2% | 31.3% | 16.7% | 16.7% | 10.7% |

## Objective win rates

| objective | 2 players | 3 players | 4 players | 5 players | 6 players | 7 players |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Amicable | 47.2% | 37.5% | 31.3% | 20.0% | 16.7% | 19.0% |
| Bright | 45.8% | 30.6% | 25.0% | 26.7% | 22.2% | 11.9% |
| Cautious | 44.4% | 30.6% | 19.8% | 18.3% | 11.1% | 11.9% |
| Diverse | 47.2% | 30.6% | 27.1% | 26.7% | 16.7% | 16.7% |
| Economical | 50.0% | 29.2% | 29.2% | 10.0% | 20.8% | 21.4% |
| Fertile | 56.9% | 44.4% | 22.9% | 23.3% | 15.3% | 16.7% |
| Invasive | 41.7% | 52.8% | 21.9% | 20.0% | 19.4% | 22.6% |
| Primitive | 56.9% | 38.9% | 24.0% | 20.0% | 18.1% | 10.7% |
| Sprawling | 61.1% | 15.3% | 27.1% | 15.0% | 12.5% | 13.1% |
| Threatening | 59.7% | 26.4% | 32.3% | 26.7% | 12.5% | 13.1% |
| Ubiquitous | 48.6% | 34.7% | 22.9% | 13.3% | 18.1% | 8.3% |
| Wealthy | 43.1% | 37.5% | 28.1% | 20.0% | 19.4% | 15.5% |

## Objective completion rates

| objective | 2 players | 3 players | 4 players | 5 players | 6 players | 7 players |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Amicable | 48.6% | 79.2% | 57.3% | 46.7% | 61.1% | 58.3% |
| Bright | 55.6% | 51.4% | 64.6% | 65.0% | 70.8% | 63.1% |
| Cautious | 65.3% | 65.3% | 70.8% | 75.0% | 70.8% | 69.0% |
| Diverse | 58.3% | 68.1% | 61.5% | 66.7% | 63.9% | 50.0% |
| Economical | 68.1% | 55.6% | 69.8% | 60.0% | 59.7% | 64.3% |
| Fertile | 52.8% | 63.9% | 47.9% | 50.0% | 55.6% | 41.7% |
| Invasive | 36.1% | 83.3% | 70.8% | 68.3% | 81.9% | 72.6% |
| Primitive | 62.5% | 65.3% | 60.4% | 66.7% | 62.5% | 65.5% |
| Sprawling | 65.3% | 58.3% | 80.2% | 81.7% | 80.6% | 89.3% |
| Threatening | 86.1% | 79.2% | 91.7% | 91.7% | 87.5% | 86.9% |
| Ubiquitous | 69.4% | 81.9% | 82.3% | 88.3% | 87.5% | 83.3% |
| Wealthy | 73.6% | 87.5% | 80.2% | 83.3% | 84.7% | 85.7% |

## All 144 Tribes

Each cell is the percentage of appearances that ended in a sole or shared victory. Sample sizes per cell, in player-count order: **6, 6, 8, 5, 6, 7**.

| tribe | 2 players | 3 players | 4 players | 5 players | 6 players | 7 players |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Amicable Ants | 66.7% | 33.3% | 12.5% | 60.0% | 33.3% | 28.6% |
| Amicable Chameleons | 16.7% | 66.7% | 25.0% | 0.0% | 0.0% | 14.3% |
| Amicable Dolphins | 83.3% | 16.7% | 12.5% | 0.0% | 16.7% | 0.0% |
| Amicable Elephants | 33.3% | 33.3% | 37.5% | 0.0% | 0.0% | 14.3% |
| Amicable Hares | 50.0% | 66.7% | 0.0% | 40.0% | 0.0% | 14.3% |
| Amicable Lions | 66.7% | 33.3% | 37.5% | 60.0% | 66.7% | 57.1% |
| Amicable Minks | 50.0% | 33.3% | 50.0% | 20.0% | 0.0% | 0.0% |
| Amicable Newts | 33.3% | 33.3% | 62.5% | 0.0% | 33.3% | 28.6% |
| Amicable Pangolins | 66.7% | 50.0% | 50.0% | 20.0% | 0.0% | 28.6% |
| Amicable Rats | 50.0% | 33.3% | 12.5% | 20.0% | 16.7% | 14.3% |
| Amicable Storks | 16.7% | 0.0% | 12.5% | 0.0% | 16.7% | 0.0% |
| Amicable Tortoises | 33.3% | 50.0% | 62.5% | 20.0% | 16.7% | 28.6% |
| Bright Ants | 66.7% | 33.3% | 25.0% | 40.0% | 0.0% | 14.3% |
| Bright Chameleons | 0.0% | 0.0% | 25.0% | 0.0% | 50.0% | 0.0% |
| Bright Dolphins | 33.3% | 66.7% | 25.0% | 20.0% | 33.3% | 28.6% |
| Bright Elephants | 50.0% | 83.3% | 12.5% | 60.0% | 0.0% | 0.0% |
| Bright Hares | 50.0% | 50.0% | 25.0% | 40.0% | 33.3% | 28.6% |
| Bright Lions | 50.0% | 16.7% | 37.5% | 20.0% | 16.7% | 28.6% |
| Bright Minks | 83.3% | 16.7% | 12.5% | 20.0% | 16.7% | 14.3% |
| Bright Newts | 16.7% | 16.7% | 37.5% | 20.0% | 0.0% | 14.3% |
| Bright Pangolins | 50.0% | 33.3% | 25.0% | 0.0% | 50.0% | 0.0% |
| Bright Rats | 50.0% | 16.7% | 37.5% | 40.0% | 33.3% | 0.0% |
| Bright Storks | 33.3% | 16.7% | 0.0% | 20.0% | 0.0% | 0.0% |
| Bright Tortoises | 66.7% | 16.7% | 37.5% | 40.0% | 33.3% | 14.3% |
| Cautious Ants | 33.3% | 16.7% | 25.0% | 40.0% | 33.3% | 0.0% |
| Cautious Chameleons | 50.0% | 16.7% | 25.0% | 0.0% | 0.0% | 0.0% |
| Cautious Dolphins | 83.3% | 16.7% | 25.0% | 20.0% | 0.0% | 28.6% |
| Cautious Elephants | 33.3% | 16.7% | 25.0% | 20.0% | 0.0% | 0.0% |
| Cautious Hares | 16.7% | 50.0% | 25.0% | 20.0% | 16.7% | 0.0% |
| Cautious Lions | 66.7% | 50.0% | 0.0% | 40.0% | 16.7% | 57.1% |
| Cautious Minks | 50.0% | 16.7% | 25.0% | 20.0% | 16.7% | 0.0% |
| Cautious Newts | 16.7% | 16.7% | 0.0% | 20.0% | 0.0% | 0.0% |
| Cautious Pangolins | 33.3% | 16.7% | 0.0% | 20.0% | 16.7% | 14.3% |
| Cautious Rats | 66.7% | 66.7% | 50.0% | 20.0% | 16.7% | 14.3% |
| Cautious Storks | 33.3% | 16.7% | 12.5% | 0.0% | 0.0% | 14.3% |
| Cautious Tortoises | 50.0% | 66.7% | 25.0% | 0.0% | 16.7% | 14.3% |
| Diverse Ants | 50.0% | 16.7% | 0.0% | 20.0% | 0.0% | 0.0% |
| Diverse Chameleons | 50.0% | 33.3% | 12.5% | 40.0% | 16.7% | 14.3% |
| Diverse Dolphins | 33.3% | 33.3% | 12.5% | 20.0% | 16.7% | 28.6% |
| Diverse Elephants | 83.3% | 33.3% | 25.0% | 0.0% | 16.7% | 14.3% |
| Diverse Hares | 33.3% | 33.3% | 75.0% | 20.0% | 0.0% | 14.3% |
| Diverse Lions | 66.7% | 33.3% | 62.5% | 80.0% | 50.0% | 42.9% |
| Diverse Minks | 33.3% | 16.7% | 25.0% | 0.0% | 16.7% | 0.0% |
| Diverse Newts | 33.3% | 16.7% | 12.5% | 20.0% | 0.0% | 28.6% |
| Diverse Pangolins | 83.3% | 50.0% | 37.5% | 40.0% | 33.3% | 28.6% |
| Diverse Rats | 16.7% | 33.3% | 37.5% | 60.0% | 16.7% | 14.3% |
| Diverse Storks | 33.3% | 16.7% | 0.0% | 20.0% | 16.7% | 14.3% |
| Diverse Tortoises | 50.0% | 50.0% | 25.0% | 0.0% | 16.7% | 0.0% |
| Economical Ants | 50.0% | 16.7% | 12.5% | 0.0% | 0.0% | 14.3% |
| Economical Chameleons | 33.3% | 16.7% | 25.0% | 40.0% | 0.0% | 28.6% |
| Economical Dolphins | 0.0% | 83.3% | 50.0% | 0.0% | 16.7% | 42.9% |
| Economical Elephants | 66.7% | 16.7% | 25.0% | 0.0% | 66.7% | 14.3% |
| Economical Hares | 50.0% | 16.7% | 37.5% | 0.0% | 16.7% | 14.3% |
| Economical Lions | 66.7% | 50.0% | 50.0% | 40.0% | 50.0% | 28.6% |
| Economical Minks | 83.3% | 16.7% | 37.5% | 20.0% | 0.0% | 28.6% |
| Economical Newts | 50.0% | 33.3% | 25.0% | 0.0% | 33.3% | 14.3% |
| Economical Pangolins | 83.3% | 16.7% | 37.5% | 0.0% | 33.3% | 42.9% |
| Economical Rats | 66.7% | 33.3% | 25.0% | 20.0% | 16.7% | 28.6% |
| Economical Storks | 0.0% | 16.7% | 0.0% | 0.0% | 0.0% | 0.0% |
| Economical Tortoises | 50.0% | 33.3% | 25.0% | 0.0% | 16.7% | 0.0% |
| Fertile Ants | 0.0% | 33.3% | 25.0% | 20.0% | 33.3% | 14.3% |
| Fertile Chameleons | 33.3% | 33.3% | 12.5% | 0.0% | 0.0% | 14.3% |
| Fertile Dolphins | 83.3% | 33.3% | 37.5% | 40.0% | 16.7% | 28.6% |
| Fertile Elephants | 16.7% | 50.0% | 12.5% | 20.0% | 16.7% | 28.6% |
| Fertile Hares | 83.3% | 83.3% | 12.5% | 40.0% | 33.3% | 0.0% |
| Fertile Lions | 83.3% | 33.3% | 37.5% | 40.0% | 50.0% | 14.3% |
| Fertile Minks | 33.3% | 16.7% | 12.5% | 40.0% | 0.0% | 42.9% |
| Fertile Newts | 50.0% | 50.0% | 12.5% | 0.0% | 0.0% | 0.0% |
| Fertile Pangolins | 100.0% | 50.0% | 37.5% | 0.0% | 33.3% | 0.0% |
| Fertile Rats | 100.0% | 66.7% | 50.0% | 20.0% | 0.0% | 42.9% |
| Fertile Storks | 66.7% | 16.7% | 0.0% | 0.0% | 0.0% | 0.0% |
| Fertile Tortoises | 33.3% | 66.7% | 25.0% | 60.0% | 0.0% | 14.3% |
| Invasive Ants | 66.7% | 50.0% | 25.0% | 40.0% | 16.7% | 14.3% |
| Invasive Chameleons | 16.7% | 50.0% | 25.0% | 20.0% | 16.7% | 28.6% |
| Invasive Dolphins | 33.3% | 33.3% | 37.5% | 20.0% | 16.7% | 14.3% |
| Invasive Elephants | 33.3% | 33.3% | 12.5% | 0.0% | 16.7% | 57.1% |
| Invasive Hares | 50.0% | 66.7% | 12.5% | 40.0% | 50.0% | 42.9% |
| Invasive Lions | 83.3% | 83.3% | 12.5% | 0.0% | 16.7% | 57.1% |
| Invasive Minks | 50.0% | 33.3% | 0.0% | 40.0% | 16.7% | 0.0% |
| Invasive Newts | 50.0% | 66.7% | 25.0% | 20.0% | 16.7% | 42.9% |
| Invasive Pangolins | 16.7% | 66.7% | 62.5% | 20.0% | 16.7% | 0.0% |
| Invasive Rats | 66.7% | 66.7% | 25.0% | 40.0% | 33.3% | 0.0% |
| Invasive Storks | 0.0% | 33.3% | 12.5% | 0.0% | 0.0% | 14.3% |
| Invasive Tortoises | 33.3% | 50.0% | 12.5% | 0.0% | 16.7% | 0.0% |
| Primitive Ants | 66.7% | 16.7% | 25.0% | 20.0% | 33.3% | 14.3% |
| Primitive Chameleons | 33.3% | 33.3% | 12.5% | 20.0% | 16.7% | 14.3% |
| Primitive Dolphins | 83.3% | 50.0% | 37.5% | 20.0% | 16.7% | 14.3% |
| Primitive Elephants | 66.7% | 33.3% | 37.5% | 20.0% | 0.0% | 0.0% |
| Primitive Hares | 50.0% | 66.7% | 25.0% | 20.0% | 0.0% | 14.3% |
| Primitive Lions | 66.7% | 50.0% | 25.0% | 40.0% | 50.0% | 28.6% |
| Primitive Minks | 33.3% | 50.0% | 12.5% | 20.0% | 0.0% | 0.0% |
| Primitive Newts | 33.3% | 33.3% | 12.5% | 0.0% | 50.0% | 0.0% |
| Primitive Pangolins | 66.7% | 16.7% | 50.0% | 40.0% | 16.7% | 14.3% |
| Primitive Rats | 83.3% | 16.7% | 37.5% | 20.0% | 33.3% | 28.6% |
| Primitive Storks | 66.7% | 50.0% | 0.0% | 0.0% | 0.0% | 0.0% |
| Primitive Tortoises | 33.3% | 50.0% | 12.5% | 20.0% | 0.0% | 0.0% |
| Sprawling Ants | 50.0% | 0.0% | 12.5% | 20.0% | 16.7% | 14.3% |
| Sprawling Chameleons | 33.3% | 0.0% | 37.5% | 20.0% | 0.0% | 0.0% |
| Sprawling Dolphins | 83.3% | 0.0% | 12.5% | 20.0% | 50.0% | 14.3% |
| Sprawling Elephants | 66.7% | 16.7% | 25.0% | 20.0% | 16.7% | 28.6% |
| Sprawling Hares | 50.0% | 16.7% | 37.5% | 40.0% | 0.0% | 0.0% |
| Sprawling Lions | 66.7% | 50.0% | 12.5% | 40.0% | 0.0% | 0.0% |
| Sprawling Minks | 33.3% | 0.0% | 12.5% | 0.0% | 16.7% | 28.6% |
| Sprawling Newts | 83.3% | 33.3% | 37.5% | 0.0% | 16.7% | 0.0% |
| Sprawling Pangolins | 66.7% | 16.7% | 12.5% | 0.0% | 33.3% | 14.3% |
| Sprawling Rats | 83.3% | 33.3% | 37.5% | 20.0% | 0.0% | 28.6% |
| Sprawling Storks | 50.0% | 0.0% | 37.5% | 0.0% | 0.0% | 14.3% |
| Sprawling Tortoises | 66.7% | 16.7% | 50.0% | 0.0% | 0.0% | 14.3% |
| Threatening Ants | 33.3% | 16.7% | 37.5% | 60.0% | 16.7% | 0.0% |
| Threatening Chameleons | 66.7% | 0.0% | 37.5% | 20.0% | 16.7% | 14.3% |
| Threatening Dolphins | 83.3% | 50.0% | 50.0% | 0.0% | 0.0% | 14.3% |
| Threatening Elephants | 83.3% | 0.0% | 12.5% | 20.0% | 16.7% | 14.3% |
| Threatening Hares | 50.0% | 0.0% | 12.5% | 0.0% | 16.7% | 14.3% |
| Threatening Lions | 50.0% | 50.0% | 50.0% | 40.0% | 0.0% | 28.6% |
| Threatening Minks | 50.0% | 0.0% | 62.5% | 20.0% | 16.7% | 28.6% |
| Threatening Newts | 83.3% | 33.3% | 12.5% | 0.0% | 0.0% | 0.0% |
| Threatening Pangolins | 33.3% | 50.0% | 37.5% | 60.0% | 0.0% | 0.0% |
| Threatening Rats | 83.3% | 66.7% | 37.5% | 40.0% | 16.7% | 14.3% |
| Threatening Storks | 50.0% | 0.0% | 25.0% | 20.0% | 16.7% | 14.3% |
| Threatening Tortoises | 50.0% | 50.0% | 12.5% | 40.0% | 33.3% | 14.3% |
| Ubiquitous Ants | 66.7% | 50.0% | 12.5% | 0.0% | 16.7% | 14.3% |
| Ubiquitous Chameleons | 33.3% | 33.3% | 25.0% | 40.0% | 0.0% | 0.0% |
| Ubiquitous Dolphins | 66.7% | 50.0% | 37.5% | 40.0% | 16.7% | 0.0% |
| Ubiquitous Elephants | 33.3% | 16.7% | 25.0% | 20.0% | 0.0% | 0.0% |
| Ubiquitous Hares | 50.0% | 16.7% | 25.0% | 0.0% | 0.0% | 0.0% |
| Ubiquitous Lions | 66.7% | 33.3% | 37.5% | 0.0% | 66.7% | 14.3% |
| Ubiquitous Minks | 50.0% | 0.0% | 0.0% | 40.0% | 33.3% | 14.3% |
| Ubiquitous Newts | 33.3% | 33.3% | 12.5% | 20.0% | 16.7% | 0.0% |
| Ubiquitous Pangolins | 16.7% | 33.3% | 37.5% | 0.0% | 50.0% | 28.6% |
| Ubiquitous Rats | 50.0% | 83.3% | 25.0% | 0.0% | 16.7% | 14.3% |
| Ubiquitous Storks | 50.0% | 16.7% | 0.0% | 0.0% | 0.0% | 0.0% |
| Ubiquitous Tortoises | 66.7% | 50.0% | 37.5% | 0.0% | 0.0% | 14.3% |
| Wealthy Ants | 50.0% | 33.3% | 12.5% | 20.0% | 50.0% | 0.0% |
| Wealthy Chameleons | 16.7% | 33.3% | 37.5% | 20.0% | 33.3% | 14.3% |
| Wealthy Dolphins | 66.7% | 50.0% | 12.5% | 20.0% | 0.0% | 14.3% |
| Wealthy Elephants | 16.7% | 16.7% | 25.0% | 0.0% | 0.0% | 0.0% |
| Wealthy Hares | 33.3% | 33.3% | 25.0% | 0.0% | 0.0% | 14.3% |
| Wealthy Lions | 50.0% | 16.7% | 50.0% | 20.0% | 33.3% | 28.6% |
| Wealthy Minks | 66.7% | 16.7% | 25.0% | 60.0% | 0.0% | 14.3% |
| Wealthy Newts | 33.3% | 16.7% | 12.5% | 0.0% | 16.7% | 28.6% |
| Wealthy Pangolins | 66.7% | 50.0% | 12.5% | 0.0% | 0.0% | 14.3% |
| Wealthy Rats | 50.0% | 66.7% | 50.0% | 60.0% | 50.0% | 28.6% |
| Wealthy Storks | 33.3% | 50.0% | 25.0% | 20.0% | 0.0% | 14.3% |
| Wealthy Tortoises | 33.3% | 66.7% | 50.0% | 20.0% | 50.0% | 14.3% |

## Strength comparison with the previous Ultron

A separate 198-game campaign used six fresh setups per count, every Animal represented, and rotated one revised Ultron through all seats against the previous version. It includes 162 revised-seat games and 36 all-previous-version counterfactuals on the same initial setups. These games are excluded from the Tribe rates above.

The revised opponent earned **43 win shares versus 36** for the matched old seats (26.5% versus 22.2%, a 19.4% relative increase). Counting shared victories in full gives 45 versus 37 victories. Objective completion increased from 64.2% to 73.5%. The mean score change was +0.27 points. Results are a small controlled comparison, with dependent counterfactual observations; three-player win share was lower in this sample.

| Players | Revised-seat games | New win share | Previous counterfactual win share | Mean score change |
| --- | ---: | ---: | ---: | ---: |
| 2 | 12 | 58.3% | 50.0% | -0.08 |
| 3 | 18 | 27.8% | 33.3% | 0.33 |
| 4 | 24 | 37.5% | 25.0% | -0.13 |
| 5 | 30 | 28.3% | 20.0% | 0.63 |
| 6 | 36 | 19.4% | 16.7% | 0.19 |
| 7 | 42 | 15.5% | 14.3% | 0.38 |

Both policies receive identical public-input corrections for Chameleon Reserve/slot availability, production, Flexibility sequence and Patrol after ordinary-Ship limits. The computers receive no extra resources or hidden information. HAL, Skynet, game rules and save compatibility remain unchanged.

Frozen policy: [d5e42f7](https://github.com/charlie-fish/space-force/commit/d5e42f7d5a9ac331a8882f7e9b40391f430d1ec9). [Complete study run](https://github.com/charlie-fish/space-force/actions/runs/49251531996).
