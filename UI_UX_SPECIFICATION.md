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
- Member request: choose item/supplier/receipt/issue → enter and validate details → submit → show pending status and request reference. No approved balance changes on submission.
- Admin review: inspect request and revision history → approve or decline with decision note per policy → show committed effect or decline reason. Issue approval rechecks current eligible stock and FEFO; conflicts explain that no stock was changed.
- Declined request: Member opens own declined request → edits and resubmits a new revision → prior version and decision remain visible in history.
- Access Control: Admin creates or manages Member account; never expose account management to Members.
- Reports: show approved/committed data only, with filters, pagination/sort, and authorized spreadsheet export.
- Reports: filters → results table → pagination/sort → Excel export. Item list also provides Excel export.
- Reports display dates DD-MM-YYYY in Asia/Dubai timezone.

## States and accessibility
- Provide loading indicators, meaningful empty-state next actions, inline validation, retry on recoverable errors, and confirmation before posting.
- Semantic headings, form labels, keyboard navigation, visible focus, accessible dialog behavior, sufficient contrast, and screen-reader status announcements.
- Support responsive browser use; specific browser support matrix to be set during implementation.
- Present request status as text and icon as well as color; distinguish pending from approved stock and prevent pending quantities appearing in balance totals.
- Provide clear 401 sign-in recovery, 403 permission-denied messaging, stale-request conflict handling, and retry without duplicate submission.