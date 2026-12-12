# Skynet strategy 5: public plans and action-token timing

Version 2.3.0 renames the original easier opponent **Computer (HAL)** and the harder opponent **Computer (Skynet)**. HAL keeps the complete strategy-3 policy. Skynet advances from strategy 4 to strategy 5. The rules, cards, starting resources, turn permissions and hidden-information boundary are unchanged.

## Strategies compared

Four fixed approaches played the same 36 development setups against frozen v2.2.0 Skynet opponents. They covered two, four and five players, both action modes, Random Techs and Random Events, three maps and two rotated seats per setup. Only the candidate seat used the new controller. Other seats all used strategy 4, with their harder flags set explicitly. Each game had to complete and replay exactly.

| Approach | Emphasis                                                             | Win shares out of 36 |
| -------- | -------------------------------------------------------------------- | -------------------: |
| Race     | Stronger forecast of rivals' future growth; no stack-timing bonus    |                    8 |
| Disrupt  | Important rival stacks, holding blockers and moderate attack caution |                 14.5 |
| Balanced | Growth, defense and lighter stack timing                             |                  9.5 |
| Guard    | Attack caution and stack timing; no future-growth penalty            |                   11 |

An equal-strength seat's reference across these player counts is 11.4 win shares. Shared wins divide one share. **Disrupt** supplied the stack-assessment weights for the next stage. It earned 4.5/12 shares at two players, 4/12 at four players and 6/12 at five players. This is a policy-bundle comparison, not an isolated causal test of each heuristic. Two-player improvement was not established by this development sample.

All four experiments and per-game results are preserved in [the experiment record](../tests/fixtures/skynet-v5-experiments.json). Their derived module hashes reproduce from the frozen bonus-only template with each listed weight bundle. A further 144-game diagnostic of that approach earned 31.5 win shares, below the equal-seat reference of 38.23. Raw blocking counts were not enough to establish stronger play. That diagnostic informed the response simulation below and is not the final validation set.

The final policy combines public-response simulations with a wider search and a corrected final-Economy forecast. It was frozen before inspecting its fresh-map outcomes. Caching was subsequently checked against the uncached evaluator and the development-game outcomes. Development and diagnostic maps do not count as fresh validation maps.

The final policy also played the 36 development setups. It earned 10.5 win shares against 14 when the old controller occupied the same seats. Its mean margin against the strongest rival improved by 0.22 points, but this sample did **not** show a win-rate improvement. These mixed results remain part of the record; the fresh validation below must be read alongside them.

All measured outcomes in those 36 games were identical before and after caching the final-Economy evaluator. A further 2,160 estimator comparisons matched the uncached version. The cache changes calculation cost rather than the policy.

## Fresh validation

The final comparison covered **144 setups**: 2–7 players, normal and simultaneous actions, all five rulebook Tech presets plus Random, and Random/No Events. Six new seeds (51031, 52039, 53047, 54049, 55051, 56053) were assigned across that matrix with rotated candidate seats. Only the candidate seat used strategy 5; every other seat used frozen v2.2.0 strategy 4. A paired control repeated each setup with strategy 4 in the candidate seat too. Every game completed and replayed exactly.

Skynet earned **57.5 win shares**, compared with **44** for the old policy in the same seats. One shared victory divides one share; the game's normal Credits tiebreak applies first. Across the full matrix, the candidate's margin against the strongest rival improved by **0.41 points** on average.

| Players | Games | Previous policy shares | Skynet shares | Mean margin change |
| ------- | ----: | ---------------------: | ------------: | -----------------: |
| 2       |    24 |                     12 |            18 |              +2.25 |
| 3       |    24 |                     11 |          12.5 |              +0.13 |
| 4       |    24 |                      8 |             8 |              -0.58 |
| 5       |    24 |                      6 |             7 |               +0.5 |
| 6       |    24 |                      3 |           7.5 |              +0.46 |
| 7       |    24 |                      4 |           4.5 |              -0.29 |

The gain is strongest at two and six players. Four-player win shares were unchanged; mean score margin worsened at four and seven players. The development sample above also had a lower win share. These are mixed, finite samples against a scripted opponent, rather than a guarantee of better play in every setup or a calibration against humans.

The [complete validation record](../tests/fixtures/computer-v5-validation.json), [paired controls](../tests/fixtures/computer-v5-paired.json) and [development record](../tests/fixtures/computer-v5-development.json) preserve the outcomes and controller hashes. Individual heuristics were not isolated in the final comparison, so the overall gain cannot be attributed solely to blocking.

## What Skynet now considers

Skynet estimates likely MOVE INTO, SETTLE, PRODUCE and ATTACK choices from visible fleets, settlement capacity, Reserve, unused slots, Techs and token locations. It assigns uncertainty to those estimates. These are hypotheses about what another player could choose, not access to their actual plan, controller logic or secret simultaneous selection.

A spare action token can cover a rival's valuable stack while serving as an Investment or a later action for Skynet. During Actions, Skynet compares resolving that blocker now with leaving it in place while using another stack. This can delay a production-to-movement sequence or force another player to use an available action elsewhere. The standard stack and action-slot rules determine the result; the AI gains no extra tokens or turns.

For a bounded set of complete plans it simulates plausible public responses until the remaining actions finish, including skipped turns and Insurance. This prevents an action that was merely delayed from being counted as permanently denied. Simultaneous responses use the existing non-Attack-before-Attack barrier and receive less weight because actual ordering is uncertain. The response policy is generic; it does not call the opponent's actual controller.

Blocking has limits. An opponent can change their mind or cover the token later. Insurance can reward skipped turns. Filibuster and Scrambler can undo the intended order. Cyber Attack allows another player to use the top token regardless of its colour, so the blocking bonus is disabled under that Event. Public movement geometry and destination black holes constrain predicted incoming fleets. Attack estimates use the engine's sacrifice costs, Patrol protection, shared planets, Death Sun and active Event restrictions.

The selected stack assessment gives less weight to speculative growth than the Race approach. Own scoring and resource planning remain the foundation. Its final-round forecast also stops assuming three free Reinforcements after the final Tech purchase: the rules provide none. Investments, affordable Techs and endgame powers must work with resources that can actually be available.

Across the validation games, Skynet physically covered another colour's top token 11.30 times per game on average; the mean per rival in those same games was 6.30. It resolved another stack while retaining a cover 10.56 times, versus 3.90 per rival. These counters include incidental covers and ordinary action choices. They measure behaviour, not prediction accuracy or proof that each block helped.

Useful strategy-guide lessons from the implemented policy are:

- **Plan action order as well as location.** A spare token can hold a rival's useful stack while you act elsewhere. Cover a production-to-movement sequence or a race for settlement capacity when the delay changes what can happen.
- **Check the counterplay.** Insurance rewards skipped turns; Filibuster and Scrambler can change the order; Cyber Attack changes who can use a top token. A cover can benefit its target.
- **Keep scoring patrols in view.** A surviving Ship scores a system. In the last Economy, restoring a patrol needs an Investment or an applicable power because there are no free Reinforcements.
- **Price endgame powers using real resources.** Eminent Domain needs Ships or applicable before-effects at home. Compare those possible settlements with a legal final Tech purchase and the Credits tiebreak.
- **Forecast the Attack window.** In simultaneous play, MOVE INTO, SETTLE and PRODUCE resolve before ATTACK. Consider the fleets that can plausibly arrive or be produced before deciding which stack to use.

The final comparison changed several planning features together. It supports further testing of action-token timing and endgame resource decisions; it does not establish a card imbalance or isolate the contribution of one heuristic.

## Fairness, compatibility and performance

The controller receives `computerObservation`, which masks hidden tile faces, face-down Explore results, sealed bids, private simultaneous choices, unrevealed Event order and RNG state. Foresight retains only its owner's permitted two-card preview. Predictions do not read private histories or introspect an opponent's actual AI. Unknown systems use a fixed public-distribution estimate, independently of the actual hidden face. Every committed move passes through the ordinary authoritative engine and command history.

HAL's search remains unchanged. Skynet retains at most seven own-score plans and seven counterplans per depth, searching up to four action slots. Detailed static assessments rank a pool of at most 35 candidates, and final public-response simulations compare at most eight complete plans. Movement routes and immutable forecast assessments are cached within the decision. The final-Economy cache holds at most 128 entries per player and expires with the decision. No external AI service, new runtime dependency or asset request is needed.

The lobby keeps Your live games visible before choosing a mode, hides it in Pass-and-play, and puts it immediately below Public games waiting for players in both online modes. Persisted `easier`/`harder` values remain compatible and display as HAL/Skynet. Existing harder games use the new Skynet for future choices; their committed moves and replay do not change.

On the shared development host, the 144-game run averaged 47.4 ms per computer decision across all command types, with a 214.7 ms 95th percentile and a 1.225 s maximum. Tests and other benchmarks were running concurrently, so these are workload observations rather than device guarantees. A synthetic seven-player final-round PLAN with the five-Tech chain also completed under a 64 MiB V8 old-space limit; heap use after the command was 20.5 MiB. Both production load budgets and compatibility checks remain part of release validation.

## Reproduction

Use a v2.3.0 checkout and run `npm run server:build`, then:

```sh
node scripts/benchmark-skynet.mjs --experiment --quiet
node scripts/benchmark-skynet.mjs --validation --quiet
node scripts/benchmark-skynet-baseline.mjs
```

Full measurements and atomic per-game checkpoints are written under ignored `work/`. A run resumes a checkpoint only when the inputs and controller hashes match. The baseline script repeats the same setups with strategy 4 also in the candidate seat, permitting a paired comparison rather than relying only on an equal-seat expectation. The frozen strategy-4 controller and benchmark records are test-only and are excluded from the browser build. Historical strategy-4 versus HAL results remain in [the v2.2.0 findings](STRATEGY_FINDINGS_2.2.md); reproduce those from the v2.2.0 tag.
