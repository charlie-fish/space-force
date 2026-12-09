# Private administration and community controls

9 December 2026 · Application 2.0.0; compatible game engine 1.4.0. Deployment identity is the Git commit.

## Owner access

Open **https://www.spaceforce.digital/admin/** and select **Sign in with ChatGPT**, using the ChatGPT account that owns this Site. If sign-in returns to the lobby, select **Administration** in its footer. The public game remains open to guests. The admin page is a separate small bundle; its APIs and exports require owner authorisation on every request.

Hosted access uses the identity headers supplied by Sites after sign-in and the verified owner's email configured as a production secret. An anonymous request is rejected with 401 and a different signed-in account with 403, before database access. Client-supplied identity headers must be stripped/replaced by the trusted Sites dispatch layer. The standalone Node adapter never trusts those headers.

## Available sections

| Section | Controls |
| --- | --- |
| Games | Filter by activity date, ID/player, status, player count, live/asynchronous format and engine release. Inspect stored settings, timestamps, scores, winner/end reason, system positions/orientations, ships/settlements/stacks/features, private setup and accepted history. Download summaries as CSV or the complete private game record as JSON. |
| Subscribers | Review consent evidence and status, export active consented addresses as CSV, withdraw an address or delete its email details. Withdrawn/deleted addresses are suppressed and cannot be reactivated by the public form. |
| Feedback | Read site-submitted messages, category, optional reply address and game reference. Set New/Reviewing/Resolved, maintain private notes, export or delete. |
| Change log | Read the committed release notes with a link to the exact deployed Git commit. |
| Admin audit | Review inspections, sensitive exports, subscriber changes, feedback changes/deletions and expiry. Personal message/email content is not duplicated into this audit. |

CSV downloads collect all matching rows in bounded batches. Game, subscriber and feedback data remains private and responses use `no-store`. Spreadsheet formulas in user-entered cells are neutralised. Complete game JSON includes private deck/setup/history but excludes seat credentials, recovery hashes and unsubscribe credentials.

Finished games show **Final scores**; active games show **Provisional position scores**. Last-player victory retains its explicit end reason and actual winner rather than inferring a winner from position points. Empty closed rooms are not marked as completed games. New records preserve start/end timestamps and the application commit used to start the game. Older records retain the data that was actually stored; missing commit information is labelled, not invented.

Online room records already in D1 appear automatically. Historical local pass-and-play games remain on the original device; they were never uploaded to the online service. Their local Game record export still works.

## Publication-news consent

The designer confirmed **explicit consent with CSV export now**, without confirmation emails. The form is initially collapsed, has an unticked required consent choice and names Charlie Fish/contact/purpose. The server validates the current wording version and records the timestamp, source and exact wording. Email ownership is not verified and the export states this explicitly. There is no campaign sender or third-party mailing integration in this milestone.

On a new subscription the page displays a private withdrawal link. Its key is in the URL fragment, not a query parameter; withdrawal requires pressing the button and sending a same-origin POST. The database stores only its hash. Duplicate requests receive the same generic response and cannot replace an existing withdrawal key or reactivate a withdrawn address. Existing subscribers should retain their original link or email Charlie. This avoids exposing whether a particular address is already subscribed.

Withdrawal removes the plaintext email and retains minimal status/consent evidence plus a keyed suppression hash. Deleting email details also clears the wording/source while preserving suppression. Never rotate `COMMUNITY_SECRET` without a suppression-hash migration plan. Public signup and feedback writes are bounded and rate limited, include a honeypot, and reject cross-origin submissions.

The [privacy notice](https://www.spaceforce.digital/privacy/) describes purposes, providers, retention and rights/contact. Resolved feedback expires after 12 months when the admin inbox is next used; no separate background schedule is added. Game history remains retained for the playtest. A wider launch still needs the owner's final retention, backup/restore and operational policies.

## Feedback and Help

The lobby footer's **Feedback** link sits between Privacy and Administration and opens `mailto:charlie@fictionontheweb.co.uk` with subject **Feedback: Space Force Digital**. That email is handled by the player's email app and Charlie's mailbox; it is not automatically imported. The lobby keeps only the subscription form under its introduction.

Help retains the on-site feedback form and subscription controls after the shortcuts and guide/export buttons, without a Feedback email button. The on-site form sends directly to the private administration inbox, with no marketing consent implied. Opening or expanding these controls makes no requests. Foresight uses private-view wording online; only local pass-and-play shows the device-handover reminder.

## Deployment and local operation

The Site keeps its existing ID, public audience and D1 binding. `0003_administration.sql` adds the subscriber, feedback and admin-audit tables and indexes; it does not replace existing rooms or credentials. Runtime requests never create schema. The release notes/commit are embedded in the Worker at build time. Administration, privacy and unsubscribe pages are built separately from the game entry; there is no added runtime framework or speculative fetch.

For a standalone Node deployment, configure `ADMIN_TOKEN` to a securely generated random value of at least 32 characters and set `COMMUNITY_SECRET` to a separate persistent random value of at least 32 characters. Keep them outside Git. Open `/admin/`, expand Self-hosted server access and enter the operator token. It is kept in page memory only. Use HTTPS and `PUBLIC_ORIGIN` behind a reverse proxy. The hosted Site instead uses Sites sign-in and `ADMIN_OWNER_EMAIL`; it does not accept this local operator token.

Verification covers owner/foreign/anonymous access, same-origin writes, consent/duplicate/suppression/withdrawal, paged safe CSVs, feedback review/deletion/expiry, private stored game snapshots and score labels, hostile text, nested contact forms, Help ordering, local/online Foresight wording and actual Worker/D1 integration. Real-browser/phone confirmation of sign-in, mail-app handoff and email submission remains a manual playtest.
