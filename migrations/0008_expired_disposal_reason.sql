-- Local development: retain all historical disposal rows while accepting the
-- canonical EXPIRED reason required by the stock-disposal transaction workflow.
CREATE TABLE disposals_v8 (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  transaction_id INTEGER NOT NULL UNIQUE REFERENCES stock_transactions(id) ON DELETE RESTRICT,
  batch_id INTEGER NOT NULL REFERENCES batches(id) ON DELETE RESTRICT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  stockroom_batch_id TEXT NOT NULL,
  quantity_disposed INTEGER NOT NULL CHECK (quantity_disposed > 0),
  reason TEXT NOT NULL CHECK (reason IN ('EXPIRED', 'Expired', 'Damaged', 'Contaminated', 'Returned to Supplier', 'Other')),
  notes TEXT CHECK (notes IS NULL OR length(notes) <= 2000),
  disposal_date TEXT NOT NULL CHECK (date(disposal_date) IS NOT NULL),
  disposed_by_id INTEGER NOT NULL REFERENCES access_accounts(id) ON DELETE RESTRICT,
  disposed_by TEXT NOT NULL,
  disposed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

INSERT INTO disposals_v8
  (id, transaction_id, batch_id, product_id, stockroom_batch_id, quantity_disposed, reason, notes, disposal_date, disposed_by_id, disposed_by, disposed_at)
SELECT id, transaction_id, batch_id, product_id, stockroom_batch_id, quantity_disposed, reason, notes, disposal_date, disposed_by_id, disposed_by, disposed_at
FROM disposals;

DROP TABLE disposals;
ALTER TABLE disposals_v8 RENAME TO disposals;

CREATE INDEX idx_disposals_batch ON disposals(batch_id, id DESC);
CREATE INDEX idx_disposals_date ON disposals(disposed_at DESC, id DESC);

CREATE TRIGGER prevent_disposal_update
BEFORE UPDATE ON disposals
BEGIN
  SELECT RAISE(ABORT, 'disposal history is immutable');
END;

CREATE TRIGGER prevent_disposal_delete
BEFORE DELETE ON disposals
BEGIN
  SELECT RAISE(ABORT, 'disposal history is immutable');
END;