# Computer opponents

Application v2.3.0 names the original strategy 3 **Computer (HAL)** and the updated strategy 5 **Computer (Skynet)**. The rules engine remains 1.4.0, schema 11 and content are unchanged. Both use ordinary recorded commands. Existing easier seats continue as HAL; existing harder seats use Skynet for future decisions. Committed history and replay are preserved.

## Choose opponents

- **Pass-and-play:** select Human, Computer (HAL) or Computer (Skynet) beneath each player's name before starting. At least one seat must remain Human. Computer choices are saved with the game and continue after resuming it.
- **Live Online or Asynchronous Online:** the host chooses a Computer players count, then selects HAL or Skynet for each computer seat in the room settings. Mixed difficulties are supported. Computers fill that many of the total seats, are labelled in the roster, and are automatically ready. At least one seat remains available for a human. The host can change the count or remove a computer before starting; changing the roster clears human readiness for review.
- Online computers work with both normal and simultaneous actions. They respect the MOVE INTO/SETTLE/PRODUCE-before-ATTACK barrier. Controllers and difficulty are set before starting; they cannot be changed during play.

Human-only play is the default. This is a computer opponent playing the standard multiplayer rules, separate from a future bespoke solo mode.

## Strategy and privacy

Both difficulties share strategy 3's planning foundation, which plans the remaining action slots and systems together, comparing different movement amounts, settlement patterns and Ships/Credits production splits. It balances expansion against Tech affordability, compares attacks that finish scoring targets with incremental attacks, and accounts for the unfinished parent action when a Tech interrupts another action. It preserves useful last-round Eminent Domain settlement opportunities, along with the existing bidding, Strategic Stall and patrol-preservation decisions.

The deterministic search forecasts up to four actions. HAL retains seven alternatives at each depth. Skynet retains up to seven own-score plans and seven counterplans, then compares public responses to at most eight complete plans. Forecasts estimate outcomes without executing the authoritative engine. Every unknown system uses the same generic four-planet estimate with discounted scoring: the standard hidden designs have four to six planets. The forecast never looks up the actual tile or face-down Explore outcome. Movement topology, Tech-budget values and immutable-node payloads are reused within each search; equivalent payloads are discarded. Mutable free-effect forecasts deliberately bypass the payload cache. No search state is written back to the real game. Human playing strength is not yet calibrated.

Skynet also evaluates opening production in six-round games, compares complete combat-target combinations, values immediate Tech effects by public scoring impact, targets Sabotage according to the actual opponent, and redistributes Migration settlements to spread its own scoring presence and consolidate rivals where capacity allows. Investment allocation can fund an intended Tech purchase when later Reinforcements can cover patrols. It compares legal surplus ATTACK sacrifices as a source of Credits, retaining three Ships for future growth or one patrol Ship in the final round. A temporary disruption is not valued as a permanent growth engine, and saving for a later Tech accounts for the remaining rounds and Reserve. Combat considers at most six complete removals with eight retained alternatives.

Skynet also builds uncertain opponent plans from visible Ships, Settlements, remaining action slots, Techs and public token stacks. It compares likely expansion and attack exposure with its own plans. Spare action tokens can cover an opponent's important stack, and Skynet can keep that token in place while resolving another action. These are ordinary placements and action choices; stack order controls when tokens become available. Insurance rewards and possible Filibuster/Scrambler reordering reduce the value of blocking. Cyber Attack disables the blocking bonus because any player can use the top token.

A cheap stack assessment considers each candidate. Detailed opponent assessments rerank a bounded pool of up to 35 candidates at each depth; the two retained sets together contain at most fourteen. Final response simulations resolve hypothetical public action sequences, including skipped turns and Insurance, so a mere delay is not counted as a permanent scoring loss. Simultaneous responses respect the non-Attack-before-Attack barrier and are discounted for uncertain ordering. Public movement routes and immutable forecast assessments are cached within the decision. HAL retains its previous seven-candidate search and decisions. Predictions do not inspect the opponent's actual controller or sealed choices and do not execute hidden-card rollouts.

Skynet's final-round valuation separates Investments, one final Tech purchase and endgame powers from normal Reinforcements. There are no free Reinforcements in the final Economy. It therefore requires actual Investments or owned powers to restore a patrol and does not credit a new Eminent Domain purchase with three imaginary Ships. This changes the computer's forecast, not the rules.

There are no external AI services, model downloads, new runtime dependencies or AI API charges. Strategy receives a separate observation: hidden system designs/planets/rotations, face-down Explore outcomes, other sealed bid amounts, opponents' secret simultaneous choices, the random seed/state and unrevealed Event order are masked. Foresight exposes only the next two Events to its actual owner. The authoritative engine still validates and records the resulting command.

## Execution and table controls

Local computer turns run in short steps while the game is open, with a visible deciding message. Human action controls do not commit decisions for a computer seat. Views, history and Help remain available, and destroying/leaving the game cancels its timer. Closing a local game pauses all local execution until it is resumed.

Online turns execute on the server during authenticated game updates and accepted commands, independently of the host's browser. Each request applies at most 16 computer commands and saves the batch atomically, retrying conflicts rather than applying a move twice. Further batches run on subsequent room/saved-seat updates. When everyone is offline there is no continuous background AI process; any unfinished computer batch resumes on the next authenticated visit. Existing visible/hidden polling behaviour is retained.

A table pause stops automatic online moves. Computers do not request pauses, vote to remove humans or receive idle-removal clocks. Pause agreement and idle-removal votes use eligible human seats; the standard game still counts computer seats when deciding whether one player remains. Host controls pass to a remaining human rather than a computer. Private computer seat credentials/recovery keys are never issued.

## Validation

Coverage includes complete 2–7-seat games in both action modes, save/restore and exact replay, full live/async service games without a second browser, all 30 Event resolutions, all Tech acquisition decisions, the five-Tech action chain, Reserve recovery, hidden-information independence across multiple frozen checkpoints, continuation of games started by strategy 2, room settings/security, pause and concurrent-update behaviour, and local automatic turns. Historical game checkpoints and the existing human-player suite remain the regression baseline. Broader strength tuning and real-device playtesting remain useful follow-up work.

## Comparison and strategy findings

The Skynet-versus-previous-Skynet experiments and validation are recorded in [the v2.3.0 findings](STRATEGY_FINDINGS_2.3.md). The [v2.2.0 findings](STRATEGY_FINDINGS_2.2.md) preserve the previous controller’s comparison with HAL. Benchmarks are synthetic games, not calibrated promises against human players.

Reproduce the current comparison with `npm run server:build`, then `node scripts/benchmark-skynet.mjs --validation --quiet`. Follow it with `node scripts/benchmark-skynet-baseline.mjs` for paired games in which the candidate seat also uses the old controller. Use `--experiment --quiet` instead for the original bonus-only approaches, reconstructed from the frozen development template. The frozen strategy-4 controller controls every other seat. Validation covers 2–7 players, both action modes, all five rulebook presets plus Random, and Random/No Events, on fresh seeds. Every final game must finish and replay exactly. Detailed measurements are generated under ignored `work/`. Historical experiments should be reproduced from their tagged release, whose hashes are recorded in each report.

The frozen previous opponents are test-only and are not shipped to browsers. Historical evidence remains available in the [strategy-3 versus strategy-2 report](../tests/fixtures/computer-v3-validation.json) and [strategy-2 versus strategy-1 report](../tests/fixtures/computer-v2-validation.json).

## Saved metadata

Local games record `computerPlayers` and, when needed, `harderComputerPlayers` in the setup. Missing harder metadata means HAL, preserving old saves. Persisted `easier` and `harder` values remain unchanged; HAL and Skynet are their display names. Online settings store the per-computer `computerDifficulties` list; the roster displays each level, the host must apply changes before human readiness, and private audit entries record the strategy that actually made a decision. Computer seats still receive no private recovery credentials. These additive controller fields do not change board rules or require a database migration.
