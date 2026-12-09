# Asynchronous play

8 December 2026 · Both action modes available; current response-window choices

Asynchronous rooms let players take decisions on separate visits. They share the same authoritative rules/service as live rooms, with protected seat recovery, persistent pending choices, private sealed bids, catch-up history and server-owned deadlines. Format and action resolution are separate: new rooms default to simultaneous actions, with normal turns selectable. Each secret choice and pending action effect persists between visits, with its own response clock; see [the current variant guide](PLAYTEST_CHANGES_1.4.md).

The designer confirmed a default **24-hour response window plus 24-hour grace period**. New rooms offer response windows of 12, 24, 48 or 72 hours, defaulting to 24 hours. Existing rooms keep their agreed timing. Hosts can adjust timing before start; existing custom windows remain visible until explicitly replaced. Grace still defaults to 24 hours. All players review these settings before Ready; changing settings clears readiness. A required decision starts its own clock. Concurrent bidders each have their own response window. Offline waiting never invokes the live five-minute rule.

At the response deadline the interface warns; after grace the seat qualifies for a removal vote. Reopening the app does not extend a deadline. An accepted response cancels pending removal votes. The eligible peers receive removal/reset pop-ups; a strict majority can reset the full response-plus-grace window instead of removing the player. Votes are tied to that eligibility period. Votes remain open while eligibility persists; a separate closing deadline is not imposed. Eligible other players must supply a strict majority; already-overdue/removed players and the target are excluded. A unanimous table pause freezes deadlines; any active player may resume. The last response/removal transaction to be accepted determines the resulting state without duplicate actions.

After removal, [P02–P05](DROPOUTS.md) apply: remove unresolved stack tokens, retain other components, skip future turns, delegate necessary choices and award immediate last-player victory. Initial layout/deck/round count stays fixed. Mere disconnection is not forfeiture.

Your games shows pending seats and required responses. The Status Box shows absolute local time plus relative time remaining, and actions since that seat's previous decision. These are in-app reminders; optional email/push reminders need a separate opt-in and remain future work. Publication-news consent must never be reused for game notifications.

Validation includes durable restart, unchanged deadlines on return, configurable response-plus-grace eligibility, delegated setup, pause/resume, independent clients and complete games. Real-phone/backgrounding tests remain on the [review checklist](REVIEW_CHECKLIST.md). See [online play](ONLINE_PLAY.md) for joining, credentials, transport and deployment.
