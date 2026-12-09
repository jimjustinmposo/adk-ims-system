-- Local development only. Helps Admin queues and Member history query current request state.
CREATE INDEX IF NOT EXISTS idx_inventory_requests_status_id
  ON inventory_requests(status, id DESC);

CREATE INDEX IF NOT EXISTS idx_inventory_revisions_request_revision
  ON inventory_request_revisions(request_id, revision_number DESC);