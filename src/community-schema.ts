export const COMMUNITY_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS sf_subscribers (id TEXT PRIMARY KEY, email_hash TEXT NOT NULL UNIQUE, email TEXT, status TEXT NOT NULL, consent_at INTEGER NOT NULL, consent_source TEXT NOT NULL, consent_version TEXT NOT NULL, consent_text TEXT NOT NULL, withdrawn_at INTEGER, withdrawal_hash TEXT NOT NULL UNIQUE)`,
  `CREATE INDEX IF NOT EXISTS sf_subscriber_status ON sf_subscribers(status,consent_at)`,
  `CREATE TABLE IF NOT EXISTS sf_feedback (id TEXT PRIMARY KEY, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, status TEXT NOT NULL, category TEXT NOT NULL, message TEXT NOT NULL, email TEXT, game_ref TEXT, release TEXT NOT NULL, notes TEXT NOT NULL, resolved_at INTEGER)`,
  `CREATE INDEX IF NOT EXISTS sf_feedback_status ON sf_feedback(status,created_at)`,
  `CREATE TABLE IF NOT EXISTS sf_admin_audit (id TEXT PRIMARY KEY, at INTEGER NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, target TEXT, details TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS sf_admin_audit_date ON sf_admin_audit(at)`,
  `CREATE INDEX IF NOT EXISTS sf_admin_room_date ON sf_rooms(updated_at,id)`,
];
