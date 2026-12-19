-- Persistent login throttling shared by all Worker instances and clients.
CREATE TABLE login_attempts (
  email_hash TEXT PRIMARY KEY CHECK (length(email_hash) = 64),
  failed_attempts INTEGER NOT NULL DEFAULT 0 CHECK (failed_attempts BETWEEN 0 AND 5),
  locked_until TEXT,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (locked_until IS NULL OR julianday(locked_until) IS NOT NULL)
) STRICT;

CREATE INDEX idx_login_attempts_updated_at ON login_attempts(updated_at);
