# Feature Breakdown

**Status:** Updated for direct Member stock receipt/issue posting; Admin approval remains for configured request types.

## Core features
1. **Identity and access:** Admin/Member sign-in, server-side sessions, logout, Admin-only account administration, authorization at every API boundary.
2. **Approval workflow:** Member submissions for approval-gated records such as items; Admin approve/decline; retained request and decision history.
3. **Approved item catalogue:** Searchable items with code, name, unit, brand, minimum stock, and active state.
4. **Supplier directory:** Approved supplier records linked to receipts where supported by verified schema.
5. **Batch inventory:** Unique stockroom batch IDs, supplier batch reference, expiry, and nonnegative integer on-hand balance.
6. **Receipt:** Admins and Members directly post single/multi-line receipts; authenticated actor, idempotency, and atomic batch/ledger updates.
7. **Issue:** Admins and Members directly post issues with current stock validation, FEFO allocation, authenticated actor, idempotency, and atomic movement/balance updates.
8. **Dashboard:** Approved balances, low-stock and expiry indicators, recent committed movements.
9. **Reports:** Approved movement ledger, item/batch and date filters, pagination, sorting, spreadsheet exports.

## Supporting features
- Request status/history, revision forms for declined requests, decision notes, duplicate submit protection, validation, search, responsive accessible UI, clear success/error/retry/permission states.
- Immutable approved movement history and audited compensating corrections.
- Secure session invalidation when account is disabled or credentials/role change.

## Administrative features
- Access Control: create/disable/reset Member account and see role/status; never grant Admin from a Member account flow.
- Review queue: view pending requests, inspect prior revisions, approve or decline with recorded actor/time and rationale as policy dictates.
- Manage approved item/supplier master data subject to confirmed direct-Admin policy.
- View reports, audit history, and all submissions.

## Security features
- Server-side session identity, role authorization, CSRF protections appropriate to cookies, same-origin policy, login rate limiting, password hashing, input validation, parameterized SQL, idempotency, audit trail, and least-privilege environment configuration.
- Member data visibility is scoped to own requests by default; confirm before implementation.

## Future enhancements (not MVP)
Multi-location transfers, barcode scanning, purchasing, supplier payment tracking, notifications, external integrations, offline/native mobile, and advanced analytics.