# Computer opponents

Application v2.1.2 upgrades the optional computer seats introduced in v2.1.0 to strategy 3. The game rules, engine version 1.4.0, schema 11 and existing human-only saves remain unchanged. Computers use ordinary recorded commands, so their moves appear in history, private administration, exports and replay. Existing computer games use the stronger strategy for future decisions; committed moves are preserved.

## Choose opponents

- **Pass-and-play:** select Human or Computer beneath each player's name before starting. At least one seat must remain Human. Computer choices are saved with the game and continue after resuming it.
- **Live Online or Asynchronous Online:** the host chooses a Computer players count in the room settings. Computers fill that many of the total seats, are labelled in the roster, and are automatically ready. At least one seat remains available for a human. The host can change the count or remove a computer before starting; changing the roster clears human readiness for review.
- Online computers work with both normal and simultaneous actions. They respect the MOVE INTO/SETTLE/PRODUCE-before-ATTACK barrier. Computer control cannot be added to an existing game midway through play.

Human-only play is the default. This is a computer opponent playing the standard multiplayer rules, separate from a future bespoke solo mode.

## Strategy and privacy

Strategy 3 plans the remaining action slots and systems together, comparing different movement amounts, settlement patterns and Ships/Credits production splits. It balances expansion against Tech affordability, compares attacks that finish scoring targets with incremental attacks, and accounts for the unfinished parent action when a Tech interrupts another action. It preserves useful last-round Eminent Domain settlement opportunities, along with the existing bidding, Strategic Stall and patrol-preservation decisions.

The deterministic search forecasts up to four actions and retains seven alternatives at each depth. Forecasts estimate outcomes without executing the authoritative engine. Every unknown system uses the same generic four-planet estimate with discounted scoring: the standard hidden designs have four to six planets. The forecast never looks up the actual tile or face-down Explore outcome. Movement topology, Tech-budget values and immutable-node payloads are reused within each search; equivalent payloads are discarded. Mutable free-effect forecasts deliberately bypass the payload cache. No search state is written back to the real game. Human playing strength is not yet calibrated.

There are no external AI services, model downloads, new runtime dependencies or AI API charges. Strategy receives a separate observation: hidden system designs/planets/rotations, face-down Explore outcomes, other sealed bid amounts, opponents' secret simultaneous choices, the random seed/state and unrevealed Event order are masked. Foresight exposes only the next two Events to its actual owner. The authoritative engine still validates and records the resulting command.

## Execution and table controls

Local computer turns run in short steps while the game is open, with a visible deciding message. Human action controls do not commit decisions for a computer seat. Views, history and Help remain available, and destroying/leaving the game cancels its timer. Closing a local game pauses all local execution until it is resumed.

Online turns execute on the server during authenticated game updates and accepted commands, independently of the host's browser. Each request applies at most 16 computer commands and saves the batch atomically, retrying conflicts rather than applying a move twice. Further batches run on subsequent room/saved-seat updates. When everyone is offline there is no continuous background AI process; any unfinished computer batch resumes on the next authenticated visit. Existing visible/hidden polling behaviour is retained.

A table pause stops automatic online moves. Computers do not request pauses, vote to remove humans or receive idle-removal clocks. Pause agreement and idle-removal votes use eligible human seats; the standard game still counts computer seats when deciding whether one player remains. Host controls pass to a remaining human rather than a computer. Private computer seat credentials/recovery keys are never issued.

## Validation

Coverage includes complete 2–7-seat games in both action modes, save/restore and exact replay, full live/async service games without a second browser, all 30 Event resolutions, all Tech acquisition decisions, the five-Tech action chain, Reserve recovery, hidden-information independence across multiple frozen checkpoints, continuation of games started by strategy 2, room settings/security, pause and concurrent-update behaviour, and local automatic turns. Historical game checkpoints and the existing human-player suite remain the regression baseline. Broader strength tuning and real-device playtesting remain useful follow-up work.

## Comparison with strategy 2

The [recorded validation run](../tests/fixtures/computer-v3-validation.json) contains 128 synthetic matches on four maps separate from the development maps. Each table contains one strategy-3 seat against frozen strategy-2 seats from v2.1.1, rotating the upgraded seat through every position. Both action modes, Random/Family/Cunning/Economic Techs and Random/No Events are included. Joint victories split the win share. Every match finished and its final state replayed exactly. The report records source, compiled and baseline hashes. These are comparisons with the previous computer, not predictions of results against humans.

| Players | Games | Strategy-3 win share | Win rate | Equal-seat share | Mean score margin over strongest rival |
| --- | --- | --- | --- | --- | --- |
| 2 | 16 | 16 | 100.0% | 50.0% | +2.44 |
| 3 | 24 | 12 | 50.0% | 33.3% | +0.00 |
| 4 | 32 | 12 | 37.5% | 25.0% | -0.62 |
| 7 | 56 | 19 | 33.9% | 14.3% | -1.36 |

The new computer won all 16 two-player validation games and exceeded the equal-seat win share at every tested table size. In larger games it still sometimes loses to the strongest rival; a negative mean margin there measures that strongest rival, not the average opponent. The sample is limited and does not establish human difficulty.

Decision timings in the recorded run include concurrent development checks on a shared machine: about 8.7 ms mean, 47.0 ms at the 95th percentile and 370.0 ms maximum. They include simple decisions as well as searches and are not production CPU limits or a phone performance guarantee. Search is bounded, and there are no external AI requests.

Reproduce the comparison after compiling with `npm run server:build`, then run `node scripts/benchmark-computer.mjs --validation --quiet`. Results are written under ignored `work/`; no live service or player data is used. The standard suite also compares both seats on all development maps against strategy 2, retains the earlier strategy-1 regression, and checks specific combat, auction and final-round decisions. Frozen opponents are test-only and are not shipped to browsers.

The [earlier strategy-2 versus strategy-1 report](../tests/fixtures/computer-v2-validation.json) remains available as historical evidence.
