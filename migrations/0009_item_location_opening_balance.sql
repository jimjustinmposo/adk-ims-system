-- Local development migration. Existing item stock remains in its existing batches.
ALTER TABLE products ADD COLUMN store_location TEXT;
ALTER TABLE products ADD COLUMN opening_balance INTEGER NOT NULL DEFAULT 0 CHECK (opening_balance >= 0);

-- The existing immutable ledger checks only allow RECEIVED/ISSUED. Opening
-- movements therefore use the RECEIVED type and are identifiable by their
-- dedicated OPENING BALANCE batch and OPENING:<item-code> reference.
