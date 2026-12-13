# Reminders and asset handoffs

Reviewed 13 December 2026. Keep this checklist current as files and checks arrive. These are persistent project reminders, not scheduled notifications.

Review priorities and next steps: [REVIEW_CHECKLIST.md](REVIEW_CHECKLIST.md).

- [x] Save v3.0.0 as the base-game major checkpoint before expansion work. Keep expansion development/testing/balancing offline on a separate branch; integrate into the live version only when the designer requests it. See [EXPANSION_WORKFLOW.md](EXPANSION_WORKFLOW.md).

- [x] Implement private owner administration, game/settings/board/result inspection, release notes and safe exports; add explicit-consent newsletter collection/export/withdrawal and a managed on-site feedback inbox (9 December 2026). See [ADMINISTRATION.md](ADMINISTRATION.md).
- [x] Simplify Help to shortcuts, the enable checkbox, guide/export controls and feedback/subscribe options; use online-specific Foresight privacy wording.
- [ ] Owner-playtest ChatGPT admin sign-in, subscriber export/withdrawal and feedback review on desktop and phone. Agree campaign-provider and wider-launch retention/backup policies before sending news.

## From the designer

- [x] Apply [0.22](PLAYTEST_CHANGES_0.22.md): eight Events/five normal rounds for all new 4–7-player games, board target selection/double-confirm, face-up Explore reminders and original Migration settlement totals. Existing ten-card test saves retain their original schedule.

- [x] E04 confirmed 20 November 2026: Earth First overrides Disruptor when it targets an opponent home system, for the affected PLAN phase. The Tech and placement chooser warn about the ineffective target. See [0.21](PLAYTEST_CHANGES_0.21.md).

- [ ] Review interface bindings and responsive readability during playtests. Current rocket appearances are approved. P01–P05 and the pre-commit/no-reveal Undo rule are confirmed; these reviews do not block implementation.

- [ ] Share the **Tabletop Simulator Workshop URL** if convenient; the save ZIP has been received and parsed, so this is an optional additional reference.
- [x] **Rocket STL handoff closed (17 November 2026).** The designer approves the current rocket appearances; no STL files are required.

## Project work to retain

- [x] Add optional computer opponents for local pass-and-play and live/asynchronous online play, with both online action modes and preserved human-only defaults. See [computer players](COMPUTER_PLAYERS.md).
- [x] Upgrade to strategy 2 with joint round planning, useful Tech savings, improved bidding/combat/endgame decisions and a recorded 128-game comparison against the frozen first strategy.
- [x] Upgrade to strategy 3 with alternative action payloads, Tech-budget planning, complete combat targets and additional fairness/save-compatibility checks against the frozen previous opponent.
- [x] Add separately selectable Computer (easier) and Computer (harder), mixed online rooms, preserved legacy decisions and stronger public-information tactics.
- [x] Rename the controllers HAL and Skynet, deliver the reviewed exploration/asteroid tactics and retain the established seven-player policy. Add Normal/Symmetrical home setup, PLAY NOW against 1–6 computers (Human Player), and winner-colour confetti.
- [ ] Designer-playtest computer strength, tactical choices and readability on desktop and phone; difficulty against humans remains uncalibrated.

- [x] Save major local milestone v1.0.0: safe rules-query/layout efficiency improvements, unchanged functionality, older-save compatibility and a versioned release archive. See [the milestone guide](PLAYTEST_CHANGES_1.0.md).
- [x] Add [Apple iOS/iPadOS and Android apps](MOBILE_APPS.md) to the specification with shared-service cross-play and a separate delivery milestone.
- [x] Implement v1.1 live and asynchronous normal-turn multiplayer: public/private rooms, protected seats, durable/private state, recovery and confirmed dropout handling. See [online play](ONLINE_PLAY.md).
- [ ] Deliver the mobile apps after the shared service is stable. Before store testing, arrange store accounts/signing ownership, supported OS/device evidence, app assets, support/privacy URLs and optional push configuration. Keep signing secrets outside Git.

- [x] Apply [0.21](PLAYTEST_CHANGES_0.21.md): Event completion/selector summaries, sorted and committed Vorsprung claims, affordable Sabotage defaults, Turtling defaults, action-specific Event reminders and the five text updates.

- [x] Designer reports all 30 Techs seem to work as intended in local playtesting (17 November 2026). Keep v0.19 as the reviewed baseline; combined Event interactions and formal browser/device checks remain outstanding.
- [x] Implement all 30 Events and sealed bidding in local normal-turn play, retaining simpler Events and adding three disjoint ten-card test scenarios. See [the 0.20 guide](PLAYTEST_CHANGES_0.20.md).

- [x] Build local Board/Techs/Event/Actions and Supply/Player Aid navigation with persistent Reserve/Credits, touch camera/view gestures, and desktop shortcuts.
- [x] Implement all seven designer playtest batches, including Status history/S, compact legal-chip rings, explicit PLAN confirmation, Explore pauses/redistribution, Reserve warnings, allocation balancing and final-state views. See the [0.15 checklist](PLAYTEST_CHANGES_0.15.md).
- [x] Add ten more Techs and selectable displays, with the R01 starting-Tech scenario, nested free-action checkpoints, shared Arcologies space, Patrol protection, Research Lab prices and Strategic Stall. The subsequent release completes all thirty Tech effects.
- [x] Implement the last ten Techs, printed/random displays, before/after previews and results scrolling. Foresight is available in a labelled nonstandard test and excluded with legal replacement from normal simpler Events.
- [x] Apply [0.19](PLAYTEST_CHANGES_0.19.md): global hex-background layer, supply-summary reset/invested counts, board tap/click orientation and revised black-hole result text.
- [x] Apply [0.18](PLAYTEST_CHANGES_0.18.md): vertical Foresight heading, active-player-only Reserve interruptions and automatic failed rival gifts; retain distinct confirmation/recovery dialogs.
- [x] Apply the [0.17 corrections](PLAYTEST_CHANGES_0.17.md): fixed Mercenaries/Rapid Advance order, Insurance eligibility/home rewards, Flexible economy subheading and Go back warnings, and Sabotage wording/payment.
- [x] C01–C04 confirmed by the designer; record them with R01–R08 in the rules catalogue.
- [x] Implement home double-click/double-tap, inline Foresight/Flexible Economy, resumable Reserve-limited effects, Filibuster stack-position labels, Sabotage contrast/X reset/minimum payment and corrected Death Sun groups. See [the 0.16 guide](PLAYTEST_CHANGES_0.16.md).
- [ ] Designer-playtest combined Tech/Event interactions in online rooms and simultaneous mode. The three test scenarios are retired from new-game setup at the designer’s request.
- [x] Designer completed phone playtesting, following desktop testing (30 November 2026). Device/browser and detailed coverage were not specified.
- [ ] Complete broader browser/device, accessibility and multiplayer recovery checks; the initial phone check is now done. See [phone instructions](PHONE_TESTING.md) and [validation](PROTOTYPE.md#validation).
- [x] Implement the confirmed five-minute majority-removal core with reviewed phase handling, skipped turns, audit records, and automatic last-player victory.

- [ ] Complete the personal first-play tutorial in [TUTORIAL.md](TUTORIAL.md). An initial skippable/replayable local phase guide is implemented. Reminder issue #1 stays closed; per-seat progress and later multiplayer teaching remain outstanding.
- [x] Implement [asynchronous normal turns](ASYNCHRONOUS_PLAY.md) with protected resume, catch-up history and the confirmed 24-hour response plus 24-hour grace default; hosts may choose 12/24/48/72 response hours. Live five-minute inactivity does not apply.
- [x] Build the public/private normal-turn lobby with reviewed readiness/settings, protected seats and fair reconnect handling.
- [x] Implement selectable simultaneous actions, default for all new online rooms, with 4+ guidance and normal-turn choice.
- [ ] Playtest simultaneous privacy/direct-resolution/attack-barrier/Tech-chain/dropout behaviour on separate devices.
- [ ] Add directory filters, absent-host handover and stale-room expiry.
- [x] Prepare optimised, self-hosted component artwork from the supplied PDFs and card/Mirror updates, with the approved SVG rockets. Archiving the remote original art/models linked by TTS remains optional; the received ZIP contains a preview rather than those linked originals.

- [x] Prepare web assets and centre anchors from `13th hex.pdf`: **Asimov only for six players, Adams only for seven**. The supplied Asimov artwork replaces the old blank-hex task.
- [ ] Archive the original `SPACE FORCE.png` binary and prepare an optimised web copy when it is available to the asset pipeline. Its supplied appearance is already recorded as the cover reference.
- [x] Build seven approved rocket silhouettes and matching chip faces/rim motifs, anchored to printed suns and matching receiving cutouts. Orange, a twin-pod silhouette and a triangular rim pattern are accepted for player seven.
- [x] Designer approves current rocket silhouettes; close STL verification. Continue chip/board readability and proportions checks on real devices.

- [x] Implement and test complete local normal-turn Family/simpler-Events games, including all ten Family Techs, scoring, draft Undo, autosave/resume and deterministic record export.
- [x] Prepare 85 optimised self-hosted PDF assets, including both aid faces, Economy/Planet Nine tokens circular black-hole artwork and the original asteroid-belt/warp feature tokens. Archive of the original inline PNG remains outstanding.

## Recorded and settled

- [x] Dropout P02–P05 confirmed, including stack-token removal and decisions made on behalf of the removed player.
- [x] Undo restricted to uncommitted moves with no hidden-information reveal.
- [x] Five views specified, including Actions and a shared Player Aid displaying both faces.

- [x] Designer confirmed five-minute idle removal approved by a majority of the other active players; removed players skip remaining turns and a sole remaining participant wins.
- [x] Recorded five-view navigation, phone gestures, desktop shortcuts, and visible Reserve/Credits requirements.

- [x] Received and inspected `Re__Space_Force_TTS_changes.zip`: save JSON, preview, component inventory, and embedded table-control Lua.
- [x] Tutorial requirements incorporated into [TUTORIAL.md](TUTORIAL.md); reminder [issue #1](https://github.com/charlie-fish/space-force/issues/1) superseded and closed at the designer's request.
- [x] Recorded public/private lobby scope and the recommendation for simultaneous play at four or more players.

- [x] `SPACE FORCE.png` received as an inline visual reference for the front cover.
- [x] **Normal turns first**, then the selectable simultaneous-actions variant.
- [x] Increased scope to **seven players**: 280 rockets, 28 action chips, seven action boards, and one shared two-sided player aid. Each board has four chip-receiving indentations.
- [x] Designer confirmed the original twelve system hexes are the latest versions.
- [x] Received `13th hex.pdf` with Adams on the left and Asimov on the right; replaced the blank-centre placeholder with the count-specific named systems.
- [x] Hidden systems exclude unused home designs.
- [x] R01–R08 resolved and the Prophecy/asteroid-warp edge cases recorded.

The outstanding file handoffs do not block rules-engine development using the approved rocket artwork and recorded rulings. Check and update this list during subsequent project iterations.

## 7 December card artwork update

- [x] Receive `Updated card graphics.zip` containing the nine original v1.81 PNGs: Rapid Advance, Insurance, Multicultural Tension, Spacetime Rip, Vorsprung, Migration, Hive Mind, El Mayarah and Alliance.
- [x] Import the supplied artwork without pixel changes, prepare the v1.3 release with the two-system Migration effect, and preserve the other eight effects. See [the release guide](PLAYTEST_CHANGES_1.3.md).

- [x] Apply the v1.4 lobby introduction/video/shortcut/readiness changes and remove simultaneous dependency declarations and group review. See [the current guide](PLAYTEST_CHANGES_1.4.md).

- [x] Update new asynchronous room choices to 12/24/48/72 hours, default 24 hours (8 December 2026). Existing room agreements and the 24-hour grace default are preserved.
- [x] Apply and check the main-domain IONOS A/TXT entries and remove the old AAAA website record (8 December 2026).
- [x] Validate the www CNAME/TXT entries, activate HTTPS at https://www.spaceforce.digital, enable public access and verify anonymous page/API responses (8 December 2026).
- [x] Confirm both domains and certificates active on 9 December 2026; use www as the primary address with v2 document redirects.
- [ ] Confirm the current Sites hosting allowance, prices and operational limits before making capacity or cost promises; see [HOSTING_STATUS.md](HOSTING_STATUS.md).

- [x] Save major checkpoint v2.0.0 and record accepted launch defaults in [OPERATIONS_POLICY.md](OPERATIONS_POLICY.md). Capacity/recovery verification and operations automation remain future work.
- [x] Record charlie@fictionontheweb.co.uk as the operational-alert recipient (10 December 2026).
- [ ] Configure an outgoing email service and send the requested test email. No email provider/account is connected; the message is pending. Remaining budget/access requirements and the prepared test are in [OPERATIONS_SETUP.md](OPERATIONS_SETUP.md).
