-- Candidate production migration; do not execute without separate explicit approval.
-- Pins are per-Member preferences and do not alter stock or transaction history.
CREATE TABLE member_pinned_items (
  member_id INTEGER NOT NULL REFERENCES access_accounts(id) ON DELETE RESTRICT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (member_id, product_id)
) STRICT;

CREATE INDEX idx_member_pinned_items_member_created
  ON member_pinned_items(member_id, created_at DESC, product_id);
