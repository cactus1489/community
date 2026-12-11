CREATE TABLE admin_identity (singleton INTEGER PRIMARY KEY CHECK(singleton=1), user_id TEXT NOT NULL, linked_at INTEGER NOT NULL);
