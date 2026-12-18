# Functional Requirements

**Status:** Local implementation supports direct stock receipts/issues by Admin and Member; Admin monitors committed movements. Approval remains for master-data requests.

## Authentication and accounts
- **MUST:** Sign-in/sign-out with server-managed, revocable sessions and protected application/API routes.
- **MUST:** No public registration; Admin creates and manages Member accounts through Access Control.
- **MUST:** Store secure password hashes only; define initial Admin bootstrap, password setup/reset, disable, and session invalidation procedures before implementation.
- **MUST:** Derive actor and role from a validated server session; never trust browser-supplied role, user ID, or recorder name.
- **MUST:** Enforce authorization on every API path, including list, detail, export, request submit, decision, and account operations.

## Role-based request and approval workflow
- **MUST:** Members can view approved inventory, post normal receipts and issues directly to shared stock, submit approval-gated item requests, and add suppliers directly to the approved supplier directory.
- **MUST:** Approval-gated submissions are persisted with `PENDING` status and have no effect on approved records or stock balances before approval. Normal stock receipts/issues are not approval requests.
- **MUST:** Admin-only review queue supports approve/decline with decision actor/time and retained history.
- **MUST:** Declined requests remain read-only in Member request history; show the Admin's rejection note and preserve the request and decision history.
- **MUST:** Admins may include a rejection note of up to 2,000 characters when declining a request. Members cannot revise or resubmit declined requests.
- **MUST:** Prevent duplicate or invalid transitions, unauthorized decisions, and Member approval attempts through server checks.
- **MUST:** Pending issues do not reserve stock. Revalidate eligible stock and FEFO allocation when approving; insufficient stock must fail without partial effects.
- **SHOULD:** Members see their own submissions only; confirm policy before implementation.
- **SHOULD:** Disallow self-approval; confirm policy before implementation.

## Items and suppliers
- **MUST:** Approved catalogue supports unique item code, name, unit, optional brand, optional reorder threshold, and active/archive state.
- **MUST:** Approved suppliers have unique normalized names, optional contact person and contact number, and active/archive status.
- **MUST:** Member create/revision requests for items require Admin approval. Members and Admins may create suppliers directly; supplier names must remain unique and contact person/number are optional.
- **MUST:** Members cannot directly edit or delete approved item/supplier records.
- **MUST:** Admin may manage records; whether Admin additions are immediate or also require approval remains to be confirmed.

## Dashboard
- **MUST:** Show approved stock summaries, recent approved movements, low-stock indicators, and near-expiry/expired batches.
- **MUST:** Alerts navigate to relevant approved item/batch/report.
- Alert horizon and low-stock thresholds require policy confirmation.

## Receipts
- **MUST:** Capture date, item, positive whole-number quantity, unique server-generated stockroom batch ID, optional supplier batch number, optional expiry, source/supplier, optional reference, server-derived recorder, and remarks.
- **MUST:** Support multi-line direct receipt; validate all lines and atomically create batches, transaction, ledger entries, and balances.
- **MUST:** Admin and Member receipts post directly without approval; preserve idempotency and attribute the posting to the authenticated account.

## Issues
- **MUST:** Capture issue date, item, positive whole-number quantity, destination/recipient, optional reference, server-derived recorder, and remarks.
- **MUST:** Admin and Member issues post directly without approval; validate available eligible stock and allocate dated batches FEFO, then no-expiry batches.
- **MUST:** Preserve idempotency and atomically commit batch deductions and immutable movement entries attributed to the authenticated account.
- **MUST:** If eligible stock is insufficient or changed during processing, do not partially commit; return a recoverable conflict.

## Reports
- **MUST:** Movement ledger contains Date, Item Code, Item Name, Unit, Brand, Ref., Expiry Date, Received, Issued, Item Balance, Received from / Issued to, Recorded by, Remarks.
- **MUST:** Filter by date range, item/code, movement type, and batch/expiry; paginate and sort deterministically.
- **MUST:** Export item lists and stock reports as spreadsheet-compatible Excel files, subject to Workers library verification.
- **MUST:** Reports and exports show only approved/committed data and apply server-side authorization.

## Data integrity and experience
- **MUST:** Whole-number quantities, no negative balances, immutable posted movement history, correction by audited reversal, idempotent duplicate protection.
- **MUST:** Responsive browser layouts, keyboard-operable forms/tables, visible focus, associated labels/errors.
- **MUST:** Loading, empty, validation, error, permission-denied, conflict, and retry/recovery states on data pages.
- **MUST:** Capture request, decision, and movement actor/time audit data.