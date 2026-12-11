# Computer (harder): comparison and strategy findings

Application 2.2.0 keeps v2.1.2's strategy 3 as **Computer (easier)** and adds strategy 4 as **Computer (harder)**. Both use the same rules, resources and hidden-information boundary. There are no external AI calls, extra turns, privileged draws or changes to human controls. Existing computer saves continue with the easier policy.

## Comparison

The harder controller earned **46.5 win shares**, against **38.2** expected for an equal-strength seat across this mixed-player-count matrix. It won **15 of 24 two-player games (62.5%)**. Results improved in aggregate, in both action modes and with and without Events, but were **not uniform**: four- and five-player results were below the equal-seat benchmark. This is a limitation of the current evidence, not a reason to describe those samples as stronger.

| Players | Games | Harder win share | Harder win rate | Equal-strength seat |
| ------- | ----: | ---------------: | --------------: | ------------------: |
| 2       |    24 |               15 |           62.5% |               50.0% |
| 3       |    24 |               13 |           54.2% |               33.3% |
| 4       |    24 |              2.5 |           10.4% |               25.0% |
| 5       |    24 |                3 |           12.5% |               20.0% |
| 6       |    24 |                8 |           33.3% |               16.7% |
| 7       |    24 |                5 |           20.8% |               14.3% |

Shared victories divide one win share equally. Equal-strength percentages are a reference, not measured results from a second all-easier control tournament. Normal actions produced 25 win shares across 72 games; simultaneous actions produced 21.5. Each mode's equal-seat reference is 19.1. Random Events produced 23 shares and No Events 23.5 across 72 games each, again against 19.1 each.

Because the four- and five-player samples were weaker, an additional **54 games** used three more fresh maps, Random Techs and Random Events, both action modes, and **every seat on each map**. The controller was not retuned between these runs. The [rotated-seat follow-up](../tests/fixtures/computer-v4-rotation.json) produced **8/24 four-player win shares (33.3%)** and **4.5/30 five-player shares (15.0%)**, against 25% and 20% equal-seat references. Four-player results therefore varied substantially between map sets; five-player strength remains an unresolved weakness to investigate rather than a demonstrated improvement. Reproduce this follow-up with `node scripts/benchmark-computer.mjs --rotation --quiet`.

The frozen previous controller comes from commit `666c74370bff8f3f009c2ed7e5e42973533f634b`. One harder computer plays against the remaining easier computers in each game. The 144 setups cover 2–7 players, normal and simultaneous actions, Random and all five rulebook Tech presets, and Random/No Events. Six fresh map seeds were withheld from development; the harder seat is counterbalanced across that matrix. Every game must finish and replay exactly through the ordinary engine.

This is a small synthetic comparison against a deterministic opponent, not a human rating or a complete card-balance study. Seats are counterbalanced across setups; every map is not exhaustively rotated through every seat. Changes in opponents' responses and the choice of starting position can influence results. The controller was frozen before this final comparison. Development diagnostics and tuning maps are not counted in it.

## Useful strategy-guide lessons

**Score presence, rather than sheer rocket count.** A settled planet, a patrolled system and an owned Tech each score one point. Extra rockets on an already scored location need a purpose: filling a planet for production, protecting it, supporting movement or enabling another settlement. The common planner compares the remaining action slots together, so a productive fleet matters most when it can still move or settle.

**Build income early, then convert it into points.** In six-round games, the harder opening policy considers how much three starting Ships can produce after settling small planets. Reaching printed capacity increases production, while another settlement on an already scored planet does not add a point. Five-round games retain the previous home-selection policy: there is less time for an income advantage to repay its opening cost. This is a trade-off to explain to new players, not evidence that a particular home system is unfair.

**Budget for a specific Tech purchase.** Producing Credits is useful when it crosses a worthwhile purchase threshold. The harder AI can take an Investment as a Credit when subsequent free Reinforcements can restore patrols. It also avoids indefinitely saving for an expensive Tech when its Reserve cannot supply the forecast income, or when too few rounds remain for the deferred power to repay the lost purchase. A one-round blockade is not valued like a permanent growth engine.

**Finish scoring targets when fighting.** Combat compares complete rival patrols and settlement presences, including combinations that are better than removing a few rockets from a large group. Victims receive Credits for losses, so casualties alone are a poor measure of success. Losing your own last patrol Ship also costs a point. Patrol, shared-planet protection, Alliance, Black Cloud and the separate Ship/Settlement sacrifice costs remain enforced by the ordinary rules.

**Look at what a one-off effect will actually change.** Genesis can add a settled planet as well as Tech ownership. Planet Killer is assessed against the strongest rival's public score, with a penalty for destroying the buyer's own presence. Removing a spent one-off Tech with Sabotage generally removes its ownership point without removing its already placed feature. The harder controller distinguishes those cases from disabling an ongoing growth power.

**Migration rewards spreading yourself and concentrating rivals.** The harder AI compares pairs of face-up systems, spreads its own settlements onto more planets and packs opponents onto fewer planets where capacity allows. It preserves every player's rocket totals and submits the redistribution to the same capacity validation as a human. It falls back to the existing policy for layouts its conservative packing method cannot handle.

**Surplus ATTACK sacrifices are a financial trade-off.** The current rules and human controls allow more sacrifices than are needed for selected targets, including an ATTACK without enemy casualties. Those Ships become Credits. The harder AI compares this legal option while retaining three Ships for growth before the final round, or one patrol Ship at the end. Development experiments found that cashing in growing fleets too aggressively could harm expansion; this is not an instruction to sacrifice every spare Ship.

## What was particularly useful in this run

- **Keep purchasing useful points.** The harder seat finished with an average **4.84 Techs**, versus **4.24** for the mean easier opponent in each game. It had slightly fewer settled planets (**14.21 versus 14.59**) and patrols (**4.96 versus 5.03**), so this was a Tech-ownership advantage rather than uniformly better expansion. Artificial Warp was bought 84 times, at an average round of 4.55: an affordable late Tech can matter for its ownership point even when little time remains to use its power.
- **Buy engines while there is time to use them.** Rapid Advance was bought by the harder seat 56 times, 52 of them by round two. All 30 Research Lab purchases were in rounds one or two. Frontier Pioneer owners earned 12 win shares across 25 purchases; Research Lab owners earned 12.5 across 30. These purchase records include free claims where applicable. Those associations identify useful playtest candidates, not independent proof of either card's strength: preset, player count, availability and the programmed purchase preference are confounded.
- **Rearrange scoring presence with Migration.** In six harder-controlled uses, the immediate redistribution added an average **2 own points** and reduced the strongest rival's score by **2.83**, an average gap swing of **4.83 points**, with a maximum of **7**. The average summed loss across all opponents was 7.5, but that is not the same as a 7.5-point swing against the leader. These measurements exclude the auction payment and subsequent responses.
- **Aim Planet Killer at relevant points.** Across 47 uses, it removed an average **1.19 opposing scoring presences**, reduced the strongest rival's score by **0.98**, and removed none of the purchaser's own points at placement. Tech ownership adds its own point separately. This supports teaching target selection; it does not establish that the card is underpriced.
- **Treat Reserve as part of the economy.** The harder seat reached zero Reserve during Actions in **92 of 144 games**. That does not necessarily mean an effect failed, but it makes forecasts that assume unlimited future production unreliable. The revised saving policy accounts for available Reserve. Its actions generated 212 recorded free-action starts, illustrating why action-chain timing matters.

Purchase frequencies and owner win shares are descriptive measurements. They should not be turned into a ranked list of overpowered cards.

## Balance questions worth testing with people

- **Migration's point swing and auction price.** It can increase the selector's number of settled planets while reducing rivals' scoring presences, without destroying rockets. Test early and late use separately, recording the bid, actual own-point gain and reduction of the leading rival's score.
- **Compounding Techs versus their purchase timing.** Test early engine purchases and combinations against immediate scoring Techs on the same maps, with seats rotated. Frequent AI purchases or high win rates among owners are affected by the programmed valuation and availability; they do not establish a card's causal advantage.
- **Extra sacrifices as a source of Credits.** Confirm through playtesting whether an otherwise unused ATTACK slot converting surplus Ships into purchasing power or final tie-break Credits creates the intended choice. This release follows the confirmed excess-sacrifice rule and does not change it.
- **Home-system trade-offs.** Compare opening production against total settlement space, especially between six-round and five-round games and with Eminent Domain available. An AI's preference is a hypothesis, not a home-balance ranking.

No card cost, Event effect, scoring rule, resource allowance or starting layout has been changed on the basis of these experiments.

## Evidence and reproduction

The [full comparison](../tests/fixtures/computer-v4-validation.json) records setups, seats, final scoring components, win shares, purchases, production, combat measurements, immediate-effect impacts and source/compiled hashes. These are synthetic test games, not private player records. Frozen earlier controllers and benchmark data are test-only and are not included in the browser build.

Run `npm run server:build` and `node scripts/benchmark-computer.mjs --validation --quiet` to reproduce the comparison. Output goes under ignored `work/`. The normal suite also compares complete easier-policy games with the frozen v2.1.2 controller, exercises mixed difficulties and saved-game replay, and verifies that changing masked hidden information cannot change decisions.

A separate [paired surplus-sacrifice experiment](../tests/fixtures/computer-v4-funding-ablation.json) disables only the harder controller's optional extra-sacrifice choices. Its 24 predetermined cells cover 2, 4 and 6 players, Random/Family Techs, both action modes and both Event options. The full policy and the version without that tactic each earned **10 win shares**. Mean harder score was **23.33 versus 23.00**. This provides a modest scoring signal, **no win-rate improvement in that sample**, and supports treating the tactic as situational rather than the main reason for the stronger aggregate result.

Reproduce it after the comparison with `node scripts/benchmark-computer-ablation.mjs`. The script writes test-only compiled copies under ignored `work/`, leaves the real controller untouched, validates the reference hashes, and requires every counterfactual game to finish and replay exactly.
