# API Specification (Phase 1 logical draft)

**Status:** Phase 3 implementation contract for the local prototype Worker and local D1 only. No remote/production schema or binding has been accessed or verified. D1 is never accessed by the browser.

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
| GET | `/api/reports/stock-issued?month=YYYY-MM&location=<value>` | Monthly net issued quantities grouped by item and exact location; empty location selects unassigned items | Authenticated |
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
| POST | `/api/requests/{id}/revisions` | Revise a declined own request and resubmit | Request owner only (Member) |

The Worker additionally exposes `GET /api/requests` (Admin sees the review queue; Member sees only their own history), `POST /api/requests` (Member submission), `POST /api/requests/{id}/decision` (Admin approve/decline), `GET /api/audit-events` (Admin only), and `GET/POST /api/auth/members` plus `POST /api/auth/members/{id}/archive` (Admin only). These local-prototype routes are the implemented contract; the logical paths in the earlier tables remain architectural naming proposals.

## Phase 3 verification and known limitations
- Local HTTP checks against a disposable D1 confirmed anonymous audit access returns `401`; Member access to audit, Member-account listing, and disposal listing returns `403`; Admin request submission returns `403`; invalid submission data returns `400`; repeat decisions return `409`.
- An initial decline → revision → approve run exposed a Worker bug: the revision/status transition committed but the API reported `409` and skipped `REQUEST_RESUBMITTED` audit creation. The correlated audit query has been corrected; a clean rerun is required before calling the revision workflow verified.
- Remaining integration coverage: successful edited resubmission and audit history on the corrected Worker, request ownership/stale/idempotency denial, approval effects for receipt/issue, stock conflict atomicity, and cross-account data isolation.
- Receipt/issue revision item lines are currently edited as JSON in the local UI; replace with structured line controls before treating the UX as complete.
- Local test environment only; no remote schema, production security posture, or deployment is verified.
- Clean isolated HTTP workflow rerun passed: one-time Admin setup and Member provisioning; anonymous and Member authorization denials; Admin cannot submit; Member submits, Admin declines, Member resubmits edited revision 2, duplicate and stale revision attempts return `409`, Admin approves exactly once, duplicate decision returns `409`, Member sees corrected approved item, a second Member cannot see the request, and Admin audit history contains `REQUEST_DECLINED`, `REQUEST_RESUBMITTED`, and `REQUEST_APPROVED`. Invalid revision payload returns `400`.
- Still unverified end-to-end: receipt and issue approval ledger effects, insufficient-stock issue rejection/no-partial-write, cross-origin mutation denial, account disable/session revocation, and browser interaction tests.
- Bundle diagnosis: the build emits a 477,199-byte `esm-CL-*.js` chunk despite lazy-loading the scanner. Replacing the shared Lucide barrel with per-icon imports did not change it; current evidence does not justify attributing that chunk to Lucide. Main client JS is 320,286 bytes (91,680 bytes gzip). A sourcemap-based module attribution is still needed before further optimization.

Submission response returns request ID, `PENDING` status, creation time, and safe summary. It does not represent approved data and must not mutate balances or approved tables. Request payloads are typed by request kind and validated server-side.

Revision requests include `expectedRevision`, a client-generated `idempotencyKey`, and the edited typed `payload`. The server accepts revisions only from the owning Member while status is `DECLINED` and the supplied revision matches the latest revision. The revision snapshot, status transition back to `PENDING`, and audit event are committed together. Previously submitted revisions and decisions remain immutable. The local UI provides typed controls for item/supplier requests and an editable JSON item-lines field for receipt/issue requests.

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

### Stock Issued location report (implemented)
- `GET /api/reports/stock-issued?month=YYYY-MM&location=<value>` is session-authenticated by the common Worker middleware. `month` must be a valid `YYYY-MM`; `location` is required and may be empty for unassigned items (maximum 160 characters).
- Returns `{month, location, items:[{id,itemCode,itemName,unit,brand,location,quantityIssued}]}`. It groups on the server from all matching ledger movements, not the inventory feed's recent-500 subset. Net issued quantity is `ISSUED + REVERSAL_IN - REVERSAL_OUT`; rows with non-positive totals are omitted. Only active items are returned.
- The month boundary is `[month-01, first day of next month)` using the ledger's `movement_date`; caller's location is an exact match, with `NULL`/blank combined as unassigned. The endpoint does not accept caller-supplied actor or role.
- The UI's Physical Count report uses the current authenticated inventory response, selecting all active items assigned to the chosen location including zero-balance items, and leaves physical-count/check fields blank for printing. PDF is delivered via browser print dialog (“Save as PDF”).