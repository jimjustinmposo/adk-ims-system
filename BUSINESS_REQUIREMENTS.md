# Business Requirements

**Status:** Updated for direct Member receipt/issue posting; approval remains for configured master-data requests.

## Problem and solution
The stockroom needs reliable records of stock received and issued, current quantities, expiry visibility, and movement accountability. Normal receipts and issues post directly to the shared inventory with authenticated actor attribution; Admins monitor the ledger. The review queue remains for approval-gated requests such as item additions.

## Objectives
1. Make approved balances and expiring stock easy to inspect.
2. Preserve traceable receipt/issue history and actor attribution.
3. Prevent negative balances and unsafe issue allocations.
4. Allow Members to post normal receipts and issues directly while retaining Admin review for approval-gated request types.
5. Keep declined requests and their decision notes in read-only history.
6. Provide useful, filterable and exportable reports.

## Confirmed business rules
- Quantities are positive whole numbers; issued stock must be available and cannot make balances negative.
- Every direct receipt creates a unique stockroom batch ID separate from any supplier batch number.
- Direct issue allocation uses FEFO among eligible batches.
- Members may post normal receipts and issues directly; item and other configured approval-gated requests remain pending and do not affect approved records/balances until Admin approval.
- Receipt/issue requests are not valid approval-queue types. Legacy stored requests of those types must not be revised or decided through the approval API; direct stock endpoints are the only supported posting path.
- Receipt/issue transaction, batch, movement, and balance effects are atomic. Issues validate current eligible stock and use FEFO; insufficient or concurrently changed stock fails without partial changes.
- Declined submissions remain in read-only history with their decision note; Members cannot revise or resubmit them.
- Members can view approved inventory and reports but cannot directly edit/delete approved records, approve requests, or manage accounts.
- Admin manages accounts and approves/declines approval-gated requests. Admin monitors the movement ledger; Members and Admins can post normal receipts/issues directly.
- Posted movements are immutable in the normal workflow; corrections use a reasoned reversal/compensating transaction.
- Only Admins may correct or reverse completed receipt/issue transactions. Every correction or reversal requires a reason and remains linked to the immutable source transaction, affected batches, and Admin audit history.
- Corrections apply against the latest effective quantity. Reversals cancel the net corrected effect once and are blocked when later batch activity, expiry, or stock availability prevents a safe compensating movement.
- One company and one stock location for the MVP; report date display is DD-MM-YYYY in Asia/Dubai.
- Workers + D1 are the chosen platform direction; local development and remote/production databases must remain isolated.

## Acceptance outcomes
- Unauthenticated requests cannot read protected inventory or submit/decide requests.
- Admin can create/manage Member accounts; Member cannot reach account-management or review actions by direct API calls.
- Member item submission creates only a pending request; approved catalogue remains unchanged until Admin approves.
- Member/Admin receipt or issue uses a required account-scoped idempotency key, records the authenticated actor, and updates batch balances, ledger, and audit history atomically.
- Admin decline changes no approved data; the declined request and decision remain auditable and read-only.
- Direct issue is safely rejected if current eligible stock is insufficient, without partial stock changes.
- FEFO batch changes, movements, and running balances reconcile.
- Reports show approved data only and enforce the same server-side access policy.
- Loading, empty, validation, unavailable, conflict, and permission-denied states have clear recovery guidance.

## Constraints and risks
- Existing D1 schema, triggers, indexes, migration history, and any account table are not verified. Obtain/inspect DDL before implementing schema changes.
- Database triggers may reject or alter expected writes; their behavior must be tested locally against the existing schema before relying on it.
- Authentication, session invalidation, one-time Admin bootstrap, password reset, rate limiting, and CSRF strategy must be designed and tested before sensitive use.
- Approval introduces status transitions, revision history, duplicate decision, self-approval, concurrent inventory, and stale-stock risks.
- No remote migration or production change is authorized by Phase 1 planning.

## Unresolved owner decisions
- Can Admin create approved records directly, or must every addition—including Admin additions—go through review?
- Can Members see only their own request history (recommended) or all submissions?
- Are self-approvals prohibited (recommended), including Admin-created requests?
- Must decline notes be required?
- What secure initial Admin bootstrap and account reset process is acceptable?
- Policy for expired stock and batches without expiry; alert windows and low-stock defaults.
