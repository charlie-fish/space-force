# In-game navigation and controls

Version 0.19 · 17 November 2026 · Local prototype implemented; remote requirements retained

The designer requires easy access to Board, Techs, Event, Actions and Supply, and Player Aid. Actions and Supply contains the player's action board with Reserve and Credits; Player Aid contains one shared two-sided reference visible to all players. Phone gestures and desktop shortcuts complement visible controls. Bindings and the local interactions below are implemented; visual browser/device validation remains pending. Remote-only controls remain planned.

Keep Status Box plus the five View buttons together on one row on narrow screens. Help's shortcut list has two columns: Status Box, Board, Reset board view, Pan board, Zoom board on the left; Techs, Event, Actions and Supply, Player aid, Help on the right.

## Five persistent destinations

The lobby provides a PLAY NOW shortcut between the subscription form and the three game modes. Choose 1–6 opponents (default two); start a local game immediately as Human Player, using random home systems, Techs and Events. Shuffle all player seats, preserving their controller types. Split computers evenly between HAL and Skynet, with an extra Skynet when needed. Keep custom setup available through Pass-and-play.

When viewing completed results, show a short confetti burst using the winning player's colours (all winners' colours for a tie). Do not repeat it on view changes or server refreshes, and respect reduced-motion preferences. This effect is decorative, has no sound, and changes no game state.

| Destination | Contents |
| --- | --- |
| Board | Whole-map view, legal selections, system/planet details, action-token stack order, zoom controls, and Reset View |
| Techs | Shared displayed Techs, costs and public ownership, the player's owned Techs, readable card details, and purchase eligibility when relevant |
| Event | Active Event and its remaining duration; the two publicly revealed candidates and bidding/selection controls during the Event step; a clear empty state when no Event is active |
| Actions and Supply | Four action slots and their used/available/Invested/Event-blocked states, plus the player's Reserve and Credits, each with a distinct label and count |
| Player Aid | One shared reference with both faces rendered together: Actions and Play Sequence/Scoring |

Always show a compact current-turn/phase indicator, waiting/pending-action status, and the player's Reserve/Credits totals. Keep those two resource counts accessible while inspecting Techs or the Event. Actions and Supply expands them into the corresponding supply areas using the player's rocket silhouette and colour. Explain the other rocket roles through a supply breakdown so all forty rockets remain understandable.

Use a labelled bottom navigation bar or equivalent on phones. Place the Status Box above the board/views, with its own heading line. Highlight the player/rocket badge and put the next-step prompt immediately below in clear black text. Do not repeat the player name in a possessive turn title. Always include Players & supply, Reserve and Credits; show current scores in the expandable supply summary, ordered from the current first player. Put the selected system, numbered top-to-bottom chip-stack order (1 is the top), Explore counts and required decision here. A “Since your last turn” toggle lists actions/outcomes since the active player's preceding required decision; consecutive decisions by the same player each count. It renders collapsed even after a preceding expansion. This replaces the previous-action box.

During Economy, show the supplied first-player token with its current stage highlighted. Investments and reinforcement controls use the Board. Pass the first-player marker/start the next round automatically after reinforcement; the final Economy still ends after Tech. Use “Actions” as the phase name and “Actions and Supply” as the view name. All five views remain available below the completed-game results. Provide obvious close/back controls and a Return to required action button when a decision is waiting in another view.

Preserve map pan/zoom, selected system, card scroll position, and keyboard focus when switching views. Switching views never submits a game action, loses a draft bid, or reveals a secret. Label draft previews separately from confirmed resource totals. The Event view shows only information the player is entitled to see; Foresight's private peek remains restricted.

## Phone and tablet controls

- Pinch/spread on the board zooms around the gesture focus. One-finger dragging on the board background pans it.
- During PLAN, hover highlights legal targets, but no translucent chip appears before selection. Clicking a system selects a changeable preview; “Place chip here” or double-clicking/double-tapping the same legal system commits it. Touch can tap, or drag a translucent chip over systems and release to select the preview; releasing off a legal target cancels the drag. Outside PLAN, select systems/planets/chips to inspect or prepare a draft.
- Swipe between detail views through a dedicated header/handle area. Panning the board or scrolling a card must not unexpectedly switch destinations.
- Provide visible zoom-in, zoom-out, Reset View, destination tabs, and accessible directional/detail controls so multi-touch or swiping is never required.
- Keep zoomed-board controls and touch hit areas usable without changing the specified visual chip/sun/cutout proportions. Provide a detail/list alternative where pieces are crowded.
- Support portrait, landscape, mobile safe areas, and on-screen keyboards. Preserve ordinary browser/text zoom outside the board's gesture area.
- Hide bracketed shortcut hints on phones/touch layouts; retain plain destination titles. Live text has a minimum size of 10pt, including board labels at reduced zoom. Source card/aid artwork has readable semantic text alongside.

The single-pointer alternatives follow [W3C guidance on pointer gestures](https://www.w3.org/WAI/WCAG22/Understanding/pointer-gestures.html).

## Shared player aid

There is **one shared player aid**, not one supply copy per player. Both faces are visible in the Player Aid view without flipping or selecting a front/back tab. Render them side by side on wider screens and stacked in the same scrollable view on phones, keeping text legible. Every player can open this reference independently. Use the heading “Player aid” without the introductory slogan/explanation or an Undo definition in this view; Help retains the policy. The source PDF contains repeated print copies; these do not imply extra game components.

## Desktop shortcuts

| Key | Result |
| --- | --- |
| S | Scroll to Status Box at the top of the document |
| B | Board, scrolling above its panel with about 2cm of extra Status Box context |
| T | Techs, scrolling above its panel with about 2cm of extra Status Box context |
| E | Event, scrolling above its panel with about 2cm of extra Status Box context |
| A | Actions and Supply, scrolling above its panel with about 2cm of extra Status Box context |
| P | Player aid, scrolling above its panel with about 2cm of extra Status Box context |
| R | Reset board camera |
| + / − | Zoom board in/out while the board has focus |
| Arrow keys | Pan while the board has focus |
| Escape | Close the current detail/overlay and restore focus |
| ? | Open shortcut help |

Desktop headings are Status Box (S), Board (B), Techs (T), Event (E), Actions and Supply (A), and Player aid (P); omit the brackets/keys on phones. Provide a Help reference. Character shortcuts work within the game interface or when the page body has focus, and can be disabled in preferences. Ignore them in editable fields, bid inputs, room-name forms, and feedback forms. Do not override browser/OS shortcuts using Ctrl/Cmd/Alt. Camera shortcuts do not submit moves; there is no global key that silently buys, attacks, bids, or ends a turn.

Focus-scoped/disableable character shortcuts follow [W3C guidance on character-key shortcuts](https://www.w3.org/WAI/WCAG22/Understanding/character-key-shortcuts.html). Device behaviour remains a playtest review item.

## Designer playtest refinements

Condense stacks with owner-coloured chip rims so all chips remain visible at twelve or more high. Use very thin black chip-outline segments near the lower left/right sides, leaving the centre clear and put a 2.5px opaque legal-top-chip ring behind the entire stack; the yellow ring blinks slowly, blue hover/focus stays steady, and reduced-motion preferences disable blinking, without covering lower chips. Move numbered order into System status, top to bottom. Give Ivory rockets a dark outline. Render system names in the final board layer; measure each name bar to its text plus a few pixels of padding. Double the Settlement rocket size at the measured capacity anchors, retain a blank sun on system backs, and place fleet labels/Planet Nine in empty space where possible. Render every black hole with the circular Explore art; Le Guin has none by default. Show asteroid edge counts rather than edge indices.

Show linked production quantities vertically, Ships then Credits, default entirely to Ships, and explain Reserve-limited output. Permit inspection of Disruptor-blocked PLAN systems with a disabled Place button and an explanation; neither double-click nor double-tap may bypass the restriction. Use “Place your next action token” for the initial PLAN heading and “patrolled systems” in live scoring. Investment instructions clarify that Ships may go anywhere the player has a Settlement. Decision confirmations contain only one “Is this what you intended?” prompt. Keep bold Invest directly above Commit; changing the checkbox scrolls System status to the top below the sticky header. Empty Attack targets default to Invest, as do the previously specified impossible-action cases; the player may override this. Allow target-first combat, raising sacrifices automatically to the cost within available Ships; show chosen sacrifices / needed sacrifices and preserve the target scroller while editing. Ask before excess sacrifices or buying Genesis without a valid empty planet. SETTLE allocations and clockwise/anti-clockwise 60-degree orientation previews remain editable until their respective Commit. Reveal and orient a newly explored system before choosing Ship quantities, then require at least one Ship via an original legal entry route.

Investments default to Board, rebalance the topmost other allocation when an edit exceeds the full allocation, and support board-click placement. Reinforcements also support board clicks, cannot exceed availability, and ask before leaving usable allowance unallocated. Show token-used indicators on the four token Techs in dark text and confirm before finalising an ineffective token-Tech purchase. Sort Techs low-to-high, with Sabotage last. Board-selected Tech planets/systems/Kessler edges highlight their existing chooser option without changing any option order or resetting its scroll. The same stable selection applies to Event and Animal system choices, including an enabled Newts destination. Choices use a compact horizontal row with content-sized planet boxes. System choices include a 96×110px preview of the current public state, including orientation, pieces and features, while unexplored systems retain their backs. Previews work in every view without nested interactive controls.

Non-choice Explore outcomes require Ok before continuing. If an opponent's reward displaces a committed Settlement, allow only that displaced amount to be reallocated or kept as Ships; already committed placements cannot be reduced. Use pop-up confirmations for Reserve limit/empty outcomes: check predictable shortages before committing, and require acknowledgement of already committed/resumed outcomes without reopening a reveal. Do not add a Reserve acknowledgement step in the Status Box. Confirm empty non-Invested MOVE INTO/SETTLE/ATTACK and selected inbound black-hole losses. Following exploration, confirm losses after orientation/Ship selection, preserving the committed reveal if the player returns to the movement draft. Use “returned as Credits” for losses. Use the supplied additional feature art for new asteroid belts (edge-rotated) and warps (in open space where possible). Disruptor has no final-round placement effect and explains this on its card/details. Use the requested final table headings and “rules the galaxy” for a sole winner. Before-effects complete before choosing the main action quantities. Free actions and Rapid Advance use clear source/active-system prompts, with saved nested checkpoints and no extra chip or action-slot consumption. Setup offers printed, random and playtest Tech displays and a clearly labelled R01 starting-Tech scenario. Show before, after and nested free-action Tech previews before Commit; clear them when Investing. Omit the intended-outcome question from committed interrupts without Go back. On completion/resume, scroll/focus the Expedition results region once while retaining later view navigation. Provide explicit passenger/casualty, replacement, fixed Mercenaries-before-Rapid-Advance, Filibuster, Insurance, pre-scoring SETTLE and Sabotage controls. Above an active Foresight owner’s Reserve/Credits, show private next-two-Event peek/hide controls with the Foresight heading above its button; below an active Flexible Economy owner’s resources, show Return 1 Credit to Reserve. Keep these in every view and remove the Tech powers menu/modal. A Reserve shortfall interrupt contains only warning/reminder and Go back/Confirm outcome. Put the Flexible economy subheading above its Status Box button and remove its old footer. Go back lets the owner return Credits in the Status Box before applying the effect. Preserve committed reveals and completed gains; waiting-effect quantities and Apply effect live outside the interrupt. Accepting a shortage leaves an unfunded remainder uncompleted. Preserve earlier gains, placements, reveals and nested hooks. Reserve interruptions apply only to the active player. Rival Explore gifts use available Reserve automatically, fail with an empty Reserve and never offer a refill/confirmation handoff. The active player’s subsequent effects still get their normal checks. Keep the distinct dialog behaviours: limit/empty confirms reduced output; shortfall also permits Flexible economy recovery. Home double-click/double-tap commits the eligible selection with a button alternative; pan/pinch/cancel gestures must not commit. Filibuster choices mark top/bottom, including both for a singleton. Sabotage target selection resets X to printed value, uses dark selected text and charges the chosen Credit value X, which covers the target’s printed value and cannot be discounted by Research lab. Remove the explanation under X, keeping the purchase button. Mercenaries always precedes Rapid Advance; remove the ordering chooser. Insurance requires own tokens still on the board and permits Ship rewards at home even without a Settlement, or anywhere with an own Settlement. Death Sun sacrifices remove up to three Ships OR two Settlements, with separate sacrifices for mixed types. See the [complete 0.19 checklist](PLAYTEST_CHANGES_0.19.md), with [0.18](PLAYTEST_CHANGES_0.18.md), [0.17](PLAYTEST_CHANGES_0.17.md), [0.16](PLAYTEST_CHANGES_0.16.md), [0.15](PLAYTEST_CHANGES_0.15.md), [0.14](PLAYTEST_CHANGES_0.14.md), [0.13](PLAYTEST_CHANGES_0.13.md), [0.12](PLAYTEST_CHANGES_0.12.md), [0.11](PLAYTEST_CHANGES_0.11.md), [0.10](PLAYTEST_CHANGES_0.10.md) and [0.9](PLAYTEST_CHANGES_0.9.md) retained as history.

## Commit and Undo

There is no redundant Undo draft button: selecting another action or editing quantities changes the draft. Undo is available only while a move is uncommitted and no hidden information has been revealed during that resolution. Once committed, a move cannot be undone, even if no other player has acted. A hidden reveal, such as flipping an Explore token, also prevents Undo; any reveal step creates an irreversible checkpoint and its required follow-up must be completed. Disable Undo while a commit request is unresolved. A rejected request returns to an editable draft only if no state change or reveal occurred. Navigation and text-field editing are separate from game Undo. See the [confirmed undo policy](PROJECT_BRIEF.md#undo-policy).

## Idle warnings and recovery

Show a pending decision and any inactivity warning in every destination. Reading Techs must not hide a warning that a required response is outstanding. Provide an explicit I'm still here acknowledgement; camera movement need not be recorded as player activity. For live online play, a warning appears after four minutes, before the confirmed five-minute removal threshold. Asynchronous play requires its [separate policy](ASYNCHRONOUS_PLAY.md), with offline waiting expected. Server state decides eligibility; browser timers only display it. See [DROPOUTS.md](DROPOUTS.md).

On reconnect, restore the interface context after synchronising authoritative game state. An invalidated draft receives a clear explanation and fresh legal choices. A removed player's old controls cannot submit actions.

## Prototype acceptance checks

Verify all five views and Reserve/Credits access on phones and desktops. Exercise pinch focus, pan/swipe separation, button alternatives, keyboard focus, text-entry shortcut suppression, readable card text, safe-area layout, preserved camera/drafts, and warnings visible in every view. No navigation or camera action may mutate game state. Both shared-aid faces must be rendered together; committed or reveal-bearing resolutions must reject Undo.

Structured defaults: [interaction-configuration.json](../catalog/interaction-configuration.json). Designer review: [REVIEW_CHECKLIST.md](REVIEW_CHECKLIST.md).

The latest board renderer puts all hex-front/back artwork below all placed components, including shared-edge asteroid tokens in the five-player setup, while names remain on top. Players & supply defaults collapsed at every new required decision; view/draft/Credit edits preserve its current state. Show invested-slot counts next to used slots, with free-action investments separate. Click/tap the system being oriented to preview a clockwise 60-degree rotation; keep both buttons and explicit legal Commit. Drag/pinch/cancel gestures and synthetic clicks must not cause extra rotations. Black-hole Explore text is “A black hole is added to this system. Existing Ships are unharmed.”

## Event and Tech decision guidance · 20 November 2026

The Status Box marks the sixteen one-off Events listed in [0.21](PLAYTEST_CHANGES_0.21.md) as **Effect complete** after their full resolution. Ongoing Events retain their rules and selector's name. Action prompts explain El Mayarah's additional output, Economic Boom's two-rocket Investments, Alliance's named protection, Black Cloud's prohibited Ship targets and Cyber Attack's any-player top tokens.

Vorsprung's Status choices sort by descending printed cost. A click selects a draft; the player must commit. Tech-view card clicks also select, while a double-click/double-tap selects and commits once. Keyboard users retain native card/commit buttons. Sabotage defaults to the highest affordable legal opponent Tech and its full value, preserving explicit changes. Turtling defaults to three home Ships, capped by Reserve, and allows lower/zero allocation.

Earth First's confirmed precedence (E04) makes a Disruptor aimed at an opponent home ineffective for the affected PLAN phase; show a warning on the Tech during buying and in its target chooser. The invested-slot graphic shows two rockets during Economic Boom.

## Board target decisions · 22 November 2026

Whenever a decision needs a system or planet, clicking/tapping it on the Board selects its Status Box control. Double-clicking/double-tapping uses the current confirmation button, subject to legal-target checks and existing warnings. Kessler Syndrome edges also support this. For multi-target/quantity drafts, the shortcut confirms the whole displayed draft. Stealth Invasion previews up to three available Ships at an initially selected system, until the player explicitly edits quantities. Prophecy board selection adds a planet idempotently rather than toggling it off on a confirming tap. Preserve buttons and keyboard alternatives; reject stale, cancelled, panning/pinching and synthetic duplicate gestures. Orientation keeps tap-to-rotate with explicit Commit.

After Prophecy, the system's Explore count includes a full effect reminder per face-up token with its planet preview. Gate each reminder on the token's face-up flag; later face-down reveals remain secret. Migration selects exactly two different face-up systems. Show each player’s original combined Settlement total and current draft allocation, including zeroes, throughout redistribution, plus the original counts for each system. Keep the draft when inspecting either selected system; changing the pair resets it. Validate ownership totals and capacity before enabling confirmation.

## Mobile controls and selection · v4.1.0

At phone widths the Status Box overview flows in a single vertical column. Optional Tribes, Tech buttons, active Events and Economy stages must each receive the full available width; long player/Tribe names wrap without squeezing the prompt into a narrow column. Tortoise adjustable colour quantities have accessible plus/minus buttons, retain fixed hidden assignments and rebalance Reserve through the same legal transfer checks as typed edits. Computer seats default to independently numbered HAL, Skynet and Ultron names.
