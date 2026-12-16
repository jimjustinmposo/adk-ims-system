# User Roles and Permissions

**Status:** Phase 1 draft updated with owner-confirmed approval workflow; implementation must wait for Phase 1 approval.

## Roles

- **Admin:** Authenticated user with authority to create/manage Member accounts, create or maintain approved master data directly, review pending requests, and view approved inventory and reports.
- **Member:** Authenticated user who can view approved inventory and submit requests to add or change records. A Member cannot directly change approved records, approve requests, or delete records.

## Permission matrix

| Capability | Admin | Member |
|---|---:|---:|
| Sign in / sign out | Yes | Yes |
| View approved dashboard, items, suppliers, balances, batches, movements, and reports | Yes | Yes |
| Export approved item and stock reports | Yes | Yes |
| Create, disable, or reset Member accounts; grant Admin | Yes | No |
| Add item or supplier directly | Yes | Submit pending request only (supplier requests may include optional contact person and number) |
| Edit approved item or supplier | Yes, audited | No; submit new records for Admin approval |
| Submit stock receipt or issue | Yes (direct Admin workflow) | Pending request only |
| Approve or decline requests | Yes, excluding own submissions by default | No |
| View declined request and rejection note | Not applicable | Yes; read-only |
| Edit/delete approved stock movements or history | No direct edits/deletes; use audited correction/reversal workflow | No |
| Delete approved items, suppliers, batches, movements, or requests | No hard delete in ordinary UI; archive/disable or audited correction per policy | No |

## Approval workflow

1. Member submits an item, receipt, or issue request. Server validates the input and stores an immutable request snapshot with status `PENDING`; it does not create/alter approved master data or stock balances. Members may add suppliers directly through the approved supplier directory workflow.
2. An Admin reviews the request and may approve or decline it with an optional/required decision note (final policy to confirm). The requester cannot approve their own submission by default.
3. Approval and its data effect must commit atomically. Item approvals create approved master records. Receipt approval creates the batch, transaction, movements, and balance effects. Issue approval rechecks stock and FEFO eligibility at approval time; an issue request does not reserve or deduct stock while pending. If stock is no longer sufficient, approval fails safely and the Admin declines with an explanatory note.
 4. A decline leaves approved data unchanged and retains the request and decision history. The Member sees the Admin's rejection note and cannot edit or resubmit the declined request.
 5. Decisions are append-only audit events. Previously approved effects are corrected through a separate reversal/correction flow, not by editing request history.

## Server-side authorization

- Resolve identity, account status, and role from a validated server-managed session on every protected endpoint. Ignore client-provided role, actor ID, and `recordedBy` for authorization and audit attribution.
- Members may read only approved inventory and submit requests. They may view their own request history and current review status; whether Members can see other Members' requests remains a policy question (default: no).
- Only Admin may list all pending requests, make decisions, and manage accounts. Enforce this on the API as well as in navigation/UI.
- Validate status transitions server-side; reject duplicate decisions, unauthorized own-approval, disabled accounts, and unauthorized routes. Declined requests cannot be revised or resubmitted.
- Preserve actor ID and display-name snapshot with each request, decision, and committed movement.

## Authentication/account lifecycle

- No public self-registration. An existing Admin provisions Members through the Admin-only Access Control page.
- Never ship a default password or store plaintext passwords. Define secure initial-admin bootstrap and Member password setup/reset before Phase 3 implementation.
- Disabled accounts cannot sign in; revoke or invalidate their sessions. Role changes, password resets, and disabling must invalidate existing sessions as appropriate.

## Open points for owner review

- Confirm interpretation of “all additions need approval”: this blueprint treats all Member-submitted additions as requiring review, while Admin may create approved records directly because Admin is the reviewing authority.
- Should Members see only their own requests (recommended) or all requests?
- Should an Admin be allowed to approve their own submitted request? Default recommendation: no, to preserve separation of duties.
- Should a decline note be mandatory, and what account recovery method is approved?