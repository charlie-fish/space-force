CREATE TABLE IF NOT EXISTS sf_room_codes (room_id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS sf_recovery (recovery_hash TEXT PRIMARY KEY, room_id TEXT NOT NULL, member_id TEXT NOT NULL);
