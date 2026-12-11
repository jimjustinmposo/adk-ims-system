# Security Requirements

**Status:** Phase 3 is owner-accepted as functionally complete for current local scope. Some security and authorization hardening checks remain follow-up work; no production security certification is implied. Phase 4 planning does not authorize remote access or deployment.

## Assets and trust boundaries
- Sensitive assets: account credentials, session tokens, approved stock/batches, pending submissions, audit/decision history, and report exports.
- Browser is untrusted. All authorization and business validation occur in the Worker using server-derived session identity and role.
- D1 bindings and secrets remain server-side. Local, test, and production environments are separate; no production data in local tests.

## Authentication and sessions
- No public signup. Admin-provisioned Member accounts only.
- Use a reviewed password hashing approach supported by Workers runtime; never plaintext or reversible password storage.
- Use opaque high-entropy sessions, store only token hashes where feasible, set Secure/HttpOnly/SameSite cookies in HTTPS production, enforce expiry, logout revocation, rotation, and revocation on disable/reset/role changes.
- Define one-time initial Admin bootstrap without shipping default credentials. Use generic login errors and rate-limit authentication/recovery endpoints.
- Never expose hashes, reset secrets, or session tokens in responses, logs, URLs, or browser storage.

## Authorization and approval integrity
- Every protected API route, report/export, and action authenticates and authorizes server-side. Role never comes from browser data.
- Admin-only routes include account management, review queue, approve/decline, and any direct approved-master operations confirmed by owner.
- Member may read approved inventory/reports and submit allowed requests. Members cannot directly mutate approved data, decide requests, manage accounts, or delete history.
- Requests are separate from approved records. Approval applies the effect atomically; decline does not apply it; revisions preserve history. Prevent self-approval by default pending owner confirmation.
- Pending issues do not reserve stock; approval revalidates availability and FEFO allocation at that time.
- Protect status transitions and idempotency against repeated or concurrent calls. Never permit partial approval effects.

## Request/API protections
- Validate shape, size, length, ranges, and allowed values at Worker boundary. Use parameterized SQL.
- Apply CSRF protection appropriate to cookie sessions, strict same-origin behavior, security headers, and a deliberate CORS policy.
- Return generic safe errors; do not reveal stack traces, credentials, internal query text, or whether an account exists during authentication.
- Audit actor, action, target, request revision, decision, and time; redact secrets and avoid complete sensitive payload logging.
- Protect exports with the same role, filtering, and approved-data rules as their source report.

## Data integrity and operational safety
- Movement history and approval decisions are append-only in normal workflows; corrections use linked, authorized compensating events.
- Use transactions/atomic operations and idempotency for receipt/issue approval; verify local D1 and existing trigger semantics, especially concurrent issues.
- Keep database IDs/credentials and secrets out of source control, browser bundles, logs, and docs. Use separate least-privilege bindings/secrets per environment.
- Verify backup/recovery and retention policy before production launch. Do not run remote migrations or production data changes without separate explicit approval, verified schema/target, and recovery preparation.

## Verification requirements and follow-up
- Test unauthenticated reads/writes, invalid sessions, disabled accounts, Member direct API attempts against admin-only endpoints, request ownership scope, self-approval policy, duplicate/stale decisions, decline/revision/resubmission, and approval/rejection outcomes.
- Test that pending requests do not change approved catalogue, balances, movements, or reports; approval does exactly once; declined/revised history remains intact.
- Test insufficient/concurrent issue approval, CSRF boundary, validation, secret/log exposure, and local-only migration behavior.
- Owner reports locally testing the core approval, revision/resubmission, permission, inventory, and UX flows as acceptable for this phase. Additional browser, receipt/issue atomicity, cross-origin, disabled-session, integration, and non-functional checks remain follow-up work.
- Do not describe the prototype as certified secure or production-ready until the security review and deployment review actually pass.