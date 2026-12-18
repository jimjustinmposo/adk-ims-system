# Production migrations

**Status: candidate for review only; NOT approved for production execution.** 0001_production_baseline.sql and 0002_stock_transaction_adjustments.sql are seed-free schema candidates. Wrangler's production D1 binding points here so local migrations and local seed are not candidates for production migration commands. This README is documentation only; it does not authorize production migration, deployment, or writes.

## Target verification

On December 11, 2026, authorized read-only checks confirmed the configured/live D1 name and UUID match (`adk-ims-production`, `e2210906-2501-4082-80e5-714b2ba43834`), Cloudflare reported zero tables, `sqlite_schema` had no application schema objects, and no `d1_migrations` table existed. No application rows were read and no production state was changed. Re-verify immediately before any separately approved write.

## Candidate migration

`0001_production_baseline.sql` creates the approved production entities and indexes/triggers without sample rows or the legacy `users` table. It initializes only a one-row bootstrap-state sentinel. It does not create an Admin account. It includes request/decision history, required decline-note constraint, correction transaction linkage, and the approved role/account tables. Do not mechanically replay local-only migrations `0007`/`0008`, which rebuild tables.

## Candidate validation and stop conditions

On a newly created, isolated non-production D1 only:

1. Verify the database name/UUID is the explicitly created rehearsal target and is not the production ID. Stop on mismatch.
2. Apply this exact migration and inspect migration history, SQLite schema objects, table columns, foreign keys, indexes, triggers, and `PRAGMA foreign_key_check`.
3. Assert there is no `users` table, no account rows, no inventory/demo rows, and one incomplete bootstrap sentinel.
4. Negative-test database constraints: invalid role/quantity, decline without a 5+ character note, revision/decision/audit/movement mutation or deletion, and reversal without source transaction. The `0001` baseline apply/export/import completed December 11, 2026; `0002` was applied to disposable local D1 on December 18, 2026. The combined-candidate export/import and negative constraint matrix have not been run.
5. Verify application-level rules separately: owner-only one-time bootstrap; Admin immediate additions with audit; Member additions pending; request ownership; Admin self-submission and sole-active-Admin self-approval exception (workflow/API reconciliation required); FEFO with expiry strictly after current day and no-expiry eligibility; and Admin stock correction/reversal with immutable compensating entries. These are application controls, not all enforceable by schema alone. The current Worker correction/reversal paths were exercised against disposable local D1 data, including expiry/dependency guards and rollback; this does not replace production-target or deployment verification. The owner-only bootstrap workflow remains unverified.
6. Run `wrangler d1 export <rehearsal-name> --remote --output=<ignored-private-file>`; import that export into a second disposable non-production D1; verify schema/ledger and foreign-key integrity. Never commit exports. Stop if export/import, schema comparison, or integrity checks fail.
7. Record exact command output and recovery limitations. SQL export/import is an accepted fallback only after this candidate-specific rehearsal; it is not point-in-time restore and may not preserve service-level recovery objectives.

Any unexpected existing schema, migration history, rows, mismatch, or failed assertion is a stop condition. Do not reset a database containing unreviewed state.

Candidate `0001` received an isolated D1 apply/export/import rehearsal on December 11, 2026. Candidate `0002` was applied only to disposable local D1 on December 18, 2026; the combined candidate still needs its own schema, export/import, and application review. See `PRODUCTION_MIGRATION_PLAN.md` for evidence and limits. Native D1 Time Travel restore remains unverified. No production migration has been approved or applied; re-verify the production target immediately before any separately authorized write.
