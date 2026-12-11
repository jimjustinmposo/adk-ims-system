-- Local development only. Prevent duplicate request revision submissions while
-- preserving the existing immutable revision history.
ALTER TABLE inventory_request_revisions
  ADD COLUMN idempotency_key TEXT;

CREATE UNIQUE INDEX idx_request_revisions_idempotency
  ON inventory_request_revisions(idempotency_key)
  WHERE idempotency_key IS NOT NULL;