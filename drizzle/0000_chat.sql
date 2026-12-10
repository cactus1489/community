CREATE TABLE rooms (id TEXT PRIMARY KEY, title TEXT NOT NULL, password_hash TEXT NOT NULL, encrypted_key TEXT NOT NULL, created_at INTEGER NOT NULL, ai_lock TEXT, ai_lock_until INTEGER NOT NULL DEFAULT 0, ai_day TEXT NOT NULL DEFAULT '', ai_count INTEGER NOT NULL DEFAULT 0, ai_minute INTEGER NOT NULL DEFAULT 0, ai_minute_count INTEGER NOT NULL DEFAULT 0, paused_day TEXT NOT NULL DEFAULT '');
--> statement-breakpoint
CREATE TABLE sessions (token_hash TEXT PRIMARY KEY, room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE, nickname TEXT NOT NULL, identity_id TEXT NOT NULL, expires INTEGER NOT NULL, last_send INTEGER NOT NULL DEFAULT 0, last_seen INTEGER NOT NULL);
--> statement-breakpoint
CREATE UNIQUE INDEX room_nicknames ON sessions(room_id, nickname);
--> statement-breakpoint
CREATE TABLE messages (id INTEGER PRIMARY KEY AUTOINCREMENT, room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE, author_id TEXT NOT NULL, nickname TEXT NOT NULL, role TEXT NOT NULL, text TEXT NOT NULL, created_at INTEGER NOT NULL, client_id TEXT NOT NULL, UNIQUE(room_id, client_id));
--> statement-breakpoint
CREATE INDEX room_messages ON messages(room_id, id);
--> statement-breakpoint
CREATE TABLE join_attempts (bucket TEXT PRIMARY KEY, count INTEGER NOT NULL, expires INTEGER NOT NULL);
