CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_code TEXT NOT NULL UNIQUE COLLATE NOCASE,
  item_name TEXT NOT NULL,
  unit TEXT NOT NULL,
  brand TEXT,
  minimum_stock INTEGER NOT NULL DEFAULT 0 CHECK (minimum_stock >= 0),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

CREATE TABLE IF NOT EXISTS suppliers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

CREATE TABLE IF NOT EXISTS batches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  stockroom_batch_id TEXT NOT NULL UNIQUE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  supplier_id INTEGER REFERENCES suppliers(id) ON DELETE RESTRICT,
  supplier_batch_number TEXT,
  expiry_date TEXT,
  quantity_on_hand INTEGER NOT NULL DEFAULT 0 CHECK (quantity_on_hand >= 0),
  received_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (expiry_date IS NULL OR date(expiry_date) IS NOT NULL)
) STRICT;

CREATE TABLE IF NOT EXISTS stock_transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  transaction_type TEXT NOT NULL CHECK (transaction_type IN ('RECEIPT', 'ISSUE', 'REVERSAL')),
  reference_number TEXT,
  counterparty TEXT NOT NULL,
  recorded_by TEXT NOT NULL,
  remarks TEXT,
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

CREATE TABLE IF NOT EXISTS stock_movements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  transaction_id INTEGER NOT NULL REFERENCES stock_transactions(id) ON DELETE RESTRICT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  batch_id INTEGER NOT NULL REFERENCES batches(id) ON DELETE RESTRICT,
  movement_type TEXT NOT NULL CHECK (movement_type IN ('RECEIVED', 'ISSUED', 'REVERSAL_IN', 'REVERSAL_OUT')),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  movement_date TEXT NOT NULL,
  item_balance INTEGER NOT NULL CHECK (item_balance >= 0),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

CREATE TRIGGER IF NOT EXISTS validate_movement
BEFORE INSERT ON stock_movements
BEGIN
  SELECT CASE WHEN NEW.movement_type IN ('RECEIVED','REVERSAL_IN') AND NEW.quantity <= 0
    THEN RAISE(ABORT, 'received quantity must be positive') END;
  SELECT CASE WHEN NEW.movement_type IN ('ISSUED','REVERSAL_OUT') AND NEW.quantity <= 0
    THEN RAISE(ABORT, 'issued quantity must be positive') END;
  SELECT CASE WHEN NEW.movement_type IN ('ISSUED','REVERSAL_OUT') AND
    COALESCE((SELECT quantity_on_hand FROM batches WHERE id=NEW.batch_id),0) < NEW.quantity
    THEN RAISE(ABORT, 'insufficient batch stock') END;
END;

CREATE TRIGGER IF NOT EXISTS prevent_movement_update
BEFORE UPDATE ON stock_movements
BEGIN
  SELECT RAISE(ABORT, 'stock movements are immutable');
END;

CREATE TRIGGER IF NOT EXISTS prevent_movement_delete
BEFORE DELETE ON stock_movements
BEGIN
  SELECT RAISE(ABORT, 'stock movements are immutable');
END;

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  display_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('ADMIN', 'STAFF')),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

CREATE INDEX IF NOT EXISTS idx_batches_product_expiry ON batches(product_id, expiry_date, id);
CREATE INDEX IF NOT EXISTS idx_movements_date ON stock_movements(movement_date, id);
CREATE INDEX IF NOT EXISTS idx_movements_product_date ON stock_movements(product_id, movement_date, id);
CREATE INDEX IF NOT EXISTS idx_movements_batch_date ON stock_movements(batch_id, movement_date, id);