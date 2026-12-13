# Backup, monitoring and cleanup setup

Rechecked 13 December 2026. The [confirmed policy](OPERATIONS_POLICY.md) supplies the timing, retention and recovery targets. No further game-rule decisions are needed to start implementation.

The alert recipient is **charlie@fictionontheweb.co.uk**. The live Site currently has only its owner-access and community-protection secrets configured. No outgoing-mail service is configured and no email account is connected, so the requested test email has **not been sent**. The alert address in the policy records a destination; it does not activate email delivery.

The 13 December Site inspection still listed only those two production secrets and no linked scheduled automations. Managed-host backup capabilities and a complete restore path have not been verified; absence of application jobs does not establish what backups the hosting provider may hold.

## Remaining owner input and access

| Item | What is needed | Suggested arrangement |
| --- | --- | --- |
| Spending limit | Maximum monthly budget in GBP for hosting, backup storage, monitoring and email; include any providers already paid for. | Choose services within that ceiling after checking the current managed hosting allowance. No provider price or spending cap is promised. |
| Outgoing email | An email service account with an HTTPS sending API, its restricted API key stored as a hosting secret, and a verified sender/domain. | Use a transactional provider such as Resend, with a proposed sender of alerts@spaceforce.digital. Domain verification may require additional IONOS DNS records. Keep the existing mailbox and mail DNS working. No newsletter campaign service is implied. |
| Backup storage | An owner-controlled destination, limited write/read credentials and a separately held encryption/recovery key. | An encrypted backup copy in an object-storage bucket, such as R2 or S3, with daily copies retained for 30 days. Prefer a separate failure/security boundary where feasible; exact provider, region and access depend on the budget. |
| Unattended operations | Supported access for consistent database backup/export and restoration, a reliable scheduler, and an independent uptime monitor. | Verify the managed Sites controls first. If they do not provide the necessary controls, use an owner-controlled service or deployment with scoped management access. The currently available Site tools expose paged database inspection, not a verified complete backup/restore facility. |

Provide credentials through the provider connection or secret settings, not in chat or Git. Existing administration and community secrets must be preserved; especially do not rotate the subscriber-suppression secret as part of setup. The alert mailbox can receive messages without giving the application permission to send them.

## Implementation and verification

- Monitor from outside the game service so an outage can still generate email. Use bounded health checks, alert after five minutes of sustained failure and avoid duplicate alerts. Verify both failure and recovery delivery without deliberately taking the live game offline.
- Meet the one-hour progress-loss target with verified point-in-time recovery or consistent backups at least hourly; daily snapshots alone cannot meet that target. Keep encrypted daily copies for 30 days. Test restoring into an isolated database and verify rooms, games, commands, results, subscribers, suppression records and feedback before claiming the four-hour restoration target is achievable. Include a secure recovery plan for required runtime secrets.
- Run cleanup in bounded, resumable jobs: absent-host handover after two minutes, unattended live waiting-room expiry after 30 minutes, asynchronous waiting-room expiry after seven inactive days, and completed-game anonymisation after 12 months. Preserve active games and apply the existing in-game removal/voting rules. Review replay, command, receipt and audit data as well as display names so retained records do not still identify players.
- Extend the existing resolved-feedback expiry to unattended maintenance. Define how deletion and withdrawal records are reapplied after a backup restoration so old personal data is not silently restored to active use.
- Record the last successful job/backup, failures and restore checks in private administration. Do not expose subscriber data, seat credentials, storage keys or encryption keys in monitoring or alert messages.

No paid service, scheduler or automatic deletion job has been activated by this setup record. Capacity and recovery remain targets until verified.

## Prepared test email

Send once through the configured alert sender, then record provider acceptance separately from confirmed inbox delivery:

- **To:** charlie@fictionontheweb.co.uk
- **Subject:** Space Force Digital — test alert
- **Body:** This is the requested test of Space Force Digital operational email delivery. No outage or backup failure is being reported. Receiving this message verifies the email route only; backup, monitoring and cleanup automation will be confirmed separately once implemented and tested.
