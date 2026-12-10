# 우리 셋의 대화
Two friends and Gemini share a password-protected Korean chat room.

Owner setup: use the private setup URL from the handoff. Enter a Gemini AI Studio API key for a Google project with billing disabled. The application cannot determine a key's billing tier. Keep the setup URL private. Invite friends using the generated room link; share the room password separately.

Keys travel over HTTPS, are AES-GCM encrypted with the CONFIG_ENCRYPTION_KEY runtime secret, and are never returned to visitors or saved in browser storage. OWNER_SETUP_TOKEN authorizes creation. Do not rotate the encryption secret without migrating room keys.

Model: gemini-3.5-flash-lite. Free-tier availability checked 2026-12-10 at https://ai.google.dev/gemini-api/docs/pricing . No retries, paid fallback, search or paid tools. App caps 3 AI calls/minute and 30/day UTC per room; Google quotas are separate. Provider 429 pauses AI until next UTC day. Free-tier prompts and replies may be used to improve Google products.

D1 stores password hashes, 7-day session cookies and messages. Two active nicknames are allowed. Leave releases a seat. Latest 500 messages are retained; an AI reply can temporarily add one until the next human message. Last 30 messages go to Gemini only when summoned. Polling every 2 seconds while visible. Password access is not end-to-end encryption.

Runtime: Node >=22.13 for build; Vinext and Cloudflare Workers, D1 DB binding. Hosted schema migrations are bundled under dist/drizzle.
Tests: node --test tests/*.test.mjs (integration tests use Node's experimental sqlite).
Build: node scripts/build-with-runtime.mjs.
