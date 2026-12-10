# Hosting, limits and billing

Verified 9 December 2026.

## Current arrangement

- **IONOS:** domain registration, DNS and the existing email DNS records.
- **ChatGPT/OpenAI Sites:** managed publication, domain connections, access settings and HTTPS provisioning.
- **Cloudflare Workers:** the deployed game server and self-hosted browser assets.
- **Cloudflare D1:** persistent online room, game, command, receipt and result records through the DB binding in .openai/hosting.json.
- **GitHub:** source code and version history.

The production game is separate from the development Cloud computer. It does not require the developer's or player's computer to keep a server running. No separate IONOS web-hosting package is needed for this arrangement.

Public access is enabled. https://www.spaceforce.digital serves the page and /api/health anonymously. Individual room operations still require the game’s private seat credential; an anonymous protected-room request returns 401. Both domains now have active HTTPS. Bare-domain documents redirect to www in v2; see [the domain status](DOMAIN_SETUP.md).

The [owner area](ADMINISTRATION.md) uses Sites sign-in and a server-side owner allowlist. Its game inspection, newsletter/feedback tables, exports and audit use the same Worker/D1 deployment. Signup records explicit consent for CSV export; no email provider or campaigns are enabled. Administration is loaded only when visited and does not poll in the background.

## Limits that can be verified

Cloudflare Workers have a 128 MB memory limit per running isolate, shared by requests in that isolate. Execution, request, database-read/write and storage limits also apply and vary by plan. The exact allowance allocated to this managed Sites project is not exposed in the available metadata; direct Cloudflare Free/Paid quotas must not be presented as this Site's quota.

The game supports two to seven players per room. The number of simultaneous rooms the service can comfortably support has not been established by a production load test. Visible live clients check for updates approximately every two seconds and asynchronous clients every ten seconds. Hidden live tabs reduce to a 20-second heartbeat; hidden asynchronous tabs stop polling. Local play makes no online API requests. Conditional responses skip board projection when unchanged, but still authenticate and check room/presence/deadline data; they do not establish a billing exemption.

Content-stamped artwork can stay cached for a year, with a new URL generated automatically when the file changes. Known crawler user agents are rejected, robots directives discourage indexing, and unknown scanner/framework routes return early without D1 access. These measures reduce avoidable work; they cannot prevent a request reaching the hosting edge or stop bots that conceal their identity. See [performance behaviour](PERFORMANCE.md).

The runtime handles requests on demand; arbitrary long-running server processes and local-file persistence are not part of this deployment. Persistent state is in D1. The designer accepted [the operational targets](OPERATIONS_POLICY.md). Backup/restore rehearsal, capacity measurements, monitoring and retention/cleanup automation remain release work. The alert recipient is charlie@fictionontheweb.co.uk; the budget and service access described in [automation setup](OPERATIONS_SETUP.md) remain outstanding.

## What can be said about costs

The IONOS domain has its own renewal charge under the owner's contract. The current hosting is managed through Sites. The connected Site tools expose no hosting tariff, account usage allowance, spending cap or billing statement. It is therefore not possible to verify a monthly Sites hosting price or promise that public traffic is free or unlimited. Confirm the applicable OpenAI/ChatGPT Sites terms and billing allowance before wider public launch.

For a **separate Cloudflare account owned directly by the game publisher**, Cloudflare's published Workers Paid plan has a minimum of **US$5 per account per month**, with usage charges beyond included allowances; database billing has its own included usage and overage rules. This is reference pricing for a possible direct deployment, not a statement of the current managed Sites bill. Moving the application and existing records would be a separate planned deployment/migration.

## Provider references

- [Cloudflare Workers limits](https://developers.cloudflare.com/workers/platform/limits/)
- [Cloudflare Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/)
- [Cloudflare D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/)

The official Cloudflare documentation source was checked through the cloudflare/cloudflare-docs production branch when the documentation website rejected automated requests. Those public provider prices do not establish Sites-specific billing terms.
