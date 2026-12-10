# Computer opponents

Application v2.1.0 adds optional computer seats to the existing 2–7-player game. The game rules, engine version 1.4.0, schema 11 and existing human-only saves remain unchanged. Computers use ordinary recorded commands, so their moves appear in history, private administration, exports and replay.

## Choose opponents

- **Pass-and-play:** select Human or Computer beneath each player's name before starting. At least one seat must remain Human. Computer choices are saved with the game and continue after resuming it.
- **Live Online or Asynchronous Online:** the host chooses a Computer players count in the room settings. Computers fill that many of the total seats, are labelled in the roster, and are automatically ready. At least one seat remains available for a human. The host can change the count or remove a computer before starting; changing the roster clears human readiness for review.
- Online computers work with both normal and simultaneous actions. They respect the MOVE INTO/SETTLE/PRODUCE-before-ATTACK barrier. Computer control cannot be added to an existing game midway through play.

Human-only play is the default. This is a computer opponent playing the standard multiplayer rules, separate from a future bespoke solo mode.

## Strategy and privacy

This first strategy uses deterministic scoring of expansion, planet coverage, production, fleets, attack casualties, investment, Tech value and Event benefits. It handles bids, revealed-system orientation, Explore decisions, all Tech acquisition decisions, nested action effects and Reserve recovery. It aims to provide a useful playtesting opponent; its difficulty is not calibrated against human players yet.

There are no external AI services, model downloads, new runtime dependencies or AI API charges. Strategy receives a separate observation: hidden system designs/planets/rotations, face-down Explore outcomes, other sealed bid amounts, opponents' secret simultaneous choices, the random seed/state and unrevealed Event order are masked. Foresight exposes only the next two Events to its actual owner. The authoritative engine still validates and records the resulting command.

## Execution and table controls

Local computer turns run in short steps while the game is open, with a visible deciding message. Human action controls do not commit decisions for a computer seat. Views, history and Help remain available, and destroying/leaving the game cancels its timer. Closing a local game pauses all local execution until it is resumed.

Online turns execute on the server during authenticated game updates and accepted commands, independently of the host's browser. Each request applies at most 16 computer commands and saves the batch atomically, retrying conflicts rather than applying a move twice. Further batches run on subsequent room/saved-seat updates. When everyone is offline there is no continuous background AI process; any unfinished computer batch resumes on the next authenticated visit. Existing visible/hidden polling behaviour is retained.

A table pause stops automatic online moves. Computers do not request pauses, vote to remove humans or receive idle-removal clocks. Pause agreement and idle-removal votes use eligible human seats; the standard game still counts computer seats when deciding whether one player remains. Host controls pass to a remaining human rather than a computer. Private computer seat credentials/recovery keys are never issued.

## Validation

Coverage includes complete 2–7-seat games in both action modes, save/restore and exact replay, full live/async service games without a second browser, all 30 Event resolutions, all Tech acquisition decisions, the five-Tech action chain, Reserve recovery, hidden-information masking, room settings/security, pause and concurrent-update behaviour, and local automatic turns. Historical game checkpoints and the existing human-player suite remain the regression baseline. Broader strength tuning and real-device playtesting remain useful follow-up work.
