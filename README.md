# ADK Stockroom Inventory Management

Local prototype built with React, TypeScript, Vite, Hono, Cloudflare Workers, and local D1.

## Phase status

Phase 3 is accepted as functionally complete for the current scope based on owner-reported local testing and the recorded isolated local-D1 checks. The owner has accepted the Phase 4 local verification checkpoint and considers the ADK IMS local environment stable for continued development and testing. Remaining items are production-readiness tasks, not local development blockers. **The project is not production-ready or deployed.** Production cutover must wait until the readiness activities are completed and reviewed. No remote or production database access, migration, seed, write, backup/restore, secret setup, or deployment is authorized by the current task.

## Run locally

See [`INSTALLATION_GUIDE.md`](INSTALLATION_GUIDE.md). In short: install from the lockfile with `npm ci`, apply migrations with `npm run db:migrate:local`, optionally seed disposable data with `npm run db:seed:local`, then start with `npm run dev`. For a local production-mode build, use `npm run build:local`; `npm run build` intentionally selects the production Cloudflare environment for CI packaging.

## Phase 4 and operations documentation

- [`ENVIRONMENT_SETUP.md`](ENVIRONMENT_SETUP.md): local setup and environment separation.
- [`DATABASE_GUIDE.md`](DATABASE_GUIDE.md): local migration policy and database status.
- [`API_DOCUMENTATION.md`](API_DOCUMENTATION.md): API documentation entry point.
- [`DEPLOYMENT_GUIDE.md`](DEPLOYMENT_GUIDE.md): approval-gated release planning; no deploy is authorized.
- [`BACKUP_AND_RECOVERY.md`](BACKUP_AND_RECOVERY.md): recovery prerequisites; no production backup/restore has been tested.
- [`TESTING_REPORT.md`](TESTING_REPORT.md): verification evidence and accepted follow-ups.
- [`PRODUCTION_CHECKLIST.md`](PRODUCTION_CHECKLIST.md): remaining prerequisites; current status is not ready.

Remaining browser UX, extra authorization/security review, bundle investigation, and broader integration/non-functional checks are tracked as follow-up items, not blockers to current Phase 3 functional acceptance.

## Local database note

The local migrations and seed data are not a verified representation of the existing or intended production schema. Do not apply the local commands to a remote database. Production database work requires verified target/schema, backup and recovery preparation, reviewed migration SQL, and separate explicit authorization.

---

## Item location and opening balances

New items have an optional **Store / location** and a nonnegative whole-number
**Opening balance**. Opening balance is captured only at item creation and is
not an editable stock adjustment. For Members, these values are held in the
pending item request and applied only after Admin approval.

Opening stock is stored as a no-expiry batch with supplier batch label
`OPENING BALANCE` and an immutable `RECEIVED` movement. Its transaction reference
is `OPENING:<item-code>`, which distinguishes it from a supplier receipt in the
movement ledger and exports. This uses the current immutable movement enum
without rebuilding stock history. Dated eligible batches are issued in FEFO
order; opening stock is allocated only after those batches. Expired dated stock
remains ineligible.

Migration `0009_item_location_opening_balance.sql` adds the product fields with
existing values defaulted to `NULL` location and zero opening balance. It does
not reclassify any existing batch, movement, or transaction. Apply locally with:

```sh
npm run db:migrate:local
```
Do not apply to a remote/production database without separate review, backup,
and explicit authorization.
