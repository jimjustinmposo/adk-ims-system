-- Local development only. Adds optional supplier contact details without
-- changing existing supplier records or deleting data.
ALTER TABLE suppliers ADD COLUMN contact_person TEXT;
ALTER TABLE suppliers ADD COLUMN contact_number TEXT;