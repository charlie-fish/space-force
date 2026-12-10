# Computer opponents

Application v2.1.1 upgrades the optional computer seats introduced in v2.1.0 to strategy 2. The game rules, engine version 1.4.0, schema 11 and existing human-only saves remain unchanged. Computers use ordinary recorded commands, so their moves appear in history, private administration, exports and replay. Existing computer games use the stronger strategy for future decisions; committed moves are preserved.

## Choose opponents

- **Pass-and-play:** select Human or Computer beneath each player's name before starting. At least one seat must remain Human. Computer choices are saved with the game and continue after resuming it.
- **Live Online or Asynchronous Online:** the host chooses a Computer players count in the room settings. Computers fill that many of the total seats, are labelled in the roster, and are automatically ready. At least one seat remains available for a human. The host can change the count or remove a computer before starting; changing the roster clears human readiness for review.
- Online computers work with both normal and simultaneous actions. They respect the MOVE INTO/SETTLE/PRODUCE-before-ATTACK barrier. Computer control cannot be added to an existing game midway through play.

Human-only play is the default. This is a computer opponent playing the standard multiplayer rules, separate from a future bespoke solo mode.

## Strategy and privacy

Strategy 2 searches combinations of remaining action slots and systems, instead of scoring each token placement independently. It can plan production, movement and settlement together, account for Tech action chains, save Credits for useful Techs, bid within public rival budgets, use Strategic Stall, preserve valuable patrols and stop an attack before unnecessary sacrifices. Final-round production and Investment allocation value Credits and scoring opportunities rather than unusable future expansion.

The deterministic search forecasts up to four actions and retains five alternatives at each depth. Forecasts are estimates, not executions of the real engine. Unknown systems use a fixed conservative expectation; their actual hidden designs and Explore outcomes never enter the forecast. Movement topology is reused within a search, only the best alternatives remain in memory, and the authoritative engine still handles reveals and validates the chosen command. Human playing strength is not yet calibrated.

There are no external AI services, model downloads, new runtime dependencies or AI API charges. Strategy receives a separate observation: hidden system designs/planets/rotations, face-down Explore outcomes, other sealed bid amounts, opponents' secret simultaneous choices, the random seed/state and unrevealed Event order are masked. Foresight exposes only the next two Events to its actual owner. The authoritative engine still validates and records the resulting command.

## Execution and table controls

Local computer turns run in short steps while the game is open, with a visible deciding message. Human action controls do not commit decisions for a computer seat. Views, history and Help remain available, and destroying/leaving the game cancels its timer. Closing a local game pauses all local execution until it is resumed.

Online turns execute on the server during authenticated game updates and accepted commands, independently of the host's browser. Each request applies at most 16 computer commands and saves the batch atomically, retrying conflicts rather than applying a move twice. Further batches run on subsequent room/saved-seat updates. When everyone is offline there is no continuous background AI process; any unfinished computer batch resumes on the next authenticated visit. Existing visible/hidden polling behaviour is retained.

A table pause stops automatic online moves. Computers do not request pauses, vote to remove humans or receive idle-removal clocks. Pause agreement and idle-removal votes use eligible human seats; the standard game still counts computer seats when deciding whether one player remains. Host controls pass to a remaining human rather than a computer. Private computer seat credentials/recovery keys are never issued.

## Validation

Coverage includes complete 2–7-seat games in both action modes, save/restore and exact replay, full live/async service games without a second browser, all 30 Event resolutions, all Tech acquisition decisions, the five-Tech action chain, Reserve recovery, hidden-information masking, room settings/security, pause and concurrent-update behaviour, and local automatic turns. Historical game checkpoints and the existing human-player suite remain the regression baseline. Broader strength tuning and real-device playtesting remain useful follow-up work.

## Comparison with strategy 1

The [recorded validation run](../tests/fixtures/computer-v2-validation.json) contains 128 synthetic matches on maps separate from the exploratory tuning maps. Each table contains one strategy-2 seat against strategy-1 seats, rotating the stronger seat through every position. Both action modes, Random/Family/Cunning/Economic Techs and Random/No Events are included. Joint victories split the win share. Every final state was replayed exactly. These are comparisons with the previous computer, not promises of performance against human players.

| Players | Games | Strategy-2 win share | Win rate | Mean score margin over strongest rival |
| --- | --- | --- | --- | --- |
| 2 | 16 | 14 | 87.5% | +4.13 |
| 3 | 24 | 20 | 83.3% | +1.96 |
| 4 | 32 | 20.5 | 64.1% | +1.94 |
| 7 | 56 | 42 | 75.0% | +1.89 |

Mean strategy decision time in that run was about 2.9 ms, with a 95th percentile of 16.2 ms on the development machine. These measurements include simple decisions as well as searches and do not establish production CPU limits or a phone performance guarantee. The search remains bounded and uses no external service.

Reproduce the full comparison after compiling with `npm run server:build`, then run `node scripts/benchmark-computer.mjs --validation --quiet`. Results are written under ignored `work/`; no live game service or player data is used. A smaller paired-map strength regression and concrete bidding/combat/Stall/final-round checks run in the standard test suite. The frozen previous opponent is test-only and is not shipped to browsers.
