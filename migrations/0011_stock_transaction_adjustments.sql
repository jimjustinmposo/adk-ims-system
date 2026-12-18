-- Local-only schema extension for immutable Admin corrections and reversals.
-- Existing transactions and movements remain unchanged.
ALTER TABLE stock_transactions
  ADD COLUMN corrects_transaction_id INTEGER REFERENCES stock_transactions(id) ON DELETE RESTRICT;

CREATE INDEX idx_stock_transactions_corrects
  ON stock_transactions(corrects_transaction_id)
  WHERE corrects_transaction_id IS NOT NULL;

CREATE TABLE stock_transaction_adjustments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source_transaction_id INTEGER NOT NULL REFERENCES stock_transactions(id) ON DELETE RESTRICT,
  adjustment_transaction_id INTEGER NOT NULL UNIQUE REFERENCES stock_transactions(id) ON DELETE RESTRICT,
  adjustment_type TEXT NOT NULL CHECK (adjustment_type IN ('CORRECTION','REVERSAL')),
  reason TEXT NOT NULL CHECK (length(trim(reason)) BETWEEN 5 AND 2000),
  admin_id INTEGER NOT NULL REFERENCES access_accounts(id) ON DELETE RESTRICT,
  admin_name TEXT NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE CHECK (length(trim(idempotency_key)) BETWEEN 1 AND 260),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (source_transaction_id <> adjustment_transaction_id)
) STRICT;

CREATE UNIQUE INDEX idx_stock_adjustment_one_reversal
  ON stock_transaction_adjustments(source_transaction_id)
  WHERE adjustment_type='REVERSAL';
CREATE INDEX idx_stock_adjustments_source
  ON stock_transaction_adjustments(source_transaction_id,id);

CREATE TABLE stock_transaction_adjustment_targets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  adjustment_id INTEGER NOT NULL REFERENCES stock_transaction_adjustments(id) ON DELETE RESTRICT,
  source_movement_id INTEGER NOT NULL REFERENCES stock_movements(id) ON DELETE RESTRICT,
  effective_quantity_before INTEGER NOT NULL CHECK (effective_quantity_before >= 0),
  effective_quantity_after INTEGER NOT NULL CHECK (effective_quantity_after >= 0),
  expected_effect_count INTEGER NOT NULL CHECK (expected_effect_count >= 0),
  expected_effect_quantity INTEGER NOT NULL CHECK (expected_effect_quantity >= 0),
  complete INTEGER NOT NULL DEFAULT 0 CHECK (complete IN (0,1)),
  UNIQUE (adjustment_id,source_movement_id)
) STRICT;

CREATE TABLE stock_transaction_adjustment_effects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  target_id INTEGER NOT NULL REFERENCES stock_transaction_adjustment_targets(id) ON DELETE RESTRICT,
  adjustment_movement_id INTEGER NOT NULL UNIQUE REFERENCES stock_movements(id) ON DELETE RESTRICT,
  quantity INTEGER NOT NULL CHECK (quantity > 0)
) STRICT;

CREATE INDEX idx_adjustment_targets_source_movement
  ON stock_transaction_adjustment_targets(source_movement_id,id DESC);

CREATE TRIGGER validate_reversal_transaction
BEFORE INSERT ON stock_transactions
WHEN NEW.transaction_type='REVERSAL'
BEGIN
  SELECT CASE WHEN NEW.corrects_transaction_id IS NULL
    THEN RAISE(ABORT,'reversal must identify its source transaction') END;
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1 FROM stock_transactions source
    WHERE source.id=NEW.corrects_transaction_id
      AND source.transaction_type IN ('RECEIPT','ISSUE')
      AND source.corrects_transaction_id IS NULL
  ) THEN RAISE(ABORT,'reversal source must be an original receipt or issue') END;
END;

CREATE TRIGGER validate_stock_adjustment
BEFORE INSERT ON stock_transaction_adjustments
BEGIN
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1 FROM stock_transactions source
    WHERE source.id=NEW.source_transaction_id
      AND source.transaction_type IN ('RECEIPT','ISSUE')
      AND source.corrects_transaction_id IS NULL
  ) THEN RAISE(ABORT,'adjustment source must be an original receipt or issue') END;
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1 FROM stock_transactions adjustment
    WHERE adjustment.id=NEW.adjustment_transaction_id
      AND adjustment.transaction_type='REVERSAL'
      AND adjustment.corrects_transaction_id=NEW.source_transaction_id
  ) THEN RAISE(ABORT,'adjustment transaction must link to its source') END;
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1 FROM access_accounts actor
    WHERE actor.id=NEW.admin_id AND actor.role='ADMIN' AND actor.active=1
  ) THEN RAISE(ABORT,'stock adjustment actor must be an active Admin') END;
  SELECT CASE WHEN NEW.adjustment_type='CORRECTION' AND EXISTS (
    SELECT 1 FROM stock_transaction_adjustments existing
    WHERE existing.source_transaction_id=NEW.source_transaction_id
      AND existing.adjustment_type='REVERSAL'
  ) THEN RAISE(ABORT,'reversed transactions cannot be corrected') END;
END;

CREATE TRIGGER validate_stock_adjustment_target
BEFORE INSERT ON stock_transaction_adjustment_targets
BEGIN
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1
    FROM stock_transaction_adjustments adjustment
    JOIN stock_movements source
      ON source.transaction_id=adjustment.source_transaction_id
     AND source.id=NEW.source_movement_id
    WHERE adjustment.id=NEW.adjustment_id
      AND source.movement_type IN ('RECEIVED','ISSUED')
      AND NEW.effective_quantity_before=COALESCE((
        SELECT previous.effective_quantity_after
        FROM stock_transaction_adjustment_targets previous
        JOIN stock_transaction_adjustments previous_adjustment ON previous_adjustment.id=previous.adjustment_id
        WHERE previous.source_movement_id=source.id
        ORDER BY previous.id DESC LIMIT 1
      ),source.quantity)
      AND NEW.expected_effect_quantity=abs(CASE source.movement_type
        WHEN 'RECEIVED' THEN NEW.effective_quantity_after-NEW.effective_quantity_before
        ELSE NEW.effective_quantity_before-NEW.effective_quantity_after END)
      AND (adjustment.adjustment_type='REVERSAL' OR NEW.effective_quantity_after<>NEW.effective_quantity_before)
      AND (adjustment.adjustment_type<>'REVERSAL' OR NEW.effective_quantity_after=0)
      AND (adjustment.adjustment_type<>'CORRECTION' OR NOT EXISTS (
        SELECT 1 FROM stock_transaction_adjustments reversed
        WHERE reversed.source_transaction_id=adjustment.source_transaction_id
          AND reversed.adjustment_type='REVERSAL'
      ))
  ) THEN RAISE(ABORT,'stale or invalid effective transaction quantity') END;
END;

CREATE TRIGGER validate_stock_adjustment_effect
BEFORE INSERT ON stock_transaction_adjustment_effects
BEGIN
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1
    FROM stock_transaction_adjustment_targets target
    JOIN stock_transaction_adjustments adjustment ON adjustment.id=target.adjustment_id
    JOIN stock_transactions adjustment_transaction ON adjustment_transaction.id=adjustment.adjustment_transaction_id
    JOIN stock_movements source ON source.id=target.source_movement_id
    JOIN stock_movements effect ON effect.id=NEW.adjustment_movement_id
    WHERE target.id=NEW.target_id
      AND target.complete=0
      AND adjustment_transaction.id=effect.transaction_id
      AND source.product_id=effect.product_id
      AND NEW.quantity=effect.quantity
      AND effect.movement_type IN ('REVERSAL_IN','REVERSAL_OUT')
      AND ((CASE source.movement_type
        WHEN 'RECEIVED' THEN target.effective_quantity_after-target.effective_quantity_before
        ELSE target.effective_quantity_before-target.effective_quantity_after END)>0 AND effect.movement_type='REVERSAL_IN'
        OR (CASE source.movement_type
        WHEN 'RECEIVED' THEN target.effective_quantity_after-target.effective_quantity_before
        ELSE target.effective_quantity_before-target.effective_quantity_after END)<0 AND effect.movement_type='REVERSAL_OUT')
      AND (SELECT COUNT(*) FROM stock_transaction_adjustment_effects prior WHERE prior.target_id=target.id) < target.expected_effect_count
      AND (SELECT COALESCE(SUM(prior.quantity),0) FROM stock_transaction_adjustment_effects prior WHERE prior.target_id=target.id)+NEW.quantity <= target.expected_effect_quantity
  ) THEN RAISE(ABORT,'adjustment effect does not match its target') END;
END;

CREATE TRIGGER complete_stock_adjustment_target
BEFORE UPDATE OF complete ON stock_transaction_adjustment_targets
WHEN OLD.complete=0 AND NEW.complete=1
BEGIN
  SELECT CASE WHEN (SELECT COUNT(*) FROM stock_transaction_adjustment_effects effect WHERE effect.target_id=NEW.id)<>NEW.expected_effect_count
    OR (SELECT COALESCE(SUM(effect.quantity),0) FROM stock_transaction_adjustment_effects effect WHERE effect.target_id=NEW.id)<>NEW.expected_effect_quantity
    THEN RAISE(ABORT,'adjustment effects are incomplete') END;
END;

CREATE TRIGGER prevent_stock_adjustment_update
BEFORE UPDATE ON stock_transaction_adjustments
BEGIN SELECT RAISE(ABORT,'stock adjustment history is immutable'); END;
CREATE TRIGGER prevent_stock_adjustment_delete
BEFORE DELETE ON stock_transaction_adjustments
BEGIN SELECT RAISE(ABORT,'stock adjustment history is immutable'); END;
CREATE TRIGGER prevent_stock_adjustment_target_update
BEFORE UPDATE ON stock_transaction_adjustment_targets
WHEN NOT (OLD.complete=0 AND NEW.complete=1
  AND OLD.id=NEW.id AND OLD.adjustment_id=NEW.adjustment_id
  AND OLD.source_movement_id=NEW.source_movement_id
  AND OLD.effective_quantity_before=NEW.effective_quantity_before
  AND OLD.effective_quantity_after=NEW.effective_quantity_after
  AND OLD.expected_effect_count=NEW.expected_effect_count
  AND OLD.expected_effect_quantity=NEW.expected_effect_quantity)
BEGIN SELECT RAISE(ABORT,'stock adjustment target history is immutable'); END;
CREATE TRIGGER prevent_stock_adjustment_target_delete
BEFORE DELETE ON stock_transaction_adjustment_targets
BEGIN SELECT RAISE(ABORT,'stock adjustment target history is immutable'); END;
CREATE TRIGGER prevent_stock_adjustment_effect_update
BEFORE UPDATE ON stock_transaction_adjustment_effects
BEGIN SELECT RAISE(ABORT,'stock adjustment effect history is immutable'); END;
CREATE TRIGGER prevent_stock_adjustment_effect_delete
BEFORE DELETE ON stock_transaction_adjustment_effects
BEGIN SELECT RAISE(ABORT,'stock adjustment effect history is immutable'); END;
