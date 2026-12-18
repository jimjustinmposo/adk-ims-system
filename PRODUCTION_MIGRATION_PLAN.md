# ADK IMS Production Migration Plan (Review Only)

**Status: REVIEW ONLY; NOT APPROVED FOR EXECUTION.** This document records a candidate schema approach and the decisions required to finalize it. It does not authorize production database inspection, migration, deployment, or data changes.

## Candidate-specific rehearsal evidence — December 11, 2026

- Owner decisions 1–9 received December 11, 2026. Added candidate `migrations/production/0001_production_baseline.sql`; it is seed-free and omits legacy `users`.
- Applied the exact candidate with Wrangler 4.172.1 to isolated non-production Cloudflare D1 `adk-ims-schema-candidate-rehearsal` (UUID `384161c5-d42e-4e1b-9a46-b555ca9d7a68`) using a temporary config. Result: 13 application tables, 15 indexes, 12 triggers, no `users`, no account/product rows, bootstrap sentinel unused, no foreign-key check violations.
- Exported this candidate D1 with `wrangler d1 export`; imported the SQL to separate isolated non-production D1 `adk-ims-schema-restore-rehearsal` (UUID `325794dc-fcdd-4e2b-bcf9-b6cae230117c`). Import processed 46 queries; post-import verification found 13 application tables, one migration ledger row, no `users`, no account/product rows, bootstrap sentinel unused, and no foreign-key check violations. Export is ignored local rehearsal material under `.wrangler/` and is not committed.
- This proves a schema-only candidate export/import round trip, not recovery of populated production data, native Time Travel, point-in-time guarantees, or RPO/RTO. The application-specific negative constraint matrix and full application workflows have not yet been exercised.
- Candidate remains subject to application/schema reconciliation and review; production remains NO-GO and untouched.

- Wrangler `4.172.1` applied the nine schema migration files `0001` and `0003`–`0010` to isolated local D1, then to the dedicated non-production Cloudflare D1 `adk-ims-migration-rehearsal` (UUID `6230e4c6-9dd7-429d-8a98-aa88c81eeaa0`). `0002_local_seed.sql` was excluded. Wrangler reported no pending migrations after apply.
- The Cloudflare rehearsal database was exported and imported into the separate non-production Cloudflare D1 `adk-ims-migration-restore-rehearsal` (UUID `e7f2a484-6112-4b3f-a99d-15b822e6f6c0`). The restored database contained the nine migration ledger rows, 14 application tables, 15 indexes, and 13 triggers; `PRAGMA foreign_key_check` returned no violations.
- The earlier local-only rehearsal used disposable supplier/product rows. The Cloudflare SQL export/import rehearsal validated a schema-and-ledger recovery path; it did not validate native Time Travel restore or production data recovery.
- Rehearsal files are under ignored `.wrangler/`; the export is non-production rehearsal material and must not be committed or mistaken for a production backup.
- **This is not production migration approval.** Source migrations are marked local development migrations, including table rebuilds in `0007`/`0008`. A reviewed production baseline, owner approval of remaining schema/business choices, exact production migration artifact, final non-production rehearsal of that artifact, production backup policy, and provider-supported recovery rehearsal remain outstanding.

## Exact intended target

- Wrangler environment configured: `production`
- Worker name configured: `adk-stock-management-production`
- D1 database configured: `adk-ims-production`
- D1 UUID configured: `e2210906-2501-4082-80e5-714b2ba43834`
- Binding configured: `DB`

These values document the checked-in Wrangler configuration. On December 11, 2026, an authorized read-only check confirmed the live D1 name and UUID match these configured values. Cloudflare reported zero tables; a query of `sqlite_schema` excluding Cloudflare's internal `_cf_KV` object returned no application objects, and a separate query confirmed no `d1_migrations` table. No application rows were read. No production data or schema was changed. Re-verify identity and schema immediately before any separately approved write.

## Mandatory exclusions

- **Never apply `migrations/0002_local_seed.sql` to production.** It inserts sample products, suppliers, and inventory batches.
- Do not run `npm run db:seed:local` against any remote database. That script is explicitly local-only.
- Do not import demo/sample inventory by any other mechanism.
- Do not edit migration files already recorded as applied in a target migration history.

## Repository migration inventory (not an approval to run)

| Migration | Repository indication | Production planning note |
|---|---|---|
| `0001_local_inventory.sql` | Creates base inventory schema and legacy `users` table | Despite its schema role, verify target DDL/history and compatibility; filename identifies it as local. |
| `0002_local_seed.sql` | Inserts sample/demo inventory | **Exclude from production.** |
| `0003_local_access_and_approvals.sql` | Comment says local development only; adds accounts, sessions, approvals | Review schema and current app requirements against target; not automatically approved. |
| `0004_local_member_archive_and_audit.sql` | Comment says local development only | Review target compatibility and required application state. |
| `0005_local_request_approval_review_index.sql` | Comment says local development only | Review target schema and index necessity. |
| `0006_local_supplier_contacts.sql` | Comment says local development only | Verify columns are absent before considering any equivalent change. |
| `0007_local_expired_stock_disposal.sql` | Comment says local development only; copies data, drops and replaces movement tables | **High-risk rebuild.** Requires exact schema/data review and isolated rehearsal; do not apply as-is based on local history. |
| `0008_expired_disposal_reason.sql` | Rebuilds and replaces disposal table | **High-risk rebuild.** Verify data, constraints, indexes, triggers, and target history; do not apply blindly. |
| `0009_item_location_opening_balance.sql` | Comment says local development | Verify existing columns and application assumptions. |
| `0010_local_revision_idempotency.sql` | Comment says local development only | Verify schema and uniqueness/data compatibility before considering an equivalent migration. |
| `0011_stock_transaction_adjustments.sql` | Local-only Admin correction/reversal linkage, audit targets/effects, and integrity triggers | Do not replay mechanically; compare the equivalent production candidate `migrations/production/0002_stock_transaction_adjustments.sql` against the reviewed baseline. |

## Proposed production sequence (review only)

1. **Completed read-only discovery (December 11, 2026):** verified the configured/live D1 name/UUID, zero application tables, no application schema objects, and no migration ledger. This resolves the earlier conflicting notes; it did not inspect application records.
2. Reconcile Worker SQL dependencies and local schema against approved business/security requirements. `DATABASE_DESIGN.md` and `API_SPECIFICATION.md` still mark decisions as provisional (including account/session behavior, request semantics, and stock-history rules); obtain product/owner decisions before treating the prototype schema as the production contract.
3. **Proposed sequence for review, not approved:** review the current seed-free candidates `migrations/production/0001_production_baseline.sql` and `migrations/production/0002_stock_transaction_adjustments.sql` against the reconciled final schema; revise or replace them as needed. Exclude `0002_local_seed.sql` and all sample/demo data; do not replay local rebuild migrations `0007`/`0008` into a fresh target.
4. After owner review, author a versioned seed-free migration and manifest with exact DDL, expected objects, preconditions, verification queries, stop conditions, and a recovery/forward-fix plan. Preserve the already-observed empty target as an assumption to re-check before any write, not as a permanent guarantee.
5. Rehearse the exact reviewed artifact on isolated non-production Cloudflare D1; verify tables, columns, indexes, triggers, foreign keys, migration ledger, and application-critical invariants. Exercise the selected recovery method; SQL export/import passed for the prior rehearsal, while native Time Travel restore remains unverified because the connected API session lacked permission.
6. Obtain database-owner approval of the schema artifact and separate explicit approval naming the production target and exact migration action. Re-check target identity and state immediately before any authorized write; stop on any mismatch.
7. Only after those gates and a separately authorized operation, apply the reviewed migration and verify schema/integrity. No production migration is authorized by this plan.

## Owner decisions (answered December 11, 2026; correction scope updated December 18, 2026)

The owner supplied these decisions. They define the candidate schema contract below but do not authorize any production operation.

| Decision | Existing recommendation / conflict | Why it changes schema or release behavior |
|---|---|---|
| Record additions | Members submit additions as PENDING; Admin additions apply immediately and create audit entries. | API enforcement and audit atomicity remain required. |
| Request visibility | Members see only their requests/status; Admins see all. | Query authorization must be enforced server-side. |
| Self-review | Prohibited except when exactly one active Admin exists; that Admin may self-approve and must be flagged in immutable audit/decision history. | Count check and decision must be concurrency-safe in application transaction logic; schema records `self_approved`. |
| Decline rationale | Required; trimmed reason at least 5 characters, saved with request/decision and shown to requester. | Schema check enforces minimum and stores note in decision record; application must expose it to requester. |
| Expiry and stock eligibility | Positive-quantity batches with expiry strictly after today, plus no-expiry batches, are eligible; FEFO. Expired batches remain reportable but not issuable. | Worker code has been adjusted locally for strict-after-today and all no-expiry batches; isolated behavioral test remains outstanding. |
| Corrections | Local prototype supports direct, Admin-only correction/reversal with a mandatory reason, append-only compensating movements, linked audit history, and batch/expiry/dependency guards. | Implemented and exercised against disposable local D1. Production use remains subject to final schema/security review and separate deployment authorization; no second approval step is part of the requested local workflow. |
| Legacy `users` table | Omit from production; dev reference only. | Candidate contains only `access_accounts` auth/roles tables. |
| First Admin | Owner-only one-time bootstrap; disables after use; no public Admin sign-up. | Candidate has a one-row bootstrap sentinel, but trusted owner restriction, atomic consume, and disabled-after-use endpoint/CLI are not implemented by DDL alone. |
| Admin self-submission | Admin may submit an addition/correction request for their own action; they may approve it only when exactly one active Admin exists. | The Admin request-submission scope conflicts with the approved workflow in which Admins create additions directly and Member submissions enter review. No Admin submit or self-approval change was retained; requires an explicit workflow design before implementation. |
| Recovery | Export before each migration; SQL export/import acceptable if Time Travel unavailable, but import must be proven on disposable non-production D1. | Candidate-specific export/import rehearsal completed below; operational backup-before-every-migration remains release procedure. |

The migration candidate should be generated from the approved final design, not mechanically concatenated from local migrations: `0007` and `0008` rebuild tables, `0009` adds required Worker fields, and `0010` adds revision idempotency. It must include the Worker-required tables, columns, constraints, indexes and triggers; contain no account credentials or sample inventory; and be rehearsed as the exact production artifact on isolated D1 before any production write.

## Recovery gate: practical choice

Cloudflare's D1 Time Travel documentation states that it supports minute-level restore over the previous 30 days for databases on the production storage backend, and warns that restore overwrites the database in place. Check database backend/version eligibility and exercise restore only against an isolated disposable rehearsal database. If the test remains blocked by account permissions, the owner must explicitly decide whether a rehearsed D1 SQL export/import procedure meets the agreed recovery objective or whether release stays NO-GO until native restore is verified. The existing SQL export/import rehearsal alone is not equivalent to provider point-in-time restore.

## Current gate

**NO-GO:** Owner decisions and a candidate migration are documented and rehearsed on isolated non-production D1, including candidate SQL export/import. Admin stock correction/reversal is implemented in the local Worker and was exercised against disposable local D1 data; this does not establish production readiness. Admin request submission/self-approval is unresolved against the direct-Admin-addition workflow, so no code change was retained for it. Owner-only bootstrap, full application invariant/regression testing, whole-application Worker/schema compatibility, native Time Travel recovery, and separate production authorization remain outstanding. Production remains untouched.

## Owner decision reply (copy, choose/answer each)

To unblock a finalized schema, reply with the choices below. These are business/security decisions, not technical defaults to silently assume:

1. **Approval scope:** `Members require Admin approval; Admin may create directly` / `all additions including Admin require approval`.
2. **Member request visibility:** `own requests only` / `all Members may view all requests`.
3. **Self-approval:** `prohibit` / `allow`.
4. **Decline note:** `required` / `optional`.
5. **Stock eligibility:** confirm `only unexpired dated batches plus the explicitly marked opening-balance batch are issuable`; state policy for expired and expiry-less non-opening batches.
6. **Production correction/reversal rollout:** approve `include the implemented Admin-only audited workflow after final schema/security review` / `defer production use`.
7. **Legacy `users` table:** `omit unused legacy table from fresh production baseline` / `retain it` / provide required compatibility reason.
8. **Initial Admin/access:** approve `keep Worker inaccessible to public; temporarily restrict setup to the owner using Cloudflare Access; owner creates first Admin; verify repeat setup denied; then owner separately approves exposure policy` / describe a different owner-controlled process.
9. **Recovery gate:** approve `grant permission and rehearse native D1 Time Travel restore on disposable non-production D1` / `accept rehearsed SQL export/import as interim recovery and explicitly accept its limitations` / `NO-GO until native restore can be rehearsed`.

The December 11 schema decisions informed `migrations/production/0001_production_baseline.sql` and the validation manifest. The December 18 task separately authorized the local Admin correction/reversal workflow and its schema candidate `0002_stock_transaction_adjustments.sql`. Both production files remain review candidates; separate approval must still name any production migration action and any deployment action.
