# Group chat improvements implementation plan
> Inline execution, approved by the user's four concrete change requests.

Goal: natural automatic Gemini participation, 2–6 human seats, immediate message feedback, and a conversational voice shared with the room.
Architecture: keep Vinext/Sites/D1 and existing room passwords and encrypted keys. Append a schema migration. A custom Worker passes execution.waitUntil to background Gemini work, leaving human POSTs independent of model latency. Atomic room leases/cursors prevent duplicate replies; a short trailing pause merges bursts. Poll deltas every second without overlapping requests. Keep free-tier protection limits and no paid fallback.

Tasks:
- Write regression tests for configurable seats, acknowledged client IDs, automatic background participation, duplicate suppression, provider failure and message reconciliation.
- Add max_members plus AI pending/cursor state via a new immutable migration; preserve existing rooms at two people.
- Queue AI from saved human messages and pending-room reads using waitUntil; bound background work below 30 seconds, use a 20-second provider timeout.
- Change system instructions to one conversational participant expressing a shared thought, without per-person replies or unsolicited name addressing.
- Clear input immediately, show pending/failed/retry bubbles, reconcile by client_id, keep out-of-order snapshots from removing messages, support Korean composition.
- Add creation capacity selector, remove summon controls, and update privacy text for automatic sharing of recent 30 messages.
- Run tests, type checks, build and fresh code review; publish same site and preserve current audience.

Review focus: concurrent participants and AI leases, writes during an in-flight AI reply, replayed POSTs, temporary network failure, stale poll responses, existing room migrations, no secrets in client or logs.

User steering: name the site URL slug gemini-friends-chat and create named room paths. Implemented /rooms/{Unicode-name}-{12-hex-id} with a unique database index and a public ID resolver; password authorization still protects content. Old ?room=UUID entry paths remain supported on the current origin.
Validation: 29 tests pass, TypeScript check passes, production build passes; fresh code review reports no Important/Critical findings. Browser automation remains unavailable in this environment. Real provider tone cannot be validated without using the owner key.
