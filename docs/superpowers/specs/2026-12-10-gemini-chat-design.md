# 우리 셋의 대화

Approved in chat: two remote friends share a password-protected text room and explicitly summon Gemini. Use a free-tier Gemini project, never switch models or enable billing automatically.

Architecture: Vinext on Sites with D1 for rooms, messages and expiring sessions. Poll every 2 seconds while visible. All room operations require a session cookie; password verification and API calls run on the server. Owner-only setup uses a random setup credential held as a runtime secret. The owner enters the Gemini key in the HTTPS setup form; the server encrypts it with a runtime secret before storing it. The key never enters the client bundle, browser storage or logs.

Approaches: static browser storage cannot synchronize devices; an external realtime provider requires another account; hosted server plus D1 fits this small chat. This is the implementer's infrastructure choice within the approved webpage approach.

Boundaries: two active nicknames; 8+ character room password; messages up to 2000 characters. Only the most recent 30 messages go to Gemini after an explicit summon. One AI request per room at a time, at most 3/minute and 30/day as application caps, not promises about Google's quota. A 429 pauses AI for the day; friends can keep chatting. Free usage requires an unbilled Google project, which the API key alone cannot prove.

The entry page explains free-tier data use. The setup page explains that billing must remain disabled. UI is Korean, mobile-first, with clean warm-white surfaces, navy typography and yellow accents. Room links do not contain passwords or keys. Hosting availability and native access policy must be verified before promising access to a friend.

No voice, uploads, search tools, automatic billing, or account credential sharing.
