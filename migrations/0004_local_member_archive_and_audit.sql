-- Local development only. Adds Member archival metadata and administrative audit trail.
ALTER TABLE access_accounts ADD COLUMN archived_at TEXT;

CREATE TABLE audit_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_id INTEGER REFERENCES access_accounts(id) ON DELETE SET NULL,
  actor_name TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (length(event_type) BETWEEN 1 AND 80),
  target_type TEXT NOT NULL CHECK (length(target_type) BETWEEN 1 AND 80),
  target_id INTEGER,
  summary TEXT NOT NULL CHECK (length(summary) BETWEEN 1 AND 500),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

CREATE INDEX idx_audit_events_created ON audit_events(created_at DESC, id DESC);
CREATE INDEX idx_audit_events_actor ON audit_events(actor_id, created_at DESC, id DESC);

CREATE TRIGGER prevent_audit_event_update
BEFORE UPDATE ON audit_events
BEGIN
  SELECT RAISE(ABORT, 'audit events are immutable');
END;

CREATE TRIGGER prevent_audit_event_delete
BEFORE DELETE ON audit_events
BEGIN
  SELECT RAISE(ABORT, 'audit events are immutable');
END;