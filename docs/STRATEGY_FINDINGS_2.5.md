# Skynet strategy 6: exploration and asteroid-belt mobility

Application 2.5.0 updates Computer (Skynet) to strategy 6. Computer (HAL) retains strategy 3. Rules, resources, commands, the 1.4.0 engine, schema 11 and content remain unchanged. The computer receives only its public observation and information it is entitled to know.

## Development comparisons

Seven fixed weight bundles played the same 24 setups against frozen v2.4.0 Skynet strategy 5. The cases covered two, four and six players; normal/simultaneous actions; Normal/Symmetrical home systems; Random Techs and Random Events; and two maps per combination, with rotated candidate seats. Only the candidate seat used an experimental controller. A paired control used strategy 5 in that seat too. Every game completed and replayed exactly.

The weights scale an additional exploration estimate and a mobility assessment used for hex orientation, Kessler Syndrome placement and purchase valuation. They add no real resources, information or actions.

| Approach | Exploration weight | Mobility weight | Win shares / 24 | Mean margin against strongest rival |
| --- | ---: | ---: | ---: | ---: |
| Previous Skynet | — | — | 10 | -0.96 |
| Frontier | 1.2 | 0 | 9 | -0.88 |
| Control | 0 | 1 | 9.5 | -1.13 |
| Balanced | 0.65 | 0.7 | 7.5 | -1.21 |
| Forward | 1.2 | 1 | 8 | -1.21 |
| Cautious | 0.25 | 0.35 | **11** | **-0.67** |
| Scout | 0.35 | 0.7 | 8.5 | -1.42 |
| Control light | 0 | 0.35 | 10 | -0.92 |

Shared victories divide one win share, after the normal Credits tiebreak. Strong exploration bonuses did not improve wins in this sample. The gentler Cautious combination supplied the initial candidate: 11 shares versus 10 for the same previous-policy seats, with a 0.29-point improvement in mean strongest-rival margin. Its wins were unchanged at two players, lower at four, and higher at six. These were small, mixed development results rather than proof of an advantage in every setup.

The [complete development record](../tests/fixtures/computer-v6-development.json) preserves every approach, including the unsuccessful ones. The [frozen executable template](../tests/fixtures/skynet-v6-development-template.json) reproduces the experimental modules. Two separately checked boundary cases—small synthetic graphs and known Event expiry with one round remaining—were handled before freezing the production controller for fresh validation. They change no game rule.

## Initial fresh comparison and rejected movement search

The first frozen candidate played 72 fresh setups against strategy 5, with another 72 paired controls. These covered 2–7 players, both action modes, both home modes, all six Tech-display choices and Random/No Events. Candidate and previous-policy seats each earned **25.5 win shares**. The candidate's mean margin was 0.25 points worse. This did **not** establish a stronger controller, so the candidate was not published. The [diagnostic record](../tests/fixtures/computer-v6-diagnostic.json) preserves both groups and their full boards; the [bonus-only executable template](../tests/fixtures/skynet-v6-bonus-template.json) reproduces that candidate.

A subsequent development trial jointly searched revealed-tile rotations, incoming fleets and remaining actions, including one- and two-Ship scout alternatives. It scored 4/24 shares without the original bonuses, 7/24 with the gentler bonuses, and 4/24 with mobility control but no exploration bonus. These broader movement changes were removed from production. The [follow-through template](../tests/fixtures/skynet-v6-follow-through-template.json) retains their executable code for reproduction, outside the game bundle.

The next trial narrows the new tactic to public entry races. An opposing chip in the explored system, an unused MOVE or applicable free action, and a fleet with a surviving entry route provide evidence that the rival could act there. The controller compares rotations that restrict that entry while keeping its own legal route. It does not assume access to a private simultaneous choice or a hidden tile. The [entry-race executable template](../tests/fixtures/skynet-v6-entry-template.json) records this trial.

The entry-race trials on the same 24 development setups were:

| Approach | Exploration bonus | Mobility weight | Entry-race weight | Win shares / 24 | Mean margin |
| --- | ---: | ---: | ---: | ---: | ---: |
| Entry race | 0.25 | 0.35 | 1 | 11 | -0.67 |
| Cutoff | 0.25 | 0.35 | 2.5 | 10 | -0.88 |
| Entry control | 0 | 0.35 | 2.5 | **11** | -0.71 |

Entry control was selected on equal best win shares with the simpler policy, informed by the earlier failure to validate the global exploration bonus. It earned 5/8 shares at two players, 5/8 at four and 1/8 at six, against the previous controller's 4/8, 5/8 and 1/8. The unused exploration bonus and the broader movement-search code were removed before freezing that candidate. This cleanup is equivalent to their disabled experimental settings; the second diagnostic records the cleaned source and executable hashes.

The cleaned entry-control candidate then played a second set of 72 unused setups plus paired controls. It earned **9.5 shares versus 12**, with mean strongest-rival margins of -2.00 and -1.92 respectively. That candidate was also rejected. The [second diagnostic](../tests/fixtures/computer-v6-entry-diagnostic.json) and [its executable template](../tests/fixtures/skynet-v6-entry-diagnostic-template.json) preserve this negative result.

## Correcting a missed exploration sequence

The next revision addresses a specific world-model gap. Hypothetical exploration already creates generic `forecast:` planets, but the system remains marked unrevealed. The planner therefore overlooked supplying a later Government Incentives free MOVE from that hypothetical system. Skynet now permits neutral adjacency for this internal forecast only. It uses no actual hidden template or RNG state. After the real reveal, all commands use the real geometry and pass through the unchanged authoritative engine.

A rules-based test demonstrates MOVE into a hidden system, reveal/orient it, then a later SETTLE in a second system whose Government Incentives MOVE draws Ships from the explored system. The previous forecast missed this route. The test also changes the hidden face to a canary and verifies that the initial command is unchanged.

This revision restores strategy 5's buying valuations and keeps its rotation preferences, using mobility only to break otherwise equal choices. It retains the existing bounded action search. On the 24 development setups, the forecast correction alone earned 10 shares and a -0.92 mean margin; adding conservative belt targeting earned 10 shares and -0.88, against the baseline's 10 and -0.96. The combined policy was selected on the secondary margin with equal wins. The [bridge template](../tests/fixtures/skynet-v6-bridge-template.json) records these variants.

A third comparison on 72 unused setups tied at **21 shares**, with mean margins of -1.67 for the candidate and -1.63 for strategy 5. Four-player results gained a win, but seven-player results lost one. That all-count candidate was rejected too; the [third diagnostic](../tests/fixtures/computer-v6-bridge-diagnostic.json) and [its executable template](../tests/fixtures/skynet-v6-bridge-diagnostic-template.json) preserve the result. The final policy therefore retains strategy 5's choices at seven players and applies the new forecast and terrain assessment only at 2–6 players. This player-count choice was made before generating the final validation maps. Complete seven-player command comparisons check the fallback in both action modes.

## Follow-up comparisons and response context

A fourth comparison (base 111019) earned **17.5 shares versus 18.5**, with mean margins of -1.01 and -0.94. It was rejected. The [placement diagnostic](../tests/fixtures/computer-v6-placement-diagnostic.json) and [its executable template](../tests/fixtures/skynet-v6-placement-diagnostic-template.json) preserve it. Replayed histories identify speculative PLAN placements as the first divergence in several changed games. A losing six-player rotation changed only longer-term rival mobility, with no rival token in the system; the owner had Agility, so its own routes were unchanged. That is evidence for a forecasting failure, not evidence that asteroid denial is always harmful.

The final revision limits the new exploration bridge forecast to Actions, where its tokens are already placed. PLAN retains its previous exit assumptions. Rotation tie-breaking considers visible entry threats rather than generic long-term mobility, and it preserves the previous choice's own routes both now and after known movement-Event expiry. Kessler Syndrome retains the longer-term mobility comparison. Two [recorded](../tests/fixtures/skynet-v6-placement-checkpoint.json) [checkpoints](../tests/fixtures/skynet-v6-orientation-checkpoint.json) reproduce the placement and rotation regressions and verify the revised choices. The separate legal exploration-chain and entry-denial tests continue to pass.

A fifth candidate (base 131071) earned **21 shares versus 20** across 72 matched setups, with another 72 paired controls. Mean strongest-rival margin improved from **-1.375 to -1.333**, a paired gain of **0.042 points**. Every game finished and replayed exactly. However, the full suite then failed the existing four-player strength test against HAL: **5.5/24 shares**, below the required six, versus the previous policy's **6.5/24**. This candidate was rejected despite its positive comparison with strategy 5. The [response diagnostic](../tests/fixtures/computer-v6-response-diagnostic.json) and [executable template](../tests/fixtures/skynet-v6-response-diagnostic-template.json) preserve that result. The table below describes this rejected candidate.

| Players | Setups per controller | Previous win shares | Revised win shares | Paired mean margin change |
| --- | ---: | ---: | ---: | ---: |
| 2 | 12 | 7 | 7 | 0.00 |
| 3 | 12 | 5 | 6 | +0.42 |
| 4 | 12 | 0 | 0 | 0.00 |
| 5 | 12 | 6 | 6 | 0.00 |
| 6 | 12 | 0 | 0 | -0.17 |
| 7 | 12 | 2 | 2 | 0.00 |

In that candidate's comparison, the extra win occurred with simultaneous actions and Normal homes. Wins were unchanged with normal turns and with Symmetrical homes. Seven-player final boards and complete command histories matched their paired controls exactly. Six-player score margin was worse despite unchanged wins. This was a modest, mixed result from a small finite sample, not a statistically established improvement or a calibrated claim about human opponents. Only one Kessler Syndrome token was placed by the candidate seat in each group, so these games cannot establish the strength of that card or isolate the contribution of belt targeting.

Each player count has six cases per action mode, home mode and Event option, and two per Tech-display choice. There are three maps per action/home combination. These balanced marginals are not a full cross product of every preset, map, Event option and seat.

The failure exposed a context error: response simulations set their own phase to Actions, re-enabling uncertain exits while ranking a real PLAN decision. The final revision carries permission from the real decision through both cached and free-effect forecasts. The [response checkpoint](../tests/fixtures/skynet-v6-response-checkpoint.json) verifies this boundary. The exploration-chain and entry-denial tactical tests still pass. The HAL strength test and its threshold remain unchanged.

The context correction passed the unchanged HAL strength test. Its sixth comparison, on fresh maps with base 151121, tied at **19.5 shares each**, but its mean margin was one point worse in total across 72 games (-1.556 versus -1.542). It did not meet the declared no-regression floor. The [exit diagnostic](../tests/fixtures/computer-v6-exit-diagnostic.json) and [executable template](../tests/fixtures/skynet-v6-exit-diagnostic-template.json) preserve this result. Unknown exits remained overconfident, and minimal incoming fleets did not always support the intended follow-through.

## Final bounded relay revision

The final revision queries an unknown exit with all edges blocked, so a public movement bypass must guarantee the route. It also uses an existing movement-amount alternative to compare a sufficient fleet for a visible, reachable follow-up SETTLE with its own top token and more unclaimed planets. The demand includes settlements, both patrols, known black-hole losses and Rapid Advance. After orientation, it reassesses this against the real system and actual entry sources.

The tactical relay test uses Government Incentives and Agility, removes unrelated Explore rewards, and verifies strictly more actual action-phase points than the previous controller. Both policies start from the same legal component inventory. This demonstrates the new capability in a synthetic position; it is not a full-game win-rate estimate.

## Final regression validation

The final policy was replayed on the 72 base-151121 setups. These are known regression cases, not an independent held-out strength test. The unchanged strategy-5 controls were reused from the exit diagnostic with matching setup, rules, controller and complete-state fingerprints; a clean reproduction computes them again. Both controllers earned **19.5 win shares**, with the same mean strongest-rival margin of **-1.542 points**. Every game completed and replayed exactly. The unchanged HAL strength test also passed. All six previous comparisons remain separate diagnostics.

| Players | Setups per controller | Previous win shares | Final win shares | Paired mean margin change |
| --- | ---: | ---: | ---: | ---: |
| 2 | 12 | 7 | 7 | 0.00 |
| 3 | 12 | 3.5 | 3.5 | 0.00 |
| 4 | 12 | 2 | 2 | 0.00 |
| 5 | 12 | 3 | 3 | 0.00 |
| 6 | 12 | 3 | 3 | 0.00 |
| 7 | 12 | 1 | 1 | 0.00 |

Seventy of the 72 complete states, including command histories, matched their controls byte-for-byte after JSON serialization. All seven-player states matched. There were only two Kessler Syndrome placements per group. These results establish compatibility in the recorded cases, not a broad strength increase or a card-balance conclusion. The new capability is demonstrated by the controlled relay and legal entry-denial tests; a higher overall win rate has **not** been established. The [complete final report](../tests/fixtures/computer-v6-validation.json) records all scores, setups, source fingerprints and group summaries.

On the shared development host, final-controller decisions averaged 67.8 ms, with a 299.2 ms 95th percentile and a 2041.5 ms maximum. Concurrent strength tests and builds affected these wall-clock timings, so they are not an isolated speed comparison. The complete frontend contains **119,109 compressed JavaScript bytes**, within its existing 200 KB budget. No assets, runtime dependencies, background requests or external AI calls were added.

## What the controller considers

Exploration can provide new settlement points, future production and patrol coverage, but costs movement and can split a useful fleet. The existing action search continues to weigh those opportunities using its fixed, discounted generic estimate for unknown systems. The final policy adds no blanket exploration bonus. A hypothetical outgoing route requires a public bypass; actual tile details enter the rotation and fleet reassessment only after the engine reveals the system. Face-down Explore results remain masked.

When it reveals a system, Skynet considers only the rotations the engine permits and preserves the previous choice's own routes. In an entry race it checks opposing tokens in the system, unused MOVE slots or applicable free actions, potential incoming Ships, destination black holes and available settlement space. A rival with no token or available movement receives no entry-pressure bonus. The public movement rules also account for bypasses such as Agility. When placing Kessler Syndrome, it compares legal placements by the routes they restrict, rather than preferring a system simply because a fleet is there. Its own expansion routes have a cost too. The model checks alternate paths and warp connections, respects Agility and active movement Events, and can allow for a temporary Event's known expiry without predicting the next card. An outside edge with no route effect earns no mobility bonus. Buying valuations remain those of strategy 5.

The existing opponent forecasts, stack-blocking tactics, bounded action search and endgame resource planning remain in place. Mobility assessments are cached against immutable positions with weak references. Graphs are shared between players with the same public movement abilities. The update adds no external AI call, dependency, background fetch or artwork.

Useful lessons to test with human players are:

- **Use Government Incentives as a stepping stone.** A fleet can enter a system with the standard MOVE, then supply a later free MOVE before SETTLE in the next system. Plan the tokens, legal routes and enough Ships for both patrols together. Agility can guarantee the exit before the first system is revealed.
- **Explore with follow-through.** A reachable unknown system is more useful when you can retain a patrol and settle its planets, or exploit an applicable Tech. Moving early without a usable next action can lose tempo.
- **Compare the whole route network.** A belt that closes one side of a hex may do little if another route or warp remains. Check Agility and active Events before paying for a choke point.
- **Keep your own exit open.** Restricting a rival is less attractive when it also strands your productive fleet.
- **Avoid treating a tactic as a goal.** The stronger exploration/control weights performed worse in development. Immediate points, production, useful Techs and endgame patrols still matter.

These are interpretations of implemented heuristics and finite synthetic comparisons. They do not establish a card imbalance or isolate the causal contribution of each heuristic. Human playing strength is uncalibrated.

## Reproduction and archived games

From the v2.5.0 release, run:

```sh
npm ci
npm run server:build
node scripts/benchmark-territory.mjs --frozen-development
node scripts/benchmark-territory.mjs --follow-through-development
node scripts/benchmark-territory.mjs --entry-development
node scripts/benchmark-territory.mjs --bridge-development --profile=bridge-only,bridge-terrain
node scripts/benchmark-territory.mjs --diagnostic
node scripts/benchmark-territory.mjs --entry-diagnostic
node scripts/benchmark-territory.mjs --bridge-diagnostic
node scripts/benchmark-territory.mjs --placement-diagnostic
node scripts/benchmark-territory.mjs --response-diagnostic
node scripts/benchmark-territory.mjs --exit-diagnostic
node scripts/benchmark-territory.mjs --validation
node scripts/archive-territory.mjs
```

The benchmark uses three ordinary worker threads, independent of the game's runtime. It checkpoints after each completed game and resumes only matching inputs/controller hashes. The frozen previous controller and archived records are test-only and excluded from browser, portable and Worker bundles. The archive script verifies board invariants, scores and state hashes before saving **1,392 comparison records**: 384 development games, 864 rejected-comparison games, 72 final-controller games and 72 reused controls. These represent **1,320 benchmark game executions**, with the control reuse explicitly marked. The [compressed NDJSON](../tests/fixtures/skynet-v6-endstates.ndjson.gz) has [an integrity manifest](../tests/fixtures/skynet-v6-endstates.json). These records contain no human game data.
