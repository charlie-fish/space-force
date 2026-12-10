# Designer review and next steps

9 December 2026 · v2.0.0 saved major milestone

Phone playtesting was completed by the designer on 30 November 2026, following desktop testing. The specific device/browser and test coverage have not been recorded.

## Check now

- [ ] Use [the online play guide](ONLINE_PLAY.md) to create a private live room and an asynchronous room from separate devices. Check invitations, public waiting discovery, Ready/settings resets and correct setup for the actual count.
- [ ] Confirm new-game options are Random/printed Tech presets and Random/No Events, with no test scenarios and a blank local map code.
- [ ] Play complete two-player and seven-player games, including Tech/Event combinations and sealed bidding in different submission orders. Verify the agreed round counts and final scores/views.
- [x] Designer has tested the game on a phone (30 November 2026).
- [ ] Complete the wider browser/device and accessibility matrix, including phone sleep, refresh during a decision and reconnect. See [phone instructions](PHONE_TESTING.md).
- [ ] Resume one protected seat in another browser using its private recovery key. Never include that key in feedback. Verify private bids and Foresight from each player's perspective.
- [ ] Exercise live warning/removal, resignation, delegated mandatory choices, unresolved stack-token removal and last-player victory. Async defaults are confirmed at 24 hours plus 24 hours grace; closing/reopening must not extend the deadline.
- [ ] Check catch-up history and inspect all five views while another player acts. Report the room format, player count, round/decision and observed behaviour.

Code and current guide: [repository branch](https://github.com/charlie-fish/space-force/tree/prototype/normal-turns), [pull request #2](https://github.com/charlie-fish/space-force/pull/2), [change log](../CHANGELOG.md), [implemented scope](PROTOTYPE.md).

## Outstanding reminders

- Rocket STLs are closed; current rocket appearances are approved.
- The TTS ZIP was received and inspected. The Workshop URL is an optional extra reference; its linked remote art/models may still need archiving.
- Archive the original cover PNG binary when available; its supplied appearance is already used as the cover reference.
- Complete the personal first-play tutorial. Its specification is incorporated and reminder issue #1 remains closed.
- Newsletter consent, controller/contact, privacy notice, export and withdrawal/deletion are implemented. The launch defaults are accepted in [OPERATIONS_POLICY.md](OPERATIONS_POLICY.md), and the alert recipient is confirmed. Budget, service access and operations automation/verification remain outstanding; see [automation setup](OPERATIONS_SETUP.md). Before mobile publication, arrange store/signing ownership and support/privacy details.
- Rehearse backups/restores and decide server monitoring, retention and stale-room/absent-host cleanup before broad launch.

## Following implementation

1. Playtest [simultaneous actions](PLAYTEST_CHANGES_1.4.md), now default online: secret token/slot choices, direct reveal-to-resolution, independent action details, the non-ATTACK/ATTACK barrier, nested Tech chains and removal during each step. Normal turns remain selectable. Complete the multi-device group/recovery checks.
2. Review [the delivered owner administration](ADMINISTRATION.md): stored game/audit/results records, feedback review and separate consented news export/withdrawal. Verify owner sign-in and exports on desktop and phone.
3. Finish personal teaching/accessibility and production operations, then deliver Apple/Android apps using the shared service.

The detailed ongoing list is [REMINDERS.md](REMINDERS.md); the delivery plan is [NEXT_PHASE.md](NEXT_PHASE.md). No additional rule interpretation or STL handoff blocks the next phase.
