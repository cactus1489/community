# 우리 셋의 대화
Two to six friends and Gemini share a password-protected Korean chat room.

Owner setup: use the private setup URL from the handoff. Enter a Gemini AI Studio API key for a Google project with billing disabled. The application cannot determine a key's billing tier. Keep the setup URL private. Invite friends using the generated room link; share the room password separately.

Keys travel over HTTPS, are AES-GCM encrypted with the CONFIG_ENCRYPTION_KEY runtime secret, and are never returned to visitors or saved in browser storage. OWNER_SETUP_TOKEN authorizes creation. Do not rotate the encryption secret without migrating room keys.

Model: gemini-3.5-flash-lite. Free-tier availability checked 2026-12-10 at https://ai.google.dev/gemini-api/docs/pricing . No automatic provider retries, paid fallback, search or paid tools. App caps 3 AI calls/minute and 30/day UTC per room; Google quotas are separate. Provider 429 pauses AI until next UTC day. Free-tier prompts and replies may be used to improve Google products.

D1 stores password hashes, 7-day session cookies and messages. Creation chooses 2–6 active human nicknames; existing rooms keep two. Same-nickname password-authenticated recovery rotates the old session. Leave releases a seat. Latest 500 messages are retained; an AI reply can temporarily add one until the next human message. Last 30 messages go to Gemini automatically when human conversation advances. Incremental polling every second while visible, with one request at a time. Local outgoing bubbles appear and input clears immediately; failed sends retain the same client_id for retry. Password access is not end-to-end encryption.

Runtime: Node >=22.13 for build; Vinext and Cloudflare Workers, D1 DB binding. Hosted schema migrations are bundled under dist/drizzle.
Tests: node --test tests/*.test.mjs (integration tests use Node's experimental sqlite).
Build: node scripts/build-with-runtime.mjs.

Automatic Gemini work is scheduled with Worker ExecutionContext.waitUntil. A 28-second room lease and conversation cursor suppress duplicates; a trailing 800ms pause (at most 2.4 seconds) groups bursts, followed by a provider timeout of 20 seconds. New messages during an AI reply stay pending for the next turn. App free-tier protection remains 3 requests/minute and 30/day UTC.

## Convenient administrator entry
Open /admin, or use the Administrator button on the landing page. Sites native ChatGPT sign-in preserves the browser sign-in session; the signed-in user must have both a platform identity ID and the owner email configured in the OWNER_EMAIL runtime secret. Other ChatGPT accounts are rejected by the room-creation API. No owner token is stored in browser storage or needed in the URL. Legacy setup links remain accepted for recovery. /admin is dynamically rendered and sign-in/sign-out use the platform helper routes.

## Owner identity repair
The owner policy contact email can differ from native sign-in identity email. A one-time /admin#setup=OWNER_PROOF link binds the currently authenticated site-scoped user ID in admin_identity. /api/admin/link requires the private proof plus a native ID, is idempotent for that ID, and cannot overwrite another ID. Once linked, /admin and room creation authorize by stored ID regardless of contact email. The recovery proof is sent by HTTPS Authorization header, cleared from the URL, and never placed in browser storage or OAuth query strings. The owner must already be signed in when opening the repair link.
