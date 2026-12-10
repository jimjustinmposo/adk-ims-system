# API Specification (Phase 1 logical draft)

**Status:** Proposed contract; exact payloads and database mapping must be finalized after local schema/trigger review. All APIs are implemented on the Worker; D1 is never accessed by the browser.

## Conventions
- JSON; errors use `{ "error": { "code": "...", "message": "...", "fieldErrors": {} } }` without stack traces or SQL.
- Protected endpoints require a server-validated session; actor and role come from session context, never request body.
- Use `401` unauthenticated, `403` forbidden, `404` absent, `409` state/duplicate/stock conflict, `400` invalid input, `500` generic unexpected error.
- Lists use bounded `page`/`pageSize`, stable ordering, and filters documented per resource.
- Mutating submissions accept an idempotency key; server stores and enforces uniqueness.

## Authentication and accounts (proposed)
| Method | Path | Purpose | Access |
|---|---|---|---|
| POST | `/api/auth/login` | Validate credentials, establish server-managed cookie session | Public, rate-limited |
| POST | `/api/auth/logout` | Revoke session | Authenticated, CSRF-protected |
| GET | `/api/auth/session` | Current server-derived user/role | Authenticated |
| GET/POST | `/api/admin/users` | List/create Member accounts | Admin only |
| PATCH | `/api/admin/users/{id}` | Disable/reset Member or update allowed account fields | Admin only |

Account bootstrap, credential setup/reset contract, session implementation/storage and expiry remain to be decided after runtime review. Never return password hashes or session secrets.

## Approved inventory reads
| Method | Path | Purpose | Access |
|---|---|---|---|
| GET | `/api/items` | Search/list approved items | Authenticated |
| GET | `/api/items/{id}` | Approved item details | Authenticated |
| GET | `/api/suppliers` | Approved suppliers | Authenticated |
| GET | `/api/inventory/balances` | Approved item/batch balances | Authenticated |
| GET | `/api/reports/movements` | Approved ledger with filters/pagination | Authenticated |
| GET | `/api/reports/items` | Approved item report/export | Authenticated |
| GET | `/api/reports/expiry` | Approved expiry report | Authenticated |

## Member submissions and revisions (proposed resource contract)
| Method | Path | Purpose | Access |
|---|---|---|---|
| POST | `/api/requests/suppliers` | Submit supplier name and optional contact person/number for review | Member; Admin behavior TBD |
| POST | `/api/requests/suppliers` | Submit supplier name and optional contact person/number for review | Member; Admin behavior TBD |
| POST | `/api/requests/receipts` | Submit single/multi-line receipt request | Member; Admin behavior TBD |
| POST | `/api/requests/issues` | Submit issue request | Member; Admin behavior TBD |
| GET | `/api/requests/mine` | Own request history/status | Member; Admin may also use |
| POST | `/api/requests/{id}/revisions` | Revise a declined own request and resubmit | Request owner only |

Submission response returns request ID, `PENDING` status, creation time, and safe summary. It does not represent approved data and must not mutate balances or approved tables. Request payloads are typed by request kind and validated server-side.

## Admin review (proposed)
| Method | Path | Purpose | Access |
|---|---|---|---|
| GET | `/api/admin/requests` | List/filter pending and historical requests | Admin only |
| GET | `/api/admin/requests/{id}` | Inspect current submission and revisions | Admin only |
| POST | `/api/admin/requests/{id}/approve` | Approve and atomically apply business effect | Admin only; self-approval policy TBD |
| POST | `/api/admin/requests/{id}/decline` | Decline without applying effect | Admin only |

Review body includes optional decision note (whether required is unresolved) and expected request revision/version to detect stale review. Duplicate decisions return `409`. Approval effect and status/audit event must be atomic. For issues, recheck balance and FEFO eligibility at approval time; no partial mutation on failure.

## Direct Admin master data and movement correction
- Admin direct create/update routes may be provided for approved items/suppliers only after owner confirms whether Admin actions require approval too.
- Approved movements are never edited/deleted through API. Corrections use a separately authorized, reasoned reversal endpoint with audited linkage, defined during detailed Phase 3 design.

## Error and authorization behavior
- `401 AUTHENTICATION_REQUIRED`, `403 FORBIDDEN`, `400 VALIDATION_ERROR`, `404 NOT_FOUND`, `409 DUPLICATE_REQUEST`/`INVALID_REQUEST_STATE`/`INSUFFICIENT_STOCK`, `500 INTERNAL_ERROR`.
- Member sees only their own request history by default (owner confirmation needed). Admin list/review requires Admin role on every request. Hiding routes in UI is not authorization.
- No endpoint accepts trusted `role`, `actorId`, or `recordedBy` from client. Export routes use the same authentication and approved-data scope as their corresponding reports.