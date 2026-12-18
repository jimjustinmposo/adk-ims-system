# User Roles and Permissions

**Status:** Updated for direct Member stock receipts/issues with Admin monitoring; approval remains for other request types.

## Roles

- **Admin:** Authenticated user with authority to create/manage Member accounts, create or maintain approved master data directly, review pending requests, and view approved inventory and reports.
- **Member:** Authenticated user who can view inventory, directly post normal stock receipts and issues, and submit approval-gated requests. A Member cannot change approved master data, approve requests, or delete records.

## Permission matrix

| Capability | Admin | Member |
|---|---:|---:|
| Sign in / sign out | Yes | Yes |
| View approved dashboard, items, suppliers, balances, batches, movements, and reports | Yes | Yes |
| Export approved item and stock reports | Yes | Yes |
| Create, disable, or reset Member accounts; grant Admin | Yes | No |
| Add item or supplier directly | Yes | Submit pending request only (supplier requests may include optional contact person and number) |
| Edit approved item or supplier | Yes, audited | No; submit new records for Admin approval |
| Post a normal receipt or issue directly to the stock ledger | Yes | Yes; attributed to signed-in Member |
| Approve or decline requests | Yes, excluding own submissions by default | No |
| View declined request and rejection note | Not applicable | Yes; read-only |
| Edit/delete approved stock movements or history | No direct edits/deletes; use audited correction/reversal workflow | No |
| Delete approved items, suppliers, batches, movements, or requests | No hard delete in ordinary UI; archive/disable or audited correction per policy | No |

## Approval workflow

1. Members post normal stock receipts and issues directly. The server validates each operation and atomically records the transaction, immutable movements, and balance changes with actor attribution from the signed-in session. Admin monitors these posted movements in the stock ledger; no Admin approval is needed. Item requests and other configured approval-gated requests remain pending until reviewed. Members may add suppliers directly through the approved supplier directory workflow.
2. An Admin reviews approval-gated requests (such as item requests) and may approve or decline them with the configured decision note. The requester cannot approve their own request by default.
3. Approval and its data effect must commit atomically. Item approvals create approved master records. Direct receipts create batches, transactions, movements, and balance effects; direct issues validate current stock, allocate FEFO, and atomically commit batch deductions and movements.
 4. A decline leaves approved data unchanged and retains the request and decision history. The Member sees the Admin's rejection note and cannot edit or resubmit the declined request.
 5. Decisions are append-only audit events. Previously approved effects are corrected through a separate reversal/correction flow, not by editing request history.

## Server-side authorization

- Resolve identity, account status, and role from a validated server-managed session on every protected endpoint. Ignore client-provided role, actor ID, and `recordedBy` for authorization and audit attribution.
- Members may read only approved inventory and submit requests. They may view their own request history and current review status; whether Members can see other Members' requests remains a policy question (default: no).
- Only Admin may list all pending requests, make decisions, and manage accounts. Enforce this on the API as well as in navigation/UI.
- Validate status transitions server-side; reject duplicate decisions, unauthorized own-approval, disabled accounts, and unauthorized routes. Declined requests cannot be revised or resubmitted.
40 | Preserve actor ID where available and a display-name snapshot with each request, decision, and committed movement.

## Authentication/account lifecycle

- No public self-registration. An existing Admin provisions Members through the Admin-only Access Control page.
- Never ship a default password or store plaintext passwords. Define secure initial-admin bootstrap and Member password setup/reset before Phase 3 implementation.
- Disabled accounts cannot sign in; revoke or invalidate their sessions. Role changes, password resets, and disabling must invalidate existing sessions as appropriate.

## Open points for owner review

- Confirm interpretation of “all additions need approval”: this blueprint treats all Member-submitted additions as requiring review, while Admin may create approved records directly because Admin is the reviewing authority.
- Should Members see only their own requests (recommended) or all requests?
- Should an Admin be allowed to approve their own submitted request? Default recommendation: no, to preserve separation of duties.
- Should a decline note be mandatory, and what account recovery method is approved?