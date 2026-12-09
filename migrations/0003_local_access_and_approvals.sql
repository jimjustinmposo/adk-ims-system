-- Local development only. Adds role-aware accounts and an auditable request workflow.
-- Intentionally leaves the legacy users table (ADMIN/STAFF) unchanged until the
-- existing database schema can be reconciled safely.

CREATE TABLE access_accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  display_name TEXT NOT NULL CHECK (length(trim(display_name)) BETWEEN 1 AND 120),
  email TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (length(trim(email)) BETWEEN 3 AND 254),
  password_hash TEXT NOT NULL CHECK (length(password_hash) >= 20),
  role TEXT NOT NULL CHECK (role IN ('ADMIN', 'MEMBER')),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

CREATE TABLE access_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id INTEGER NOT NULL REFERENCES access_accounts(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE CHECK (length(token_hash) = 64),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  revoked_at TEXT,
  CHECK (julianday(expires_at) IS NOT NULL),
  CHECK (revoked_at IS NULL OR julianday(revoked_at) IS NOT NULL)
) STRICT;

CREATE INDEX idx_access_sessions_account_expiry
  ON access_sessions(account_id, expires_at);

CREATE TABLE inventory_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  requester_id INTEGER NOT NULL REFERENCES access_accounts(id) ON DELETE RESTRICT,
  request_type TEXT NOT NULL CHECK (request_type IN ('ITEM', 'SUPPLIER', 'RECEIPT', 'ISSUE')),
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'DECLINED')),
  current_revision INTEGER NOT NULL DEFAULT 1 CHECK (current_revision >= 1),
  idempotency_key TEXT NOT NULL UNIQUE CHECK (length(trim(idempotency_key)) BETWEEN 1 AND 200),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  decided_at TEXT,
  CHECK (
    (status = 'PENDING' AND decided_at IS NULL) OR
    (status IN ('APPROVED', 'DECLINED') AND decided_at IS NOT NULL)
  )
) STRICT;

CREATE INDEX idx_inventory_requests_status_created
  ON inventory_requests(status, created_at, id);
CREATE INDEX idx_inventory_requests_requester_created
  ON inventory_requests(requester_id, created_at, id);

CREATE TABLE inventory_request_revisions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  request_id INTEGER NOT NULL REFERENCES inventory_requests(id) ON DELETE RESTRICT,
  revision_number INTEGER NOT NULL CHECK (revision_number >= 1),
  payload_json TEXT NOT NULL CHECK (json_valid(payload_json)),
  submitted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (request_id, revision_number)
) STRICT;

CREATE TABLE inventory_request_decisions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  request_id INTEGER NOT NULL,
  revision_number INTEGER NOT NULL,
  admin_id INTEGER NOT NULL REFERENCES access_accounts(id) ON DELETE RESTRICT,
  decision TEXT NOT NULL CHECK (decision IN ('APPROVE', 'DECLINE')),
  note TEXT CHECK (note IS NULL OR length(note) <= 2000),
  decided_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (request_id, revision_number)
    REFERENCES inventory_request_revisions(request_id, revision_number) ON DELETE RESTRICT,
  UNIQUE (request_id, revision_number)
) STRICT;

CREATE INDEX idx_request_decisions_admin_date
  ON inventory_request_decisions(admin_id, decided_at);

-- Revisions and decisions are history: corrections/resubmissions append, never overwrite.
CREATE TRIGGER prevent_request_revision_update
BEFORE UPDATE ON inventory_request_revisions
BEGIN
  SELECT RAISE(ABORT, 'request revisions are immutable');
END;

CREATE TRIGGER prevent_request_revision_delete
BEFORE DELETE ON inventory_request_revisions
BEGIN
  SELECT RAISE(ABORT, 'request revisions are immutable');
END;

CREATE TRIGGER prevent_request_decision_update
BEFORE UPDATE ON inventory_request_decisions
BEGIN
  SELECT RAISE(ABORT, 'request decisions are immutable');
END;

CREATE TRIGGER prevent_request_decision_delete
BEFORE DELETE ON inventory_request_decisions
BEGIN
  SELECT RAISE(ABORT, 'request decisions are immutable');
END;

-- A request can return to PENDING only for a new, incremented revision.
CREATE TRIGGER validate_request_transition
BEFORE UPDATE OF status, current_revision ON inventory_requests
WHEN NOT (
  (OLD.status = 'PENDING' AND NEW.status IN ('APPROVED', 'DECLINED') AND NEW.current_revision = OLD.current_revision)
  OR
  (OLD.status = 'DECLINED' AND NEW.status = 'PENDING' AND NEW.current_revision = OLD.current_revision + 1)
)
BEGIN
  SELECT RAISE(ABORT, 'invalid request status transition');
END;

CREATE TRIGGER prevent_request_delete
BEFORE DELETE ON inventory_requests
BEGIN
  SELECT RAISE(ABORT, 'inventory requests are retained as audit history');
END;