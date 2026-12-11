# Database Design

**Status:** Local prototype schema and migration history exist through `0010_local_revision_idempotency.sql`. Phase 3 is accepted as functionally complete for current scope based on owner local testing; this does not reconcile or verify any remote/production schema. Phase 4 local readiness only. No remote database access or mutation is authorized.

## Known versus unknown

The project contains a local migration defining `products`, `suppliers`, `batches`, `stock_transactions`, `stock_movements`, and `users`, with local triggers and indexes. A prior supplied screenshot reportedly shows similarly named remote tables and trigger objects, but the complete schema and trigger SQL are not available. The current local schema is prototype-only and cannot be assumed compatible with the intended database. Do not edit already-applied migrations to conceal history; propose a forward migration only after schema reconciliation.

## Logical entities

- **User:** identifier, display name, normalized unique email, password hash, role (`ADMIN`/`MEMBER`), active status, timestamps. Password reset/bootstrap data must be short-lived and protected if required.
- **Session:** opaque random identifier stored as a hash, user FK, expiry, creation/last-use, revocation metadata. Could be a durable session table or a verified runtime session store; choose only after Worker/D1 evaluation.
- **Product:** unique item code, name, unit, optional brand/minimum, active/archive state and timestamps.
- **Supplier:** unique normalized name, optional contact person and contact number, active/archive state.
- **Batch:** product FK, optional supplier FK, unique immutable generated stockroom batch ID, optional supplier batch number/expiry, integer nonnegative current quantity.
- **StockTransaction:** operation header and idempotency/correlation key; reconcile its purpose with existing table before use.
- **StockMovement:** immutable approved ledger movement, transaction/product/batch/actor FKs, actor-name snapshot, type, positive integer quantity, event date, item-wide running balance, references/remarks, and correction linkage if supported.
- **InventoryRequest:** submitter FK, kind (`ITEM`, `SUPPLIER`, `RECEIPT`, `ISSUE`, potentially master revision), status (`PENDING`, `APPROVED`, `DECLINED`, `RESUBMITTED` or a simpler current-state model), current revision/version, timestamps, idempotency key. Request data should be typed/validated; avoid opaque unvalidated JSON as the only authoritative model.
- **RequestRevision:** immutable versioned proposed payload/structured request fields, submitter/time, parent request FK.
- **RequestDecision/AuditEvent:** immutable request ID/revision, decision (`APPROVE`/`DECLINE`), Admin FK and name snapshot, time, optional reason, result reference/error-safe outcome.

## Relationships (logical; reconcile names and keys)

```mermaid
erDiagram
  USER ||--o{ SESSION : owns
  USER ||--o{ INVENTORY_REQUEST : submits
  INVENTORY_REQUEST ||--|{ REQUEST_REVISION : contains
  INVENTORY_REQUEST ||--o{ REQUEST_DECISION : receives
  USER ||--o{ REQUEST_DECISION : decides
  USER ||--o{ STOCK_MOVEMENT : records
  PRODUCTS ||--o{ BATCHES : has
  SUPPLIERS o|--o{ BATCHES : supplies
  PRODUCTS ||--o{ STOCK_MOVEMENTS : moved
  BATCHES ||--o{ STOCK_MOVEMENTS : allocates
  STOCK_TRANSACTIONS ||--|{ STOCK_MOVEMENTS : groups
  INVENTORY_REQUEST o|--o{ STOCK_TRANSACTIONS : results_in
```

## Constraints and indexes to evaluate

- Unique normalized account email, item code, supplier name, stockroom batch ID, session-token hash, and idempotency key in its correct scope.
- Role/status/request-kind/request-state allowlists; positive integer movement quantity; nonnegative batch quantity; restrictive FKs for history.
- Request revision unique by `(request_id, revision_number)`; decision event append-only; prevent invalid transitions in trusted service logic and, where appropriate, DB constraints.
- Index pending queue by `(status, created_at, id)`; requests by `(submitter_id, created_at, id)`; batch FEFO by `(product_id, expiry_date, id)`; movements by date/product/batch; unique lookup indexes.
- Store UTC timestamps; keep expiry as a date-only value. Display report dates in Asia/Dubai. Confirm date semantics for receipt/issue historical entries.

## Approval and stock integrity

- Submissions and revisions are stored separately from approved master/stock rows. A Member submission must not write a product/supplier approval, batch quantity, or posted movement.
- Admin approval must atomically transition request, append decision, and apply approved effect; retries must not apply twice.
- Receipt approval inserts batch + transaction + movement(s) with a generated stockroom batch ID, atomically.
- Issue approval re-reads eligible stock, allocates FEFO deterministically, and records deductions/movements without negative balances. Pending issues do not reserve stock. Test simultaneous decisions against actual local D1 semantics.
- Decline adds an audit decision and leaves approved data unchanged. Revision adds a new immutable revision and returns request to pending; never erase previous versions/decisions.
- If existing trigger behavior conflicts with these guarantees, stop and reconcile before implementing or changing triggers.

## Migration and safety plan

1. For any future production proposal, obtain the actual existing schema/trigger/index dump and owner-verified target identity; inspect without applying changes.
2. Compare the remote/provided schema to the local prototype; identify differences and existing account table before designing any auth/approval migration.
3. Build forward-only migrations for isolated local D1 and a rollback/recovery note. Test schema and approval behavior locally, including existing triggers and fixture data.
4. Do not run remote migration, seed, or data mutation. Production migration requires separate explicit approval, backup/recovery plan and restore rehearsal, verified target, reviewed SQL, and stop conditions.