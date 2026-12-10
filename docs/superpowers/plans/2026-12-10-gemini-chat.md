# Gemini friends chat implementation plan

> **For agentic workers:** Use superpowers:executing-plans inline. Steps use checkbox syntax.

**Goal:** Ship a shared password-protected Gemini text room.
**Architecture:** Vinext, Sites runtime secrets, D1, authenticated polling.
**Tech Stack:** React, TypeScript, Web Crypto, Gemini REST.
**Spec:** ../specs/2026-12-10-gemini-chat-design.md

## Global Constraints
- No keys in logs, source, browser storage or invitation URLs.
- Free-tier model only; no automatic retries or paid fallback.
- Cross-room authorization, finite input sizes and bounded requests.

## Review Focus
- Wrong passwords and forged cookies must not expose messages.
- Simultaneous sends must survive without overwriting or duplicates.
- Concurrent Gemini calls must be serialized and quotas reserved atomically.
- Provider errors must not reveal keys or poison human chat.
- User text must render as text, never HTML.

### Task 1: Server and security
Files: lib/chat-core.mjs, lib/chat-service.mjs, app/api/[...path]/route.ts, drizzle/*.sql, tests/core.test.mjs.
Interfaces: handleChat(request, env, path): Promise<Response>; secure password/key helpers and generateReply(messages,key,fetcher).
- [ ] Write and run failing tests for hashing, encryption, validation, context, provider failure and no retry.
- [ ] Implement helpers and D1 routes; run tests to green.
- [ ] Verify join/auth, idempotent messages, locking and failure paths with SQLite-backed integration tests.

### Task 2: Client experience
Files: app/page.tsx, app/globals.css, app/layout.tsx.
- [ ] Build setup, join and live chat with polling, retry of human messages and IME-safe keyboard handling.
- [ ] Verify mobile layout and two-browser behavior, reload, errors and invitation copying.

### Task 3: Package and publish
Files: .openai/hosting.json, vite.config.ts, scripts/vite/sites-vite-plugin.ts, README.md.
- [ ] Bind D1 and include schema migrations; configure generated runtime secrets without printing them.
- [ ] Run full tests, TypeScript checks and production build.
- [ ] Push and package with Sites helper; deploy and verify terminal result.
- [ ] Provide the live setup link, configuration steps and exact remaining verification limits.

Ruling: The user explicitly approved proceeding. Execute inline without another planning permission prompt. This is a new, dedicated checkout; no existing project files are modified.
