# Space Force — offline expansion workspace

This is the separate `expansion/offline` branch, based on the immutable **v3.0.0** base-game tag. Expansion rules/assets have not yet been supplied or added. The launcher is local-only, omits online/community controls, blocks browser connections/forms, and stores saves/preferences under its own namespace. Exports identify the offline expansion edition and baseline.

Run `npm ci`, then `npm run package:expansion` (Node.js 24 and Python 3). The ZIP/checksum appear in `work/expansion/`; extract the whole ZIP and open `index.html` in a desktop browser. Use local setup to choose humans, HAL or Skynet. The branch's GitHub Actions workflow provides the same offline files as downloadable artifacts, with no deployment step. See [the workflow](docs/EXPANSION_WORKFLOW.md).

Do not merge or deploy this branch until the designer explicitly requests live integration after testing and balancing. The base-game release notes below describe the comparison baseline, not an implemented expansion.

Optional [computer opponents](docs/COMPUTER_PLAYERS.md) are available in pass-and-play, Live Online and Asynchronous Online. Choose Human/Computer for local seats or set the online room's Computer players count. Human-only games remain the default.

A browser implementation of Charlie Fish's board game for **2–7 players**, on desktop or phone.

**v3.0.0: Saved base-game checkpoint before expansion development.** This major release preserves the complete v2.6.2 game, computer policies, exact geometry and compatible saves. Bounded caches reuse board-layout work across updates. See [the checkpoint](docs/PLAYTEST_CHANGES_3.0.md), [offline expansion workflow](docs/EXPANSION_WORKFLOW.md), [performance evidence](docs/PERFORMANCE.md) and [the current to-do list](docs/NEXT_PHASE.md).

The lobby's PLAY NOW button starts a saved local game as Human Player against 1–6 opponents (two by default), with an even mix of HAL and Skynet and the extra seat assigned to Skynet. Player order is shuffled; home systems, Techs and Events use their random defaults. Completed results celebrate the winner's colours with a short confetti burst, respecting reduced-motion preferences.

Skynet retains its v2.5 exploration-chain and asteroid-belt tactics in 2–6-player games, and its previous policy at seven players. HAL is unchanged. See [the comparison findings](docs/STRATEGY_FINDINGS_2.5.md).

Choose Normal or Symmetrical home systems in every play mode. Normal keeps random home designs and player choice. Symmetrical uses numbered Mirror homes and randomly assigns them before PLAN; six-player games retain Asimov and seven-player games retain Adams as the seventh home. Computer (HAL) and Computer (Skynet) work with either setup. Create private invitations or public waiting games, play live or asynchronously, and resume your protected seat on another device. Local pass-and-play remains available. All 30 Techs and 30 Events are implemented. Live and asynchronous rooms default to simultaneous actions; normal turns remain selectable. The rules engine remains 1.4.0 for existing-save compatibility. See [home-system setup](docs/RULES_REVIEW.md#home-system-options--v240), [computer setup and behaviour](docs/COMPUTER_PLAYERS.md) and [the v2 baseline](docs/PLAYTEST_CHANGES_2.0.md). Apple/Android apps remain later milestones.

Nine supplied v1.81 card faces replace their earlier artwork at the original resolution. Migration now redistributes Settlements across two different face-up systems, preserving each player’s combined total and planet capacities. The other eight card effects are unchanged. See [the v1.3 artwork guide](docs/PLAYTEST_CHANGES_1.3.md) and [the v1.4 lobby and simultaneous guide](docs/PLAYTEST_CHANGES_1.4.md).

## Play and setup

Choose **Random Techs** (default) or Family, Aggressive, Cunning, Economic or Peaceful from the rulebook. Events are **Random Events** (default) or **No Events (simple version)**. The map-code field starts blank for local games; a supplied code makes their setup repeatable. Online setup uses a server-private random seed. Test scenarios are removed from new-game controls; existing saved test games still load.

Choose Pass-and-play, Live Online or Asynchronous Online first; the lobby then reveals that mode’s setup and joining controls. Invitations and private recovery keys each use three random rulebook words, with existing links/seats retained. Use the lobby to create a room, join a public waiting game, or enter a private invitation. Everyone reviews the settings and presses **I'm ready to play**; the host starts with the reviewed roster. The actual player count determines the board: Asimov is the six-player centre and Adams is the seven-player centre/home. Two/three players have ten Events and six normal rounds; four to seven have eight and five rounds. Ragnarök can shorten play.

During simultaneous ACTIONS, eligible players lock only a token and slot privately, reveal together, then choose action details publicly and resolve immediately. MOVE INTO, SETTLE and PRODUCE resolve in parallel first, including their follow-up effects; ATTACK actions then resolve in parallel. Waiting attackers see an explanation and receive their response clock when unlocked. There is no dependency declaration or shared review step. Gravity Drive and Cyber Attack are excluded, with legal preset replacements. Existing rooms keep their chosen action mode. See [the current playtest guide](docs/PLAYTEST_CHANGES_1.4.md).

Live games use the confirmed five-minute idle policy. Asynchronous rooms default to the designer-confirmed **24-hour response window plus 24-hour grace period**, configurable before starting. Eligible removal requires a strict majority of eligible other players; disconnection alone never forfeits a game. See [online play and recovery](docs/ONLINE_PLAY.md).

**Keep your private seat recovery key private.** An invitation joins an empty waiting seat; the recovery key controls your existing seat. Save that key before clearing browser data or changing device.

Public playtest: **https://www.spaceforce.digital**. Both domains have active HTTPS; bare-domain documents redirect to www. See [domain status and DNS](docs/DOMAIN_SETUP.md) and [hosting limits and billing](docs/HOSTING_STATUS.md).

Private owner area: **https://www.spaceforce.digital/admin/**. Sign in with the ChatGPT account that owns the Site to review online game records/boards/results, release notes, subscribers and feedback. The lobby and Help include publication-news signup and feedback; see [administration, privacy and export behaviour](docs/ADMINISTRATION.md).

The app uses a small static browser bundle and explicit server routes. See [request, polling and artwork-cache behaviour](docs/PERFORMANCE.md) for the current efficiency controls and verification limits.

## Run online multiplayer

Install [Node.js 24 LTS](https://nodejs.org/), then:

```sh
git clone https://github.com/charlie-fish/space-force.git
cd space-force
git switch main
npm ci
npm run build
npm start
```

Open **http://localhost:3000**. Other devices on the same network can open the computer's network IP on port 3000. For Internet play, set `PUBLIC_ORIGIN` to the external HTTPS origin and run behind an HTTPS reverse proxy or use the D1-backed hosted Worker described in [the deployment guide](docs/ONLINE_PLAY.md#hosting-and-storage). Each device must use the same server address.

The Node service persists games in `private-data/space-force.sqlite`. Set `SPACE_FORCE_DB` and `PORT` to override the database path and port. Keep this directory outside any static hosting root and back it up. The production service is one Node process or the hosted D1 Worker; it is not an in-memory demo.

For development, run `npm run dev:online` in one terminal and `npm run dev` in another. Vite proxies `/api` to the service on port 3000. Use Vite's Network address on a phone. [Phone testing instructions](docs/PHONE_TESTING.md) explain why opening HTML from iPhone Files is insufficient.

## Local pass-and-play and downloads

Select Local pass-and-play in the lobby, or run `npm run dev` without the server. Static hosting and the portable ZIP offer local games only; putting a static ZIP online does not create a multiplayer service.

`npm run package` creates `dist/` for static hosting and `work/portable/` for desktop file opening. Keep `art/` alongside `index.html`. On iPhone, use a web address in Safari. Versioned local/static ZIPs and checksums are archived by the [release workflow](.github/workflows/release.yml); [v1.0.0](https://github.com/charlie-fish/space-force/releases/tag/v1.0.0) remains an immutable local reference.

## Controls and privacy

Board, Techs, Event, Actions and Supply, and Player aid remain available through final scoring. Use B/T/E/A/P on desktop, S for the Status Box, touch pan/pinch/swipe on phones, and labelled button alternatives. Change draft selections before Commit; committed moves and hidden reveals cannot be undone. The contextual guide can be dismissed and replayed.

Online commands are validated by the server against the current decision and protected seat. A retry uses the same command ID, so lost responses cannot spend resources twice. Unrevealed systems, Explore effects, Event decks, seed/RNG other players' unrevealed bids, and secret token/slot choices stay server-side. Foresight is returned only to its authorised current owner. Public listings contain waiting-room metadata, not game secrets or credentials.

## Verify and build

```sh
npm test          # rules, replay, legacy saves, HTTP service and DOM interactions
npm run check     # strict TypeScript
npm run package   # static and portable builds; artwork/load-budget checks
npm run build:worker  # self-contained Worker and committed D1 migrations
node --test tests/worker.integration.mjs  # deployed-bundle/D1 adapter smoke test
```

DOM/HTTP tests exercise independent sessions and complete games; they do not replace real Safari/Chrome/mobile visual and gesture testing. See [implemented scope and validation](docs/PROTOTYPE.md), [v1.1 playtest guide](docs/PLAYTEST_CHANGES_1.1.md), and [next phase](docs/NEXT_PHASE.md).

## Project references

[Project brief](docs/PROJECT_BRIEF.md) · [Rules and designer rulings](docs/RULES_REVIEW.md) · [Dropouts](docs/DROPOUTS.md) · [Asynchronous play](docs/ASYNCHRONOUS_PLAY.md) · [Review checklist](docs/REVIEW_CHECKLIST.md) · [Reminders](docs/REMINDERS.md) · [Change log](CHANGELOG.md)

Owner administration, feedback management and publication-news consent/export/withdrawal are implemented; see [the owner guide](docs/ADMINISTRATION.md). The [launch operations defaults](docs/OPERATIONS_POLICY.md) and alert recipient are confirmed, with automation/verification pending. Budget and service access are covered in [automation setup](docs/OPERATIONS_SETUP.md). The full personal tutorial and native apps remain later milestones.

Core code: [rules](src/engine.ts), [interface](src/ui.ts), [lobby](src/lobby.ts), [online service](src/online/service.ts), [transport](src/online/client.ts), [Node server](server/node.mjs), [Worker](src/worker.ts). Artwork, card data, player identities and layout anchors remain separate from the service and rules to support future art and expansions.
