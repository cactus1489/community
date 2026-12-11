# Convenient admin access
Use the existing Sites ChatGPT sign-in integration instead of introducing a password/session stack.
- Stable /admin route, linked from the landing page and header.
- Sites owner email configured as a runtime secret; both platform-authenticated ID and matching email required.
- Server-rendered /admin gate uses the provided sign-in helper; API authorizes independently.
- Current legacy setup links continue to work. API keys remain server-encrypted.
- Verify owner success, anonymous/other account denial, types and production build; deploy to the same audience.
