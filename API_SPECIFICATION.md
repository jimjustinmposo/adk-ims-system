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
| POST | `/api/suppliers` | Create an approved supplier | Authenticated Member or Admin; returns `201`; duplicate name returns `409` |
| GET | `/api/inventory/balances` | Approved item/batch balances | Authenticated |
| GET | `/api/reports/movements` | Approved ledger with filters/pagination | Authenticated |
| GET | `/api/reports/items` | Approved item report/export | Authenticated |
| GET | `/api/reports/expiry` | Approved expiry report | Authenticated |

## Stock posting (implemented direct workflow)
| Method | Path | Purpose | Access |
|---|---|---|---|
| POST | `/api/receipts` | Atomically post a validated single/multi-line receipt, create batches and ledger movements; expiry is optional | Authenticated Admin or Member; idempotency key; actor derived from session |
| POST | `/api/issues` | Atomically post a validated multi-line issue with FEFO batch allocation and ledger movements | Authenticated Admin or Member; idempotency key; actor derived from session |

Admin monitors completed receipt/issue movements through the inventory ledger and reports; neither operation waits for approval. Insufficient or changed stock and duplicate submissions return a recoverable `409` without partial stock changes.

## Admin stock correction and reversal (implemented locally)
| Method | Path | Purpose | Access |
|---|---|---|---|
| POST | `/api/transactions/{id}/corrections` | Compensate one original receipt/issue movement to a supplied effective quantity; body includes `movementId`, whole-number `correctedQuantity` (zero allowed), mandatory `reason`, and `idempotencyKey` | Admin only; atomic and idempotent |
| POST | `/api/transactions/{id}/reversal` | Cancel the full effective inventory effect of an original receipt/issue transaction; body includes mandatory `reason` and `idempotencyKey` | Admin only; one reversal per source transaction |
| GET | `/api/transactions/{id}/adjustment-history` | Return immutable linked corrections, reversal, source lines, batches, effects, reasons, actor, and timestamps | Admin only |

The original transaction and movements remain immutable. Corrections use the latest effective quantity. The Worker rejects stale/concurrent changes, dependent batch movements, expired stock restoration, and insufficient or ineligible stock. The local schema extension is `migrations/0011_stock_transaction_adjustments.sql`; `migrations/production/0002_stock_transaction_adjustments.sql` is a review candidate only and has not been applied.

## Approval-gated submissions (implemented resource contract)
| Method | Path | Purpose | Access |
|---|---|---|---|
| POST | `/api/requests/suppliers` | Submit supplier name and optional contact person/number for review | Legacy request type; new supplier creation uses `POST /api/suppliers` |
| | POST | `/api/requests` | Submit approval-gated item or supplier request | Member only; receipt/issue types are rejected and must use direct stock endpoints |
| GET | `/api/requests/mine` | Own request history/status | Member; Admin may also use |

The Worker additionally exposes `GET /api/requests` (Admin sees the review queue; Member sees only their own history), `POST /api/requests` (Member submission), `POST /api/requests/{id}/decision` (Admin approve/decline), `GET /api/audit-events` (Admin only), and `GET/POST /api/auth/members` plus `POST /api/auth/members/{id}/archive` (Admin only). These local-prototype routes are the implemented contract; the logical paths in the earlier tables remain architectural naming proposals.

## Phase 3 verification and known limitations
- Local HTTP checks against a disposable D1 confirmed anonymous audit access returns `401`; Member access to audit, Member-account listing, and disposal listing returns `403`; Admin request submission returns `403`; invalid submission data returns `400`; repeat decisions return `409`.
- Isolated local API/D1 checks now confirm legacy receipt/issue approval submissions, revisions, and decisions are rejected; Member and Admin direct receipts/issues post with audit events; duplicate keys do not post twice; FEFO chooses the earliest eligible batch; insufficient-stock and multi-line issue failures leave balances unchanged; an injected D1 batch failure rolls back its transaction and movement rows; and item/supplier approvals still work.
- New disposable local D1 checks confirm receipt and issue corrections, repeated corrections from the latest effective quantity, correction-then-reversal, duplicate-reversal blocking, dependency rejection, Member `403` enforcement, Admin audit history, report net issue quantities, FEFO and insufficient-stock behavior, serialized concurrent correction history, and full rollback after an injected adjustment-effect failure. The production-shaped `0002` candidate also applied successfully to a disposable local rehearsal database only.
- The correction/reversal UI, processing-overlay behavior, and PDF save/print output still require browser verification; production deployment remains unverified.
- Declined requests are read-only; no revision editor is available.
- Local test environment only; no remote schema, production security posture, or deployment is verified.
- Previous verification covered the historical resubmission flow before that feature was removed. The new declined-request note display and read-only behavior have not yet been browser- or API-tested.
- Still unverified end-to-end: declined-request note display, cross-origin mutation denial, account disable/session revocation, cross-account data isolation, and browser interaction tests. Remote schema, production security posture, and deployment are also unverified.
- Bundle diagnosis: the build emits a 477,199-byte `esm-CL-*.js` chunk despite lazy-loading the scanner. Replacing the shared Lucide barrel with per-icon imports did not change it; current evidence does not justify attributing that chunk to Lucide. Main client JS is 320,286 bytes (91,680 bytes gzip). A sourcemap-based module attribution is still needed before further optimization.

Approval-request submission returns request details with `PENDING` status. Such requests do not mutate approved inventory. Normal receipts/issues instead use the direct stock-posting endpoints above.

Declined requests are read-only and cannot be revised or resubmitted. Member request history shows the recorded Admin rejection note or “No rejection note provided.” Older revision records remain preserved as historical data and are no longer writable through the API.

## Admin review (proposed)
| Method | Path | Purpose | Access |
|---|---|---|---|
| GET | `/api/admin/requests` | List/filter pending and historical requests | Admin only |
| GET | `/api/admin/requests/{id}` | Inspect current submission and revisions | Admin only |
| POST | `/api/admin/requests/{id}/approve` | Approve and atomically apply business effect | Admin only; self-approval policy TBD |
| POST | `/api/admin/requests/{id}/decline` | Decline without applying effect | Admin only |

Review body includes optional decision note (whether required is unresolved) and expected request revision/version to detect stale review. Duplicate decisions return `409`. Approval effects for approval-gated request types and their status/audit events must be atomic. Normal receipts/issues use direct stock-posting endpoints and do not wait for approval.

## Direct Admin master data and movement correction
- Admin correction/reversal controls are available from the existing movement ledger. Backend routes enforce Admin role, immutable history, idempotency, and linked audit data.
- Approved movements are never edited or deleted. Corrections and reversals post compensating movement records linked to the source transaction.

## Error and authorization behavior
- `401 AUTHENTICATION_REQUIRED`, `403 FORBIDDEN`, `400 VALIDATION_ERROR`, `404 NOT_FOUND`, `409 DUPLICATE_REQUEST`/`INVALID_REQUEST_STATE`/`INSUFFICIENT_STOCK`, `500 INTERNAL_ERROR`.
- Member sees only their own request history by default (owner confirmation needed). Admin list/review requires Admin role on every request. Hiding routes in UI is not authorization.
- No endpoint accepts trusted `role`, `actorId`, or `recordedBy` from client. Export routes use the same authentication and approved-data scope as their corresponding reports.

### Stock Issued location report (implemented)
- `GET /api/reports/stock-issued?month=YYYY-MM&location=<value>` is session-authenticated by the common Worker middleware. `month` must be a valid `YYYY-MM`; `location` is required and may be empty for unassigned items (maximum 160 characters).
- Returns `{month, location, items:[{id,itemCode,itemName,unit,brand,location,quantityIssued,correctionQuantity,reversalQuantity}]}`. It groups on the server from matching ledger movements, not the inventory feed's recent-500 subset. Net issued quantity is `ISSUED + REVERSAL_OUT - REVERSAL_IN`; correction and reversal movement quantities are also reported separately. Rows are included when net issued quantity is positive or the month contains a correction/reversal movement, so a later-month adjustment remains visible even when it reduces that month's net. Only active items are returned.
- The month boundary is `[month-01, first day of next month)` using the ledger's `movement_date`; caller's location is an exact match, with `NULL`/blank combined as unassigned. The endpoint does not accept caller-supplied actor or role.
- The UI's Physical Count report uses the current authenticated inventory response, selecting all active items assigned to the chosen location including zero-balance items, and leaves physical-count/check fields blank for printing. PDF is delivered via browser print dialog (“Save as PDF”).
