# Ultron-2 offline self-play study

Ultron-2 extends the expansion computer's final-round planning. It compares public Objective thresholds alongside remaining action slots, Investment allocation and Tech purchases. Its search retains public tactical response estimates, can plan a complete set of two-Ship garrisons, and can decline an endgame conversion when it would lose more Objective points than it gains. HAL, Skynet, game rules and the live v3.0.0 checkout are unchanged.

Development used Ultron-1 self-play and matched comparisons with the previous policy. This exposed last-Reserve Chameleon production and simultaneous Flexibility input-order errors. A larger preliminary run also exposed Patrol targets that became illegal after an attack was reduced to the ordinary Ships available. The revised policy fixes those inputs. It also extends Animal decisions to two-player games, budgets Minks’ Credits toward visible Tech purchases, and avoids Elephant opt-ins without a current benefit. Both policies receive identical public-information input guards in the strength comparison, so a previous-version invalid command is not counted as a strategic win.

## Frozen balance campaign

The predeclared schedule is [ultron-2-manifest.json.gz](../catalog/expansion/ultron-2-manifest.json.gz). It contains every case, seed, legal card deal, action mode and compiled policy/engine hash. None of the cases is selected based on its outcome. Every participant uses the same revised Ultron.

| Players | Games | Appearances per Tribe |
| --- | ---: | ---: |
| 2 | 432 | 6 |
| 3 | 288 | 6 |
| 4 | 288 | 8 |
| 5 | 144 | 5 |
| 6 | 144 | 6 |
| 7 | 144 | 7 |

The 1,440 games provide 5,472 player results and 864 combination/count cells. Within each 144-game block every Tribe appears once in every seat. Each game's Objective and Animal cards are unique, as required by without-replacement dealing. Normal random home systems, random Techs and full random Events are used. Half the games at each count use normal turns and half simultaneous turns. Individual Tribe/mode samples need not be equal; the detailed report records their counts.

These are controlled offline studies. Production dealing is unchanged. The AI sees only its normal masked observation, including public Tribes and any Foresight information it is entitled to inspect. It cannot read hidden tile faces, Explore effects, another player's bid/secret selection, or engine seed/random state. It receives no additional resources or action permissions.

## Statistics and reproducibility

The report distinguishes win rate (sole or shared victories divided by appearances) from win share (a shared victory split equally). The latter has an equal-performance reference of 1/player count. Final score and Credits tie-breaks use the ordinary engine. Objective completion is evaluated only at final scoring. Approximate Wilson intervals describe the binary win rate; they are not adjusted for hundreds of comparisons or dependent matchups.

Five to eight appearances per Tribe/count is a preliminary screen. The Objective and Animal summaries pool twelve combinations each and are more useful initial signals. Neither a zero-win cell nor an unusually high cell establishes imbalance. Results measure how this particular Ultron uses the rules; human choices may change the rankings. Mirrored homes and No Events require separate studies.

The separate strength comparison rotates one revised Ultron through every seat against frozen Ultron-1 opponents, with an all-Ultron-1 counterfactual on each identical deal/seed. Its games are excluded from the all-Ultron balance rates.

Every study command is validated by the ordinary engine, and every completed game is replayed and checked against its final-state digest. Full final boards, scores, Tribes, settings and commands are retained. A study-only history-copying optimization has full-game exact-equivalence tests against ordinary `applyCommand`. A failed case stops its batch and is preserved, rather than silently removed. Distributed shards partition the predeclared case list exactly once.

Run after compiling the test modules:

```sh
npm ci
npm exec -- tsc -p tsconfig.tests.json
node scripts/tribe-selfplay.mjs --manifest catalog/expansion/ultron-2-manifest.json.gz --output work/tribe-results --workers 2
```

For a distributed run, add `--shard 0/12` through `--shard 11/12`, then collect the results before generating the report. The final strength campaign uses six fresh boards per player count, covers every Animal, and rotates all seats: 162 revised-seat games plus 36 all-previous-version counterfactuals. Normal and simultaneous turns each occupy half of its boards. All 198 comparison records remain separate from the 1,440 all-revised balance games.

The dedicated workflow runs only on expansion branches, reads repository contents, retains test artifacts and has no deployment or database access. Its manifest trigger fixes the tested policy before the campaign starts.

The completed report provides [all 144 win rates by player count](ULTRON_2_WIN_RATES.md), detailed CSVs, Objective/Animal summaries, uncertainty, mode coverage, a standalone HTML viewer and a six-page PDF in `catalog/expansion/ultron-2`. All 1,440 cases finished and replayed. Fourteen additional ordinary-engine replays, including the two recorded edge cases, reproduced 5,380 commands and the exact final-state digests. Artifact checks recompute all 864 rates from the retained final states and exercise the HTML controls without any fetch.

The final 198-game strength comparison earned 43 win shares for the revised seats versus 36 in matched old counterfactuals. Its complete results and caveats appear with the win-rate tables. HAL, Skynet and the rules remain unchanged.

Development records are archived separately in `catalog/expansion/ultron-2-development`; preliminary remote runs and failure fixtures are indexed there. Only the final all-revised campaign contributes to the published Tribe percentages. CI can use `--keep-going` to expose all failing cases in a sweep; any failure still fails the run, and a complete report requires all scheduled cases.
