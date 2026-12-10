ALTER TABLE rooms ADD COLUMN max_members INTEGER NOT NULL DEFAULT 2 CHECK(max_members BETWEEN 2 AND 6);
--> statement-breakpoint
ALTER TABLE rooms ADD COLUMN ai_pending_id INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE rooms ADD COLUMN ai_pending_at INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE rooms ADD COLUMN ai_cursor INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE rooms ADD COLUMN ai_notice TEXT NOT NULL DEFAULT '';

--> statement-breakpoint
ALTER TABLE rooms ADD COLUMN path_slug TEXT;
--> statement-breakpoint
CREATE UNIQUE INDEX room_paths ON rooms(path_slug);
