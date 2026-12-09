# Business Requirements

**Status:** Phase 1 draft; Member approval workflow confirmed, operational policies remain to review.

## Problem and solution
The stockroom needs reliable records of approved stock received and issued, current quantities, expiry visibility, and movement accountability. The application will provide an approved inventory ledger and a review queue so Member-submitted changes cannot silently alter official stock or master records.

## Objectives
1. Make approved balances and expiring stock easy to inspect.
2. Preserve traceable receipt/issue history and actor attribution.
3. Prevent negative balances and unsafe issue allocations.
4. Require Admin review before Member-submitted records change approved data.
5. Allow declined requests to be corrected and resubmitted without erasing history.
6. Provide useful, filterable and exportable reports.

## Confirmed business rules
- Quantities are positive whole numbers; issued stock must be available and cannot make balances negative.
- Every approved receipt creates a unique stockroom batch ID separate from any supplier batch number.
- Approved issue allocation uses FEFO among eligible batches.
- Members may submit new items, suppliers, receipts, issues, and revision requests; these remain pending and do not affect approved records/balances until Admin approval.
- Approval effects are atomic. Before approving an issue, revalidate current stock and FEFO allocation; pending issues do not reserve stock.
- Declined submissions remain in history. The submitting Member may revise and resubmit; each revision and decision is auditable.
- Members can view approved inventory and reports but cannot directly edit/delete approved records, approve requests, or manage accounts.
- Admin manages accounts and approves/declines Member requests. Admin may directly create approved records; “all additions need approval” is interpreted to mean Member-submitted additions because Admin is the approving role. Confirm before implementation.
- Posted movements are immutable in the normal workflow; corrections use a reasoned reversal/compensating transaction.
- One company and one stock location for the MVP; report date display is DD-MM-YYYY in Asia/Dubai.
- Workers + D1 are the chosen platform direction; local development and remote/production databases must remain isolated.

## Acceptance outcomes
- Unauthenticated requests cannot read protected inventory or submit/decide requests.
- Admin can create/manage Member accounts; Member cannot reach account-management or review actions by direct API calls.
- Member submission creates only a pending request; approved catalogue, balances, and ledger remain unchanged until Admin approves.
- Admin approval creates the intended item/supplier/receipt/issue exactly once and retains actor and decision history.
- Admin decline changes no approved data; Member can revise/resubmit; prior version and decline remain auditable.
- Issue request is safely rejected at approval if current eligible stock is insufficient, without partial stock changes.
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