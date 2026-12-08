# Connecting spaceforce.digital

Updated 8 December 2026. All main-domain and www DNS entries now match the required values, including the complete verification TXT records. Public access is enabled. **https://www.spaceforce.digital** has an active certificate and serves both the game page and API health check anonymously. The bare **spaceforce.digital** hostname is accepted by the host, but its certificate remains pending validation. A public resolver still has the old IONOS IPv6 address cached; another already returns no AAAA record. No further DNS edits are indicated by the current checks.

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

Public access was enabled on 8 December 2026. Visitors can open the game without a ChatGPT sign-in. Individual rooms and seats retain the game server’s authentication: public hosting does not grant control of an occupied seat or expose private room state. Anonymous requests to a protected room endpoint return 401. Owner administration still needs its own protected implementation when that milestone is built.

The same hosted database retains existing online games. Browser seat credentials are stored separately for each web address, so copy a seat's **private recovery key** before switching from the playtest address to the new domain. Resume with that key at the new address. Keep recovery keys private; invitations are for empty seats.

## Completing www.spaceforce.digital

The www CNAME and its two TXT verification entries have been applied and validated. Its hosting connection and HTTPS certificate are active. The records below are retained for reference. The TXT hostnames end in .www; IONOS appends .spaceforce.digital.

| Type | Host name | Value / Points to |
| --- | --- | --- |
| CNAME | `www` | `custom-domains.chatgpt.site.` |
| TXT | `_openai-site-verification.www` | `openai-site-verification=0z1nCx6Fi8YvLo1Hjlw34sFf8unDKP3YRzBrbNNwzzs` |
| TXT | `_cf-custom-hostname.www` | `544e4be6-6dd7-49a4-b495-d308502967ae` |

## TTL and the remaining certificate check

A TTL of one hour (3600 seconds) is a normal choice. It lets DNS services cache each answer for up to an hour before requesting a fresh copy. Existing cached answers keep their original expiry even if a record is changed or deleted.

The bare domain's ERR_SSL_VERSION_OR_CIPHER_MISMATCH is consistent with its certificate still showing pending_validation at the host. Refreshing the host's validation has not yet produced an active certificate. There is no extra certificate-validation DNS record to add in the current host response. Use https://www.spaceforce.digital while cached answers expire and certificate issuance completes. Do not reset correct records or regenerate the domain verification codes as a workaround. If issuance remains pending after DNS caches have cleared, the hosting provider needs to investigate the certificate order.

See [hosting limits and billing](HOSTING_STATUS.md) for the verified platform details and the limits of the available billing information.

## Official IONOS instructions

- [Open and manage DNS settings](https://www.ionos.co.uk/help/domains/dns-settings/)
- [Change A/AAAA website records](https://www.ionos.co.uk/help/domains/configuring-your-ip-address/changing-a-domains-ipv4ipv6-address-aaaaa-record/)
- [Manage TXT records](https://www.ionos.co.uk/help/domains/configuring-txt-and-srv-records/managing-txt-records/)

