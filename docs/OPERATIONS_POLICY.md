# Confirmed launch operations policy

9 December 2026 · Accepted by the designer and saved with v2.0.0. Alert recipient supplied on 10 December 2026.

The values below are confirmed plans and service targets. Cleanup jobs, recovery guarantees, backups, monitoring and email delivery are not activated by recording the policy. Machine-readable record: [operations-policy.json](../catalog/operations-policy.json).

| Area | Confirmed choice | Current delivery status |
| --- | --- | --- |
| Main address | Use www.spaceforce.digital; redirect bare-domain document visits to it. | Implemented in v2. Existing apex API/asset requests remain usable for running clients. |
| Capacity | Initially load-test 10 simultaneous games, up to 70 players. | Test target accepted; production capacity has not been measured. |
| Live waiting rooms | Transfer an absent host's controls after 2 minutes; expire unattended waiting rooms after 30 minutes. | Cleanup/handover automation remains to implement. |
| Asynchronous waiting rooms | Remain available while players are offline; expire after 7 days without activity. | Offline directory/expiry refinement remains to implement. |
| Completed game records | Retain identifiable records for 12 months, then retain anonymised records for analysis. | Anonymisation/retention automation remains to implement. |
| Recovery | Target at most 1 hour of lost progress and restore service within 4 hours. Daily encrypted backups retained for 30 days. | Requires verified host capabilities, configuration and a restore rehearsal. These are not current guarantees. |
| Alerts | Email charlie@fictionontheweb.co.uk after 5 minutes of sustained unavailability or a backup failure. | Recipient confirmed. Monitoring/delivery setup remains outstanding; test email has not been sent. |

The owner input still unspecified is **the maximum monthly hosting and operations budget**. The managed Sites price/allowance and any enforceable spending limit still need provider confirmation. No paid provider or campaign service is added by recording the alert recipient. See [automation setup and remaining access](OPERATIONS_SETUP.md) for the email test and implementation requirements.

The waiting-room rules apply before a game starts. Live five-minute voting, agreed asynchronous response/grace windows, pause, resignation, delegation and last-player victory continue under their confirmed game policies. The cleanup plan does not automatically close or change active matches.

Publication-news consent/export/withdrawal and resolved-feedback retention remain in place. Personal tutorial work, wider real-device/accessibility review, capacity/recovery checks and Apple/Android apps remain separate milestones.

The v2 release is a code/build checkpoint with tagged downloads. It is not a snapshot of the live D1 database. Production records remain in the existing bound database, and runtime secrets stay in hosting configuration.
