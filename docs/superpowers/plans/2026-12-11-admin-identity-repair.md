# Repair administrator identity matching
The previous gate assumed the contact email from the Site ownership policy equalled the identity email returned by sign-in. A signed-in owner was denied. Remove this assumption after a one-time, possession-authenticated link.

Append admin_identity singleton table. A recovery request must include the existing private owner proof AND a platform-authenticated site user ID. INSERT OR IGNORE binds only the first ID; another ID cannot overwrite it. Once bound, admin SSR and room-creation API compare the same site-scoped ID and ignore contact email changes. Legacy owner proof still supports existing setup links. Do not open access to all signed-in users.

The owner's recovery URL contains the existing setup proof in a fragment; the browser submits it over HTTPS to /api/admin/link, then clears the fragment. Thereafter /admin needs no secret URL and relies on native Sites sign-in. If not signed in, explain that sign-in must happen before reopening the recovery link; do not transfer the proof into an OAuth query string or browser storage.

Tests: differing contact/identity emails, persistent authorization after contact changes, no-ID/no-proof denial, idempotence, and no replacement by another identity. Keep existing chat regression suite. User must perform the one-time browser link because the agent cannot know or impersonate their authenticated site user ID.
