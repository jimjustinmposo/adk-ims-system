-- Candidate only: seed-free ADK IMS production baseline.
-- Apply only after separate production authorization. Rehearse against isolated D1.
-- Based on approved decisions recorded 2026-12-11; no demo data or legacy users table.

CREATE TABLE products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_code TEXT NOT NULL UNIQUE COLLATE NOCASE,
  item_name TEXT NOT NULL,
  unit TEXT NOT NULL,
  brand TEXT,
  minimum_stock INTEGER NOT NULL DEFAULT 0 CHECK (minimum_stock >= 0),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  store_location TEXT,
  opening_balance INTEGER NOT NULL DEFAULT 0 CHECK (opening_balance >= 0),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

CREATE TABLE suppliers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  contact_person TEXT,
  contact_number TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

CREATE TABLE access_accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  display_name TEXT NOT NULL CHECK (length(trim(display_name)) BETWEEN 1 AND 120),
  email TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (length(trim(email)) BETWEEN 3 AND 254),
  password_hash TEXT NOT NULL CHECK (length(password_hash) >= 20),
  role TEXT NOT NULL CHECK (role IN ('ADMIN','MEMBER')),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  archived_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

CREATE TABLE bootstrap_state (
  id INTEGER PRIMARY KEY CHECK (id=1),
  completed_at TEXT,
  completed_by INTEGER REFERENCES access_accounts(id) ON DELETE RESTRICT
) STRICT;
INSERT INTO bootstrap_state(id,completed_at,completed_by) VALUES(1,NULL,NULL);

CREATE TABLE access_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id INTEGER NOT NULL REFERENCES access_accounts(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE CHECK (length(token_hash)=64),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at TEXT NOT NULL CHECK (julianday(expires_at) IS NOT NULL),
  last_seen_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  revoked_at TEXT CHECK (revoked_at IS NULL OR julianday(revoked_at) IS NOT NULL)
) STRICT;

CREATE TABLE batches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  stockroom_batch_id TEXT NOT NULL UNIQUE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  supplier_id INTEGER REFERENCES suppliers(id) ON DELETE RESTRICT,
  supplier_batch_number TEXT,
  expiry_date TEXT CHECK (expiry_date IS NULL OR date(expiry_date) IS NOT NULL),
  quantity_on_hand INTEGER NOT NULL DEFAULT 0 CHECK (quantity_on_hand>=0),
  received_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

CREATE TABLE stock_transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  transaction_type TEXT NOT NULL CHECK (transaction_type IN ('RECEIPT','ISSUE','REVERSAL','DISPOSAL')),
  reference_number TEXT,
  counterparty TEXT NOT NULL,
  recorded_by TEXT NOT NULL,
  remarks TEXT,
  idempotency_key TEXT NOT NULL UNIQUE,
  corrects_transaction_id INTEGER REFERENCES stock_transactions(id) ON DELETE RESTRICT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK ((transaction_type='REVERSAL' AND corrects_transaction_id IS NOT NULL) OR (transaction_type<>'REVERSAL' AND corrects_transaction_id IS NULL))
) STRICT;

CREATE TABLE stock_movements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  transaction_id INTEGER NOT NULL REFERENCES stock_transactions(id) ON DELETE RESTRICT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  batch_id INTEGER NOT NULL REFERENCES batches(id) ON DELETE RESTRICT,
  movement_type TEXT NOT NULL CHECK (movement_type IN ('RECEIVED','ISSUED','REVERSAL_IN','REVERSAL_OUT','DISPOSAL')),
  quantity INTEGER NOT NULL CHECK (quantity>0),
  movement_date TEXT NOT NULL,
  item_balance INTEGER NOT NULL CHECK (item_balance>=0),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

CREATE TABLE inventory_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  requester_id INTEGER NOT NULL REFERENCES access_accounts(id) ON DELETE RESTRICT,
  request_type TEXT NOT NULL CHECK (request_type IN ('ITEM','SUPPLIER','RECEIPT','ISSUE','CORRECTION')),
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','APPROVED','DECLINED')),
  current_revision INTEGER NOT NULL DEFAULT 1 CHECK (current_revision>=1),
  idempotency_key TEXT NOT NULL UNIQUE CHECK (length(trim(idempotency_key)) BETWEEN 1 AND 200),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  decided_at TEXT,
  CHECK ((status='PENDING' AND decided_at IS NULL) OR (status IN ('APPROVED','DECLINED') AND decided_at IS NOT NULL))
) STRICT;

CREATE TABLE inventory_request_revisions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  request_id INTEGER NOT NULL REFERENCES inventory_requests(id) ON DELETE RESTRICT,
  revision_number INTEGER NOT NULL CHECK (revision_number>=1),
  payload_json TEXT NOT NULL CHECK (json_valid(payload_json)),
  submitted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  idempotency_key TEXT,
  UNIQUE(request_id,revision_number)
) STRICT;

CREATE TABLE inventory_request_decisions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  request_id INTEGER NOT NULL,
  revision_number INTEGER NOT NULL,
  admin_id INTEGER NOT NULL REFERENCES access_accounts(id) ON DELETE RESTRICT,
  decision TEXT NOT NULL CHECK (decision IN ('APPROVE','DECLINE')),
  note TEXT CHECK (note IS NULL OR length(note)<=2000),
  self_approved INTEGER NOT NULL DEFAULT 0 CHECK (self_approved IN (0,1)),
  decided_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(request_id,revision_number) REFERENCES inventory_request_revisions(request_id,revision_number) ON DELETE RESTRICT,
  UNIQUE(request_id,revision_number),
  CHECK (decision<>'DECLINE' OR length(trim(note))>=5)
) STRICT;

CREATE TABLE disposals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  transaction_id INTEGER NOT NULL UNIQUE REFERENCES stock_transactions(id) ON DELETE RESTRICT,
  batch_id INTEGER NOT NULL REFERENCES batches(id) ON DELETE RESTRICT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  stockroom_batch_id TEXT NOT NULL,
  quantity_disposed INTEGER NOT NULL CHECK (quantity_disposed>0),
  reason TEXT NOT NULL CHECK (reason IN ('EXPIRED','Expired','Damaged','Contaminated','Returned to Supplier','Other')),
  notes TEXT CHECK (notes IS NULL OR length(notes)<=2000),
  disposal_date TEXT NOT NULL CHECK (date(disposal_date) IS NOT NULL),
  disposed_by_id INTEGER NOT NULL REFERENCES access_accounts(id) ON DELETE RESTRICT,
  disposed_by TEXT NOT NULL,
  disposed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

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

CREATE INDEX idx_sessions_account_expiry ON access_sessions(account_id,expires_at);
CREATE INDEX idx_batches_product_expiry ON batches(product_id,expiry_date,id);
CREATE INDEX idx_movements_date ON stock_movements(movement_date,id);
CREATE INDEX idx_movements_product_date ON stock_movements(product_id,movement_date,id);
CREATE INDEX idx_movements_batch_date ON stock_movements(batch_id,movement_date,id);
CREATE INDEX idx_requests_status_created ON inventory_requests(status,created_at,id);
CREATE INDEX idx_requests_status_id ON inventory_requests(status,id DESC);
CREATE INDEX idx_requests_requester_created ON inventory_requests(requester_id,created_at,id);
CREATE INDEX idx_revisions_request_revision ON inventory_request_revisions(request_id,revision_number DESC);
CREATE UNIQUE INDEX idx_revision_idempotency ON inventory_request_revisions(idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE INDEX idx_decisions_admin_date ON inventory_request_decisions(admin_id,decided_at);
CREATE INDEX idx_disposals_batch ON disposals(batch_id,id DESC);
CREATE INDEX idx_disposals_date ON disposals(disposed_at DESC,id DESC);
CREATE INDEX idx_audit_created ON audit_events(created_at DESC,id DESC);
CREATE INDEX idx_audit_actor ON audit_events(actor_id,created_at DESC,id DESC);

CREATE TRIGGER validate_movement BEFORE INSERT ON stock_movements BEGIN
  SELECT CASE WHEN NEW.movement_type IN ('ISSUED','REVERSAL_OUT','DISPOSAL') AND COALESCE((SELECT quantity_on_hand FROM batches WHERE id=NEW.batch_id),0)<NEW.quantity THEN RAISE(ABORT,'insufficient batch stock') END;
END;
CREATE TRIGGER prevent_movement_update BEFORE UPDATE ON stock_movements BEGIN SELECT RAISE(ABORT,'stock movements are immutable'); END;
CREATE TRIGGER prevent_movement_delete BEFORE DELETE ON stock_movements BEGIN SELECT RAISE(ABORT,'stock movements are immutable'); END;
CREATE TRIGGER prevent_revision_update BEFORE UPDATE ON inventory_request_revisions BEGIN SELECT RAISE(ABORT,'request revisions are immutable'); END;
CREATE TRIGGER prevent_revision_delete BEFORE DELETE ON inventory_request_revisions BEGIN SELECT RAISE(ABORT,'request revisions are immutable'); END;
CREATE TRIGGER prevent_decision_update BEFORE UPDATE ON inventory_request_decisions BEGIN SELECT RAISE(ABORT,'request decisions are immutable'); END;
CREATE TRIGGER prevent_decision_delete BEFORE DELETE ON inventory_request_decisions BEGIN SELECT RAISE(ABORT,'request decisions are immutable'); END;
CREATE TRIGGER prevent_request_delete BEFORE DELETE ON inventory_requests BEGIN SELECT RAISE(ABORT,'inventory requests are retained as audit history'); END;
CREATE TRIGGER prevent_audit_update BEFORE UPDATE ON audit_events BEGIN SELECT RAISE(ABORT,'audit events are immutable'); END;
CREATE TRIGGER prevent_audit_delete BEFORE DELETE ON audit_events BEGIN SELECT RAISE(ABORT,'audit events are immutable'); END;
CREATE TRIGGER prevent_disposal_update BEFORE UPDATE ON disposals BEGIN SELECT RAISE(ABORT,'disposal history is immutable'); END;
CREATE TRIGGER prevent_disposal_delete BEFORE DELETE ON disposals BEGIN SELECT RAISE(ABORT,'disposal history is immutable'); END;