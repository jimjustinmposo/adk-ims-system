# Production migrations

**Status: candidate for review only; NOT approved for production execution.** `0001_production_baseline.sql` is a seed-free candidate based on the owner’s decisions recorded December 11, 2026. Wrangler's production D1 binding points here so local migrations and the local seed are not candidates for production migration commands. This README is documentation only; it does not authorize production migration, deployment, or writes.

## Target verification

On December 11, 2026, authorized read-only checks confirmed the configured/live D1 name and UUID match (`adk-ims-production`, `e2210906-2501-4082-80e5-714b2ba43834`), Cloudflare reported zero tables, `sqlite_schema` had no application schema objects, and no `d1_migrations` table existed. No application rows were read and no production state was changed. Re-verify immediately before any separately approved write.

## Candidate migration

`0001_production_baseline.sql` creates the approved production entities and indexes/triggers without sample rows or the legacy `users` table. It initializes only a one-row bootstrap-state sentinel. It does not create an Admin account. It includes request/decision history, required decline-note constraint, correction transaction linkage, and the approved role/account tables. Do not mechanically replay local-only migrations `0007`/`0008`, which rebuild tables.

## Candidate validation and stop conditions

On a newly created, isolated non-production D1 only:

1. Verify the database name/UUID is the explicitly created rehearsal target and is not the production ID. Stop on mismatch.
2. Apply this exact migration and inspect migration history, SQLite schema objects, table columns, foreign keys, indexes, triggers, and `PRAGMA foreign_key_check`.
3. Assert there is no `users` table, no account rows, no inventory/demo rows, and one incomplete bootstrap sentinel.
4. Negative-test database constraints: invalid role/quantity, decline without a 5+ character note, revision/decision/audit/movement mutation or deletion, and reversal without source transaction. Candidate apply/export/import completed December 11, 2026; the negative constraint matrix was not run.
5. Verify application-level rules separately: owner-only one-time bootstrap; Admin immediate additions with audit; Member additions pending; request ownership; Admin self-submission and sole-active-Admin self-approval exception (workflow/API reconciliation required); FEFO with expiry strictly after current day and no-expiry eligibility; correction approval and immutable compensating entries. These are not all enforceable by schema alone and were not verified by the migration rehearsal. The local Worker has an untested expiry eligibility adjustment; correction workflow and owner-only bootstrap remain unimplemented.
6. Run `wrangler d1 export <rehearsal-name> --remote --output=<ignored-private-file>`; import that export into a second disposable non-production D1; verify schema/ledger and foreign-key integrity. Never commit exports. Stop if export/import, schema comparison, or integrity checks fail.
7. Record exact command output and recovery limitations. SQL export/import is an accepted fallback only after this candidate-specific rehearsal; it is not point-in-time restore and may not preserve service-level recovery objectives.

Any unexpected existing schema, migration history, rows, mismatch, or failed assertion is a stop condition. Do not reset a database containing unreviewed state.

The exact candidate received schema-only isolated D1 apply/export/import rehearsal on December 11, 2026. See `PRODUCTION_MIGRATION_PLAN.md` for evidence and limits. The current artifact remains a candidate pending full application implementation reconciliation and review. Native D1 Time Travel restore remains unverified. No production migration has been approved or applied; re-verify the production target immediately before any separately authorized write.