-- Metadata only: lists DDL for tables, indexes, and triggers; does not read inventory records.
-- Run only in the verified target database's Cloudflare D1 SQL Console.
SELECT type, name, sql
FROM sqlite_master
WHERE type IN ('table', 'index', 'trigger')
  AND name NOT LIKE 'sqlite_%'
ORDER BY type, name;