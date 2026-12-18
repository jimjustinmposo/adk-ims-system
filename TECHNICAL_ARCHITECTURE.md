# Technical Architecture

**Status:** Phase 1 implementation blueprint, subject to owner review. Existing repo scaffold has advanced beyond the earlier proposal; preserve it rather than rebuilding. No application implementation is authorized in Phase 1.

## Selected stack and rationale
- **Runtime/database:** Cloudflare Workers + D1, selected by owner and already configured in the repository.
- **Application:** TypeScript, React 19, Vite 8, Hono 5; reuse the present full-stack Worker/Vite scaffold.
- **Persistence:** D1 SQLite-compatible SQL, migrations in `migrations/`; exact production schema and triggers must be inspected first.
- **Validation:** Validate at the Worker boundary with existing/lightweight TypeScript validation or a verified Workers-compatible schema library; avoid adding dependencies until required.
- **UI:** Existing React/CSS system, accessible responsive forms, tables, navigation and status flows. Do not replace with another design framework without need.
- **Exports:** Select an Excel-compatible Worker-supported option only after compatibility/size tests; do not claim current CSV output is `.xlsx`.

## Request and data flow

```text
Browser (untrusted)
  -> same-origin Worker API
  -> validate session cookie; derive active user and role
  -> authorize action and ownership
  -> validate request/business rules
  -> D1 atomic operation (submission OR approval effect + audit)
  -> safe response; UI refreshes approved state/request status
```

Database access and secrets remain in the Worker. The browser cannot choose a trusted actor/role. Normal receipt/issue forms post directly through authenticated endpoints; other configured approval-gated requests remain separate from approved records. Admin review routes are separately protected.

## Modules and responsibilities
- **Auth/session:** login, logout, session lookup/revocation, initial-admin workflow, password setup/reset; actor context created only after server validation.
- **Authorization:** reusable server-side checks for authenticated, Member, Admin, request owner, and decision scope.
- **Requests/review:** typed request validation, immutable revisions, status transitions, review decisions, idempotency and audit.
- **Inventory domain:** item/supplier rules, direct receipt/batch posting, FEFO issue posting, balance/ledger invariants.
- **Reports:** approved data queries, filters/pagination, date formatting and authorized exports.
- **UI:** sign-in, workspace, approval-gated request history, Admin Access Control and review queue, direct receipt/issue forms, stock and report pages.

Keep a modular monolith. No queue or microservice is justified for the current single-company MVP; reconsider only if measured operational need arises.

## Direct posting and approval consistency
- Normal Member receipt/issue POST atomically writes the stock transaction, batches/movements, and balances; the authenticated account supplies the actor. Account-scoped idempotency prevents repeated submission effects.
- Approval-gated Member POST creates a pending request, not an approved object or stock movement.
- A declined request may be resubmitted only by its owner with a validated new payload and the expected latest revision; append the immutable snapshot, transition, and audit event in one D1 batch.
- Admin decision is bound to a specific request revision and is applied once. Request status, immutable decision/audit record, and approved business effect commit together.
- Direct receipts create batches and associated transaction/movement effects atomically.
- Direct issues check current eligible stock, allocate FEFO deterministically, and commit deductions/movements atomically. If availability changed, return a safe conflict and make no partial updates.
- Declined request revision/resubmission preserves old content and decisions. Approval effect is not overwritten; corrections require audited compensation.
- D1 batch/transaction guarantees and trigger interactions must be verified locally against actual schema before depending on them.

## Session and trust assumptions
- Use an opaque server-managed session with secure cookies for deployed HTTPS; decide storage, expiry, rotation and CSRF handling after validating Workers/D1/runtime options.
- Session lookup must confirm user exists and remains active. Account disable/credential reset/role change must revoke affected sessions.
- Initial Admin setup must be a one-time, non-default-credential process. Never expose a bootstrap secret in frontend or repository.
- Member can see own requests only as the provisional default. Self-approval is prohibited by default; both require owner confirmation.

## Environment and data boundaries
- Maintain isolated local, test, and production D1 bindings. The current Wrangler config contains a placeholder-looking database ID; do not infer or contact a production target from it.
- Local migrations and seeded fixtures are for local validation only. Do not apply remote migrations, seeds, or writes until existing schema/configuration are inspected and production change separately approved.
- Use server-side secrets, restrictive same-origin policy, safe errors/logs, and no production data in local development.

## Architecture decisions
1. **Keep Workers + D1 + React/Vite/Hono scaffold.** Alternative: conventional Node/Postgres. Reason: owner-selected Cloudflare and existing scaffold. Consequence: verify runtime support and D1 atomicity before auth and stock workflows rely on it.
2. **Directly post ordinary receipts/issues; stage other Member requests.** Alternative: stage all changes. Reason: owner-approved workflow requires direct stock posting with Admin monitoring while retaining approval for other request types. Consequence: server-side idempotency, actor attribution, and atomic stock updates are required.
3. **Issue allocation at posting time; no reservation.** Alternative: reserve stock when submitted. Reason: normal issues post directly. Consequence: current eligible stock and FEFO allocation must be revalidated on every posting.

## Revisit triggers
- Actual remote schema or triggers are incompatible with safe approval/ledger guarantees.
- Verified D1 atomicity/concurrency behavior cannot protect FEFO issue approvals.
- Runtime lacks a suitable supported session/password-hashing approach.
- Excel export limits or operational requirements exceed Worker constraints.