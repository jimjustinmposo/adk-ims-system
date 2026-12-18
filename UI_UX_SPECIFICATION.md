# UI/UX Specification

**Status:** Phase 1 draft; updated for Member submissions and Admin approval. Requires owner review.

## Visual system
- Primary `#2563EB`; success `#16A34A`; warning `#F59E0B`; danger `#DC2626`.
- Background `#F8FAFC`; cards `#FFFFFF`; primary text `#0F172A`; secondary text `#64748B`.
- Font: Inter. Page title 24px bold; section title 18px semibold; body 14px; small 12px.
- Primary buttons blue, secondary gray, success green. Use semantic color and text/icon together; do not encode status by color alone.

## Navigation and pages
- Sign in.
- Main shell: sidebar navigation on desktop, compact/drawer navigation on smaller screens; header includes page title and signed-in user menu.
- Sign in; Dashboard; Items; Suppliers; Restock request; Issue request; My requests; Reports; Admin → Access Control and Review queue (Admin only).
- Proposed desktop data tables, mobile card/scroll treatment; preserve essential column labels and actions.

## Key workflows
- Member receipt/issue: enter and validate transaction details → submit directly → show posted result and refresh shared inventory. Admin monitors posted movements in the ledger; no approval request is created.
- Approval-gated request: submit only a configured request type (such as a new item) → show pending status and request reference. No approved data changes until Admin review.
- Admin review: inspect approval-gated request and history → approve or decline with decision note per policy → show committed effect or decline reason. Normal receipts/issues are already posted directly; issue conflicts explain that no stock was changed.
- Declined request: Member sees the declined status and the Admin's rejection note in read-only request history; no edit or resubmit action is available.
- Access Control: Admin creates or manages Member account; never expose account management to Members.
- Reports: show approved/committed data only, with filters, pagination/sort, and authorized spreadsheet export.
- Reports: filters → results table → pagination/sort → Excel export. Item list also provides Excel export.
- All dates displayed in the web app use `MMM.DD.YYYY` (for example, `Apr.30.2027`). Date-only values retain ISO `YYYY-MM-DD` internally/API-side; native browser date-picker rendering follows the browser/OS locale.

## States and accessibility
- Provide loading indicators, meaningful empty-state next actions, inline validation, retry on recoverable errors, and confirmation before posting.
- Semantic headings, form labels, keyboard navigation, visible focus, accessible dialog behavior, sufficient contrast, and screen-reader status announcements.
- Support responsive browser use; specific browser support matrix to be set during implementation.
- Present request status as text and icon as well as color; distinguish pending from approved stock and prevent pending quantities appearing in balance totals.
- Provide clear 401 sign-in recovery, 403 permission-denied messaging, stale-request conflict handling, and retry without duplicate submission.