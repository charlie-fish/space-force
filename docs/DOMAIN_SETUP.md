# Connecting spaceforce.digital

Updated 8 December 2026. The owner has applied the main-domain DNS settings. A public resolver now returns the correct two A records, no old AAAA record, and matching verification TXT records. Other resolvers still have the previous IONOS website addresses cached. The host has accepted the main hostname; its HTTPS certificate is still pending validation. The current playtest address continues to serve the game.

## Hosting arrangement

Keep the domain registration and DNS at IONOS. The existing Sites host already runs the game, multiplayer server and persistent database; it supports this custom domain. This setup does not require an IONOS website-builder, WordPress, web-hosting or VPS package. Domain renewal remains with IONOS; hosting usage and billing remain with the current host/plan. This guide does not quote an unverified hosting price.

GitHub keeps the source code and version history. The hosted server and database keep online games available between visits; copying index.html into a basic static hosting package is insufficient for online multiplayer. HTTPS/certificate provisioning is managed by the current host after domain verification.

## IONOS steps

1. Sign in to IONOS, open **Domains & SSL**, select **spaceforce.digital**, and open **DNS** from its Actions menu. Keep its current IONOS nameservers.
2. Replace the main-domain website A record pointing to **217.160.0.223** with the two A records below. For the main domain, IONOS may show `@` or allow the Host name field to be empty.
3. Remove the old main-domain AAAA website record pointing to **2001:8d8:100f:f000::200**. Leaving that old IPv6 destination would send some visitors to the previous site. No replacement AAAA record has been supplied by the new host.
4. Add the two TXT records below, keeping the text exactly as shown. IONOS appends `.spaceforce.digital` to the Host name, so use the short labels in this table. The full names are `_openai-site-verification.spaceforce.digital` and `_cf-custom-hostname.spaceforce.digital`.

| Type | Host name | Value / Points to |
| --- | --- | --- |
| A | `@` | `162.159.143.30` |
| A | `@` | `172.66.3.26` |
| TXT | `_openai-site-verification` | `openai-site-verification=gT4cjPDRVp57BfTWOZPzX9rMYOpy3ZQACYsHdoWOfWQ` |
| TXT | `_cf-custom-hostname` | `f7697d74-cff1-4fec-ba9f-8f05e5c101d6` |

These TXT values are public DNS verification records. Leave unrelated DNS entries in place. In particular, the existing **mx00.ionos.co.uk** and **mx01.ionos.co.uk** MX records are for email, as are any existing mail verification/SPF/DKIM records.

5. Save the records and allow time for DNS updates. Send “DNS updated” in the project chat so the connection and HTTPS certificate can be checked using the Site's domain status. If the certificate provider supplies additional validation entries, those will be shown at that check. After activation, open **https://spaceforce.digital** and test room creation, invitations and recovery there.

## Access and existing games

The Site currently allows only its owner account. Choose tester or public access separately before inviting other people. A private room code controls joining that game; it does not grant access through the hosting platform's audience restriction.

The same hosted database retains existing online games. Browser seat credentials are stored separately for each web address, so copy a seat's **private recovery key** before switching from the playtest address to the new domain. Resume with that key at the new address. Keep recovery keys private; invitations are for empty seats.

## Completing www.spaceforce.digital

The owner also added an A record for www. A separate www connection is now prepared on the same host. Replace that www A record with the CNAME below and add its two verification TXT records. Keep the existing main-domain A/TXT and email records. The TXT hostnames here end in .www; IONOS appends .spaceforce.digital.

| Type | Host name | Value / Points to |
| --- | --- | --- |
| CNAME | `www` | `custom-domains.chatgpt.site.` |
| TXT | `_openai-site-verification.www` | `openai-site-verification=0z1nCx6Fi8YvLo1Hjlw34sFf8unDKP3YRzBrbNNwzzs` |
| TXT | `_cf-custom-hostname.www` | `544e4be6-6dd7-49a4-b495-d308502967ae` |

The www connection and certificate remain pending until these DNS entries are applied and verified. The main-domain DNS needs no further correction based on the screenshot and fresh public DNS results. Allow cached old answers to expire before interpreting an old website or connection error as a configuration failure.

## Official IONOS instructions

- [Open and manage DNS settings](https://www.ionos.co.uk/help/domains/dns-settings/)
- [Change A/AAAA website records](https://www.ionos.co.uk/help/domains/configuring-your-ip-address/changing-a-domains-ipv4ipv6-address-aaaaa-record/)
- [Manage TXT records](https://www.ionos.co.uk/help/domains/configuring-txt-and-srv-records/managing-txt-records/)

