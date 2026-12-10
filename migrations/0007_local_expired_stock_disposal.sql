-- Local development only. Preserve the existing movement ledger while adding
-- an explicit, auditable disposal transaction and movement type.

CREATE TABLE stock_transactions_disposal (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  transaction_type TEXT NOT NULL CHECK (transaction_type IN ('RECEIPT', 'ISSUE', 'REVERSAL', 'DISPOSAL')),
  reference_number TEXT,
  counterparty TEXT NOT NULL,
  recorded_by TEXT NOT NULL,
  remarks TEXT,
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

INSERT INTO stock_transactions_disposal
  (id, transaction_type, reference_number, counterparty, recorded_by, remarks, idempotency_key, created_at)
SELECT id, transaction_type, reference_number, counterparty, recorded_by, remarks, idempotency_key, created_at
FROM stock_transactions;

CREATE TABLE stock_movements_disposal (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  transaction_id INTEGER NOT NULL REFERENCES stock_transactions_disposal(id) ON DELETE RESTRICT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  batch_id INTEGER NOT NULL REFERENCES batches(id) ON DELETE RESTRICT,
  movement_type TEXT NOT NULL CHECK (movement_type IN ('RECEIVED', 'ISSUED', 'REVERSAL_IN', 'REVERSAL_OUT', 'DISPOSAL')),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  movement_date TEXT NOT NULL,
  item_balance INTEGER NOT NULL CHECK (item_balance >= 0),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

INSERT INTO stock_movements_disposal
  (id, transaction_id, product_id, batch_id, movement_type, quantity, movement_date, item_balance, created_at)
SELECT id, transaction_id, product_id, batch_id, movement_type, quantity, movement_date, item_balance, created_at
FROM stock_movements;

DROP TABLE stock_movements;
DROP TABLE stock_transactions;
ALTER TABLE stock_transactions_disposal RENAME TO stock_transactions;
ALTER TABLE stock_movements_disposal RENAME TO stock_movements;

CREATE INDEX idx_movements_date ON stock_movements(movement_date, id);
CREATE INDEX idx_movements_product_date ON stock_movements(product_id, movement_date, id);
CREATE INDEX idx_movements_batch_date ON stock_movements(batch_id, movement_date, id);

CREATE TRIGGER validate_movement
BEFORE INSERT ON stock_movements
BEGIN
  SELECT CASE WHEN NEW.movement_type IN ('RECEIVED','REVERSAL_IN') AND NEW.quantity <= 0
    THEN RAISE(ABORT, 'received quantity must be positive') END;
  SELECT CASE WHEN NEW.movement_type IN ('ISSUED','REVERSAL_OUT','DISPOSAL') AND NEW.quantity <= 0
    THEN RAISE(ABORT, 'issued quantity must be positive') END;
  SELECT CASE WHEN NEW.movement_type IN ('ISSUED','REVERSAL_OUT','DISPOSAL') AND
    COALESCE((SELECT quantity_on_hand FROM batches WHERE id=NEW.batch_id),0) < NEW.quantity
    THEN RAISE(ABORT, 'insufficient batch stock') END;
END;

CREATE TRIGGER prevent_movement_update
BEFORE UPDATE ON stock_movements
BEGIN
  SELECT RAISE(ABORT, 'stock movements are immutable');
END;

CREATE TRIGGER prevent_movement_delete
BEFORE DELETE ON stock_movements
BEGIN
  SELECT RAISE(ABORT, 'stock movements are immutable');
END;

CREATE TABLE disposals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  transaction_id INTEGER NOT NULL UNIQUE REFERENCES stock_transactions(id) ON DELETE RESTRICT,
  batch_id INTEGER NOT NULL REFERENCES batches(id) ON DELETE RESTRICT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  stockroom_batch_id TEXT NOT NULL,
  quantity_disposed INTEGER NOT NULL CHECK (quantity_disposed > 0),
  reason TEXT NOT NULL CHECK (reason IN ('Expired', 'Damaged', 'Contaminated', 'Returned to Supplier', 'Other')),
  notes TEXT CHECK (notes IS NULL OR length(notes) <= 2000),
  disposal_date TEXT NOT NULL CHECK (date(disposal_date) IS NOT NULL),
  disposed_by_id INTEGER NOT NULL REFERENCES access_accounts(id) ON DELETE RESTRICT,
  disposed_by TEXT NOT NULL,
  disposed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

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