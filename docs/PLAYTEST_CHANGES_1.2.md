# v1.2 — Simultaneous online actions

**Superseded flow:** v1.4 removes dependency declarations and the shared review step. See [the current guide](PLAYTEST_CHANGES_1.4.md). The v1.2 behaviour below is retained as release history.

30 November 2026 · updated 6 December 2026 for v1.2.1

New Live Online and Asynchronous Online rooms default to **Simultaneous actions**. Choose **Normal turns** before creating/readying a room to use the original flow. Existing rooms retain their selected action mode. The v1.2.1 timing update applies to unstarted ATTACK actions while preserving previously committed history. Local pass-and-play remains normal turns.

## Playing a simultaneous turn

1. PLAN normally. During ACTIONS, each player with a top token selects a stack and unused slot, then **Lock secret choice**. Only token/slot choices are secret; the interface shows who has locked without exposing their choice.
2. Reveal everyone's choices together. Tokens are removed and slots reserved. Review the group; choose **Ready to act** or **Declare dependency**. Flexibility's beneficiary may choose the actual performed action publicly here.
3. With no dependency, MOVE INTO, SETTLE and PRODUCE resolve in parallel, including every nested Tech, Explore and Reserve decision. Once they all finish, ATTACK players resolve in parallel. Attackers see a waiting message and their response clocks start when they are allowed to act. Other players' updates preserve your uncommitted draft.
4. A dependency puts the entire group in **MOVE INTO, SETTLE, PRODUCE, ATTACK** order, with ties in current player order. Finish each action's entire effect chain before the next ordered participant. Any participant may declare before the first action starts, including after pressing Ready.
5. The next shared turn begins after all participating actions finish. Newly exposed tokens wait until then. Insurance rewards blocked owners once per shared turn while their tokens remain, in player order before the secret-selection step. ECONOMY is unchanged.

Gravity Drive and Cyber Attack are excluded. If a preset contains an excluded Tech, replace it with a random distinct legal printed-value-2/3 Tech. The market remains ten cards. The Event deck still has ten cards for 2–3 players or eight for 4–7. No Events also excludes Foresight, as before.

## Check together

- Use separate devices, including a phone, for both live and asynchronous rooms. Check that each can select without waiting for the others, and that another browser cannot see a locked system/slot before reveal.
- With several MOVE INTO/SETTLE/PRODUCE and ATTACK choices, check that only the first group can act initially. Complete a nested Tech/Explore chain; all attackers should then receive their turn together. Also test an all-ATTACK group, which should be immediately available.
- Declare a dependency after another player presses Ready. Check the whole group follows action order and player-order ties, including Tech chains, and cannot declare after effects start.
- Test concurrent settlement/movement decisions that affect the same location, plus the Population Explosion/Government Incentives/Frontier Pioneer/Rapid Advance/Spice chain. The server revalidates against the current public board; refresh an invalidated draft.
- Leave/recover at secret choice, review, orientation, Explore and Reserve decisions. Verify clocks persist, pauses freeze them, removed players' unstarted choices skip and necessary pending decisions pass to the next active player.
- Finish a game; check final scores, all five final views and the exported replay. Compare a normal-turn room and an existing saved game.

Automated checks cover all player counts and replay, seven-seat atomic submissions/privacy, both pacing modes, dependency order, nested-chain isolation, delegation, Insurance and independent interface drafts. DOM/HTTP checks do not replace the real-device visual/gesture matrix. Administration, feedback, consented news export and the personal tutorial remain tracked in [the next-phase plan](NEXT_PHASE.md).

## Efficiency and compatibility

The engine makes one authoritative copy per accepted command and stores each in-flight action's small continuation separately. Read-only actor views reuse shared board/history data. Online projection removes private frames before serialization and copies players once. Polling renders once and preserves an unchanged decision's draft; priority comparisons avoid repeated player-order array allocation. There are no new runtime dependencies or asset downloads. Existing normal-turn histories keep their rules, scores and exact replay through the version update.
